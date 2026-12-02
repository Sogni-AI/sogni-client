import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { run } from './workflow_image_to_layers.mjs';

async function example(t) {
  const dir = await mkdtemp(join(tmpdir(), 'sogni-ming-layers-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const pngs = await Promise.all(
    Array.from({ length: 7 }, (_, i) =>
      sharp({
        create: {
          width: 4,
          height: 4,
          channels: 4,
          background: { r: 20 * i, g: 170, b: 50, alpha: i / 6 }
        }
      })
        .png()
        .toBuffer()
    )
  );
  const input = join(dir, 'original.png');
  await writeFile(input, pngs[6]);
  const output = join(dir, 'export');
  const layers = Array.from({ length: 6 }, (_, i) => ({
    index: i + 1,
    zIndex: 6 - i,
    name: `Part ${i + 1}`
  }));
  const calls = [];
  const client = {
    projects: {
      getModelOptions: async () => ({ mingLayerModes: ['general', 'boxes'] }),
      estimateCost: async (args) => {
        calls.push(['quote', args]);
        return { spark: 5.94 };
      },
      create: async (args) => {
        calls.push(['create', args]);
        return {
          id: 'project',
          waitForCompletion: async () => ['composite'],
          jobs: [
            {
              id: 'image',
              layerSet: { primaryRole: 'composite', width: 4, height: 4, layers },
              getResultData: async () => new Blob([pngs[0]]),
              getLayerUrl: async (zIndex) => String(zIndex)
            }
          ]
        };
      }
    },
    mediaEncryption: { fetchDecrypted: async (url) => new Blob([pngs[7 - Number(url)]]) },
    dispose: () => calls.push(['dispose'])
  };
  return {
    dir,
    input,
    output,
    calls,
    client,
    pngs,
    invoke: (args) => run([...args, '--output', output], async () => client)
  };
}

test('file input and count export the seven distinct RGBA PNGs in frame order', async (t) => {
  const { input, output, pngs, calls, invoke } = await example(t);
  await invoke([input, '--layers', '6', '--bucket', '512']);
  const manifest = JSON.parse(await readFile(join(output, 'manifest.json')));
  assert.deepEqual(calls[0][1].mingLayers, calls[1][1].mingLayers);
  assert.deepEqual(calls[1][1].startingImage, pngs[6]);
  assert.deepEqual(await readFile(join(output, manifest.composite)), pngs[0]);
  for (const { index, zIndex, file } of manifest.layers) {
    assert.equal(file, `layer-0${index}.png`);
    assert.equal(index + zIndex, 7);
    assert.deepEqual(await readFile(join(output, file)), pngs[index]);
  }
});

test('URL input, an editable list and boxes reach quote and creation unchanged', async (t) => {
  const { dir, pngs, calls, invoke } = await example(t);
  let reads = 0;
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url, 'https://example.invalid/poster.png');
    reads++;
    return new Response(pngs[6]);
  });
  const parts = Array.from({ length: 6 }, (_, i) => ({ description: `Target ${i} — 青` }));
  const boxes = parts.slice(1).map(() => [0, 20, 980, 999]);
  const l = join(dir, 'parts.json'),
    b = join(dir, 'boxes.json');
  await writeFile(l, JSON.stringify(parts));
  await writeFile(b, JSON.stringify(boxes));
  await invoke([
    'https://example.invalid/poster.png',
    '--layer-list',
    l,
    '--boxes',
    b,
    '--mode',
    'boxes'
  ]);
  assert.equal(reads, 1);
  const expected = parts.map((p, i) => (boxes[i] ? { ...p, box: boxes[i] } : p));
  assert.deepEqual(calls[0][1].mingLayers, { mode: 'boxes', layers: expected });
  assert.deepEqual(calls[1][1].mingLayers, calls[0][1].mingLayers);
});

test('image-only rigging saves the proposed parts for review before quote or creation', async (t) => {
  const { input, output, pngs, client, calls, invoke } = await example(t);
  const layers = [{ description: 'Front curl' }, { description: 'Background' }];
  await assert.rejects(invoke([input, '--mode', 'rigging']), /unavailable/);
  calls.length = 0;
  client.projects.getModelOptions = async () => ({
    mingLayerModes: ['rigging'],
    mingLayerPlan: true
  });
  client.projects.planLayers = async (args) => {
    assert.deepEqual(args, {
      source_image_url: `data:image/png;base64,${pngs[6].toString('base64')}`,
      mode: 'rigging',
      layerCount: undefined
    });
    return { layers };
  };
  await invoke([input, '--mode', 'rigging']);
  assert.deepEqual(calls, [['dispose']]);
  assert.deepEqual(JSON.parse(await readFile(join(output, 'planned-layers.json'))), layers);
});

test('a failed layer names its file and leaves the manifest unwritten', async (t) => {
  const { input, client, output, invoke } = await example(t);
  const read = client.mediaEncryption.fetchDecrypted;
  client.mediaEncryption.fetchDecrypted = async (url) => {
    if (url === '4') throw new Error('Download expired');
    return read(url);
  };
  await assert.rejects(invoke([input]), /layer-03\.png: Download expired/);
  assert.deepEqual((await readdir(output)).sort(), [
    'composite.png',
    'layer-01.png',
    'layer-02.png'
  ]);
});
