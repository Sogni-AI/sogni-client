#!/usr/bin/env node
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { imageSize } from 'image-size';
import { loadCredentials } from './credentials.mjs';
import { MODELS, createSogniConnection, defaultExamplesOutputDir } from './workflow-helpers.mjs';

const model = MODELS.imageLayers['ming-image-design-layer'];
const help = `node examples/workflow_image_to_layers.mjs <image file or URL> [options]
  --layers N          Number of editable layers (default 6)
  --layer-list FILE   JSON array of {description, name?, box?}, front to back
  --mode MODE         Mode advertised for this model (default general)
  --bucket SIZE       1024 (default) or 512 (softer draft), subject to the exact quote
  --boxes FILE        JSON part list with boxes, or xyxy boxes paired with --layer-list
                      (the last background box may be null or omitted)
  --output DIR        New directory for the PNGs and manifest

Boxes use integer xyxy coordinates on a 0–999 grid.`;

async function readList(file) {
  const parts = JSON.parse(await readFile(file, 'utf8'));
  if (!Array.isArray(parts) || !parts.length)
    throw new Error(`${file} must contain a nonempty JSON array`);
  return parts;
}

async function sourceBytes(source) {
  if (!/^https?:\/\//i.test(source)) return readFile(source);
  const response = await fetch(source);
  if (!response.ok) throw new Error(`Source image download failed (HTTP ${response.status})`);
  return Buffer.from(await response.arrayBuffer());
}

async function outputDirectory(path) {
  if (path) {
    const dir = resolve(path);
    await mkdir(dir);
    return dir;
  }
  const parent = defaultExamplesOutputDir();
  await mkdir(parent, { recursive: true });
  return mkdtemp(join(parent, 'ming-layers-'));
}

export async function run(
  args,
  connect = async () => createSogniConnection(await loadCredentials())
) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      help: { type: 'boolean' },
      layers: { type: 'string' },
      'layer-list': { type: 'string' },
      mode: { type: 'string' },
      bucket: { type: 'string' },
      boxes: { type: 'string' },
      output: { type: 'string' }
    }
  });
  if (values.help) return console.log(help);
  if (positionals.length !== 1) throw new Error(help);
  const mode = values.mode ?? (values.boxes ? 'boxes' : 'general');
  if (values.boxes && mode !== 'boxes') throw new Error('--boxes requires boxes mode');
  let layers = values['layer-list'] && (await readList(values['layer-list']));
  if (values.boxes) {
    const boxes = await readList(values.boxes);
    if (!layers) {
      layers = boxes;
    } else {
      if (boxes.length !== layers.length && boxes.length !== layers.length - 1) {
        throw new Error('Provide one box per foreground part in list order');
      }
      layers = layers.map((part, i) => (boxes[i] == null ? part : { ...part, box: boxes[i] }));
    }
  }
  if (mode === 'boxes' && !layers) throw new Error('Boxes mode requires an ordered part list');
  const layerCount = values.layers === undefined ? undefined : Number(values.layers);
  if (layerCount !== undefined && (!Number.isSafeInteger(layerCount) || layerCount < 1)) {
    throw new Error('--layers must be a positive integer');
  }
  if (layers && layerCount !== undefined && layerCount !== layers.length)
    throw new Error('--layers must match the list length');
  const source = await sourceBytes(positionals[0]);
  const client = await connect();
  try {
    const options = await client.projects.getModelOptions(model.id);
    if (!options.mingLayerModes?.includes(mode)) throw new Error('Layer mode is unavailable');
    if (mode === 'rigging' && !layers) {
      if (!options.mingLayerPlan) throw new Error('Layer planning is unavailable');
      const format = imageSize(source).type;
      const mime = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' }[format];
      if (!mime) throw new Error('Use a PNG, JPEG or WebP image to plan parts');
      const plan = await client.projects.planLayers({
        source_image_url: `data:${mime};base64,${source.toString('base64')}`,
        mode,
        layerCount
      });
      const dir = await outputDirectory(values.output);
      const path = join(dir, 'planned-layers.json');
      await writeFile(path, JSON.stringify(plan.layers, null, 2) + '\n');
      console.log(`Review ${path} and pass it to --layer-list to quote and render.`);
      return;
    }
    const mingLayers = {
      mode,
      ...(values.bucket !== undefined && { bucket: Number(values.bucket) }),
      ...(layerCount !== undefined && { layerCount }),
      ...(layers && { layers })
    };
    const quote = await client.projects.estimateCost({
      model: model.id,
      imageCount: 1,
      stepCount: model.defaultSteps,
      previewCount: 0,
      network: 'fast',
      tokenType: 'spark',
      outputFormat: 'png',
      mingLayers
    });
    if (
      quote.spark == null ||
      quote.spark === '' ||
      !Number.isFinite(Number(quote.spark)) ||
      Number(quote.spark) < 0
    ) {
      throw new Error('The server did not return a usable Spark quote');
    }
    console.log(`Quoted cost: ${quote.spark} Spark`);
    const dir = await outputDirectory(values.output);
    const project = await client.projects.create({
      type: 'image',
      modelId: model.id,
      numberOfMedia: 1,
      positivePrompt: '',
      startingImage: source,
      network: 'fast',
      tokenType: 'spark',
      outputFormat: 'png',
      mingLayers
    });
    console.log(`Project ${project.id}`);
    await project.waitForCompletion();
    const [job] = project.jobs;
    if (!job?.layerSet) throw new Error('The completed project has no editable layer set');
    const { primaryRole, width, height } = job.layerSet;
    await writeFile(
      join(dir, 'composite.png'),
      Buffer.from(await (await job.getResultData()).arrayBuffer())
    );
    const files = [];
    for (const part of job.layerSet.layers) {
      const file = `layer-${String(part.index).padStart(2, '0')}.png`;
      try {
        const url = await job.getLayerUrl(part.zIndex);
        const blob = await client.mediaEncryption.fetchDecrypted(url);
        await writeFile(join(dir, file), Buffer.from(await blob.arrayBuffer()));
      } catch (error) {
        throw new Error(`Could not save ${file}: ${error.message}`, { cause: error });
      }
      files.push({ ...part, file });
    }
    const manifest = {
      projectId: project.id,
      imgID: job.id,
      modelId: model.id,
      mingLayers,
      primaryRole,
      width,
      height,
      composite: 'composite.png',
      layers: files
    };
    await writeFile(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
    console.log(`Saved the composite and ${files.length} editable layers in ${dir}`);
  } finally {
    client.dispose();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  run(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
