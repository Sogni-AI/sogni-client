const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const createJobRequestMessage = require('../dist/Projects/createJobRequestMessage.js').default;
const { KANDINSKY_IMAGESR2_MODEL_ID } = require('../dist/index.js');
const { kandinskyTileCount } = require('../dist/lib/validation.js');

// Compile the published example itself so edits to its request are type-checked in CI.
const readme = readFileSync(path.join(__dirname, '../README.md'), 'utf8');
const section = readme.split('### Image upscale (Kandinsky ImageSR 2.0)')[1].split('\n### ')[0];
const example = section.match(/```javascript\n([\s\S]*?)\n```/)[1];
const fixtures = path.join(__dirname, 'fixtures');
const temp = mkdtempSync(path.join(fixtures, 'kandinsky-'));
try {
  const exampleFile = path.join(temp, 'example.mts');
  writeFileSync(exampleFile, [
    "import type { SogniClient } from '@sogni-ai/sogni-client';",
    'declare const sogni: SogniClient, sourceImageBuffer: Buffer;',
    example
  ].join('\n'));
  execFileSync(process.execPath, [
    require.resolve('typescript/bin/tsc'), '--strict', '--noEmit', '--skipLibCheck',
    '--module', 'NodeNext', '--target', 'ES2022',
    path.join(fixtures, 'estimate-template-variant.ts'), exampleFile
  ], { stdio: 'inherit' });
} finally {
  rmSync(temp, { recursive: true, force: true });
}

// Kandinsky ImageSR 2.0: opt-in id, x2 default, startingImage required, source size refused (never clamped).
const id = 'kandinsky_imagesr2_int8_convrot';
assert.equal(KANDINSKY_IMAGESR2_MODEL_ID, id);
const base = { type: 'image', modelId: id, numberOfMedia: 1, positivePrompt: '', negativePrompt: '',
  startingImage: true, width: 1024, height: 768 };
const options = { type: 'image', steps: { min: 1, max: 1, step: 1, default: 1 },
  guidance: { min: 1, max: 1, step: 1, default: 1 },
  sampler: { allowed: ['euler'], default: 'euler' }, scheduler: { allowed: ['simple'], default: 'simple' } };
const build = (p) => createJobRequestMessage('k', { ...base, ...p }, options).keyFrames[0];

// tile rule matches the socket: 2048^2 at x2 = 25 tiles, 1536^2 at x4 = 64 tiles
assert.equal(kandinskyTileCount('x2', 2048, 2048), 25);
assert.equal(kandinskyTileCount('x4', 1536, 1536), 64);
assert.equal(kandinskyTileCount('x1', 1024, 1024), 1);
assert.equal(kandinskyTileCount('x2', 1024, 1024), 9);

let kf = build({});
assert.equal(kf.templateVariant, 'x2');
assert.equal(kf.width, 1024);
assert.equal(kf.height, 768);
assert.equal(kf.hasStartingImage, true);
assert.equal(build({ templateVariant: 'x4', width: 1536, height: 1536 }).templateVariant, 'x4');
assert.equal(build({ width: 2048, height: 2048 }).width, 2048);

assert.throws(() => build({ startingImage: undefined }), /requires startingImage/);
assert.throws(() => build({ templateVariant: 'x3' }), /templateVariant must be one of: x1, x2, x4/);
assert.throws(() => build({ width: 2064, height: 2064 }), /x2 accepts sources up to 25 tiles/);
// x1 enhances at the original size; caps are 9 / 25 / 121 tiles (timed up to 2048x2048 at every scale)
assert.equal(build({ templateVariant: 'x1', width: 2048, height: 2048 }).templateVariant, 'x1');
assert.equal(build({ templateVariant: 'x4', width: 2048, height: 2048 }).width, 2048);
assert.equal(kandinskyTileCount('x1', 2048, 2048), 9);
assert.equal(kandinskyTileCount('x4', 2048, 2048), 121);
assert.throws(() => build({ templateVariant: 'x1', width: 2600, height: 2600 }), /x1 accepts sources up to 9 tiles/);
assert.throws(() => build({ templateVariant: 'x4', width: 2304, height: 2304 }), /x4 accepts sources up to 121 tiles/);
assert.throws(() => build({ width: 32, height: 512 }), /Width|64/);
// size is checked only when both are given
assert.equal(build({ width: undefined, height: undefined }).templateVariant, 'x2');

// Other models are unchanged: templateVariant still refused, no default added.
const other = { ...base, modelId: 'z_image_turbo_bf16', startingImage: undefined, width: 1024, height: 1024 };
assert.throws(() => createJobRequestMessage('o', { ...other, templateVariant: 'x2' }, options), /only supported by/);
assert.equal(createJobRequestMessage('o', other, options).keyFrames[0].templateVariant, undefined);
// The quote carries the scale and the source size; other models never send templateVariant.
(async () => {
  const Projects = require('../dist/Projects/index.js').default;
  const calls = [];
  const fake = Object.create(Projects.prototype);
  fake.getModelOptions = async () => ({ type: 'image' });
  fake.client = { socket: { get: async (url) => { calls.push(url); return { quote: { project: {} } }; } } };
  const est = (o) => fake.estimateCost({ model: id, imageCount: 1, stepCount: 1, previewCount: 0, width: 1024, height: 768, ...o });
  const url = (model, height = 768) => `/api/v2/job/estimate/spark/fast/${model}/1/1/0/0/0/1024/${height}`;
  await est({});
  assert.equal(calls.at(-1), url(id));
  for (const templateVariant of ['x1', 'x2', 'x4']) {
    await est({ templateVariant });
    assert.equal(calls.at(-1), url(id) + '?templateVariant=' + templateVariant);
  }
  await assert.rejects(est({ templateVariant: 'i23d-birefnet' }), /templateVariant must be one of: x1, x2, x4/);
  await assert.rejects(est({ templateVariant: 'x4', width: 2304, height: 2304 }), /x4 accepts sources up to/);
  const pixal = { model: 'pixal3d_int8_i23d', templateVariant: 'i23d-birefnet', width: 1024, height: 1024 };
  await est(pixal);
  assert.equal(calls.at(-1), url(pixal.model, 1024));
  const model = 'z_image_turbo_bf16';
  for (const templateVariant of ['x2', 'i23d-birefnet', 'unrecognized']) {
    await est({ model, templateVariant, outputFormat: 'webp' });
    assert.equal(calls.at(-1), url(model) + '?outputFormat=webp');
  }
  console.log('kandinsky estimate checks passed');
})();
console.log('kandinsky imagesr2 checks passed');
