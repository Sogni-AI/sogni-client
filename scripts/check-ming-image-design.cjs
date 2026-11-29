'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const test = require('node:test');
const createJobRequestMessage = require('../dist/Projects/createJobRequestMessage.js').default;
const ChatToolsApi = require('../dist/Chat/ChatTools.js').default;
const { isEditImageModel } = require('../dist/Chat/modelRouting.js');
const { getMaxContextImages } = require('../dist/lib/validation.js');
const baseline = require('./fixtures/seedream-request-baseline-5.80.1.json');

const modelId = 'ming_image_02_design_int8_convrot';
const prompt = 'A paper label reading “CAFÉ”, with a fine gold border.';
const options = {
  type: 'image',
  steps: { min: 12, max: 12, default: 12, step: 1 },
  sampler: { allowed: ['euler'], default: 'euler' },
  scheduler: { allowed: ['simple'], default: 'simple' }
};

function request(overrides = {}) {
  return createJobRequestMessage(
    'ming-test',
    { type: 'image', modelId, positivePrompt: prompt, numberOfMedia: 1, ...overrides },
    options
  );
}

test('existing image requests keep their exact bytes with transparency omitted or false', () => {
  for (const [name, { params, message }] of Object.entries(baseline.requests)) {
    for (const extra of [{}, { transparentBackground: false }]) {
      const wire = createJobRequestMessage(
        `baseline-${name}`,
        { ...params, ...extra },
        baseline.options
      );
      assert.equal(JSON.stringify(wire), JSON.stringify(message), name);
    }
  }
});

test('Ming sends the true-only project flag, original prompt and chosen format', () => {
  for (const outputFormat of [undefined, 'png', 'webp', 'jpg']) {
    const ordinary = request({ outputFormat });
    assert.ok(!Object.hasOwn(ordinary, 'transparentBackground'));
    assert.equal(
      JSON.stringify(request({ outputFormat, transparentBackground: false })),
      JSON.stringify(ordinary)
    );
    assert.equal(ordinary.outputFormat, outputFormat ?? 'png');
    const transparent = request({ outputFormat, transparentBackground: true });
    assert.deepEqual(transparent, { ...ordinary, transparentBackground: true });
    assert.equal(transparent.keyFrames[0].positivePrompt, prompt);
  }
  // Socket admission needs the original model, explicit format and flag to refuse invalid mixes.
  const wrongModel = request({ modelId: 'z_image_turbo_bf16', transparentBackground: true });
  assert.equal(wrongModel.transparentBackground, true);
  assert.equal(wrongModel.keyFrames[0].modelID, 'z_image_turbo_bf16');
});

test('Ming uses Comfy sampling and accepts only its fixed text-to-image recipe', () => {
  const frame = request({ sampler: 'euler', scheduler: 'simple', seed: 0 }).keyFrames[0];
  assert.equal(frame.steps, 12);
  assert.equal(frame.comfySampler, 'euler');
  assert.equal(frame.comfyScheduler, 'simple');
  assert.equal(frame.seed, 0);
  assert.ok(!Object.hasOwn(frame, 'negativePrompt'));
  assert.equal(getMaxContextImages(modelId), 0);
  assert.equal(isEditImageModel(modelId), false);
  for (const [params, error] of [
    [{ steps: 11 }, /12 steps/],
    [{ guidance: 2 }, /guidance of 1/],
    [{ sampler: 'heun' }, /Invalid sampler/],
    [{ scheduler: 'karras' }, /Invalid scheduler/],
    [{ startingImage: true }, /text only/],
    [{ contextImages: [true] }, /text only/],
    [{ negativePrompt: 'blur' }, /negative prompts/],
    [{ loras: ['adapter'] }, /LoRAs/]
  ])
    assert.throws(() => request(params), error);
});

test('Ming passes through named presets and restricts custom sizes to the 1 MP launch grid', () => {
  assert.equal(request({ sizePreset: 'square' }).keyFrames[0].sizePreset, 'square');
  for (const [width, height] of [
    [1024, 1024],
    [1152, 864],
    [864, 1152]
  ]) {
    const frame = request({ width, height }).keyFrames[0];
    assert.deepEqual([frame.sizePreset, frame.width, frame.height], ['custom', width, height]);
  }
  for (const [width, height] of [
    [1024, 1040],
    [1023, 1024],
    [1024, undefined],
    [2048, 2048],
    [2560, 1440],
    [2432, 1824],
    [1664, 2496],
    [2048, 512],
    [496, 1024],
    [1552, 672]
  ]) {
    assert.throws(
      () => request({ width, height }),
      /aligned to 16, 512 to 1536 pixels each and at most 1,048,576 pixels/
    );
  }
});

test('SDK chat selects Ming by name and never falls back to or from it', async () => {
  const otherId = 'z_image_turbo_bf16';
  let available = [
    { id: modelId, media: 'image', workerCount: 100 },
    { id: otherId, media: 'image', workerCount: 1 }
  ];
  const submissions = [];
  const chat = new ChatToolsApi({
    waitForModels: async () => available,
    create: async (params) => {
      submissions.push(params);
      return Object.assign(new EventEmitter(), { jobs: [], waitForCompletion: async () => [] });
    }
  });
  const generate = (args) =>
    chat.execute({
      id: 'ming-tool',
      type: 'function',
      function: { name: 'generate_image', arguments: JSON.stringify({ prompt, ...args }) }
    });
  assert.equal((await generate({})).success, true);
  assert.equal(submissions[0].modelId, otherId);
  assert.ok(!Object.hasOwn(submissions[0], 'transparentBackground'));
  assert.equal(
    (
      await generate({
        model: 'ming-image-design',
        transparentBackground: true,
        outputFormat: 'webp'
      })
    ).success,
    true
  );
  assert.equal(submissions[1].modelId, modelId);
  assert.equal(submissions[1].transparentBackground, true);
  assert.equal(submissions[1].outputFormat, 'webp');
  assert.equal(submissions[1].positivePrompt, prompt);
  assert.equal((await generate({ model: 'z-turbo', transparentBackground: true })).success, false);
  available = available.filter((model) => model.id === otherId);
  assert.equal((await generate({ model: 'ming-image-design' })).success, false);
  assert.equal(submissions.length, 2);
});
