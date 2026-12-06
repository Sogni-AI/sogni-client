'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const test = require('node:test');
const createJobRequestMessage = require('../dist/Projects/createJobRequestMessage.js').default;
const ChatToolsApi = require('../dist/Chat/ChatTools.js').default;
const ProjectsApi = require('../dist/Projects/index.js').default;
const { isEditImageModel, resolveHostedToolModelSelector } = require('../dist/Chat/modelRouting.js');
const { getMaxContextImages } = require('../dist/lib/validation.js');
const baseline = require('./fixtures/seedream-request-baseline-5.80.1.json');

const modelId = 'ming_image_02_design_int8_convrot';
const prompt = 'A paper label reading “CAFÉ”, with a fine gold border.';
const mingSizeError =
  'Ming Image 0.2 Design needs both sides aligned to 16, 512 to 1536 pixels each and at most 1,048,576 pixels.';
const mingOpaqueEditError =
  'Ming Image 0.2 Design edits are opaque; transparent background is text to image only';
const tinyPngDataUri =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';
const options = {
  type: 'image',
  steps: { min: 12, max: 12, default: 12, step: 1 },
  sampler: { allowed: ['euler'], default: 'euler' },
  scheduler: { allowed: ['simple'], default: 'simple' }
};

function request(overrides = {}, modelOptions = options) {
  return createJobRequestMessage(
    'ming-test',
    { type: 'image', modelId, positivePrompt: prompt, numberOfMedia: 1, ...overrides },
    modelOptions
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

test('Ming uses Comfy sampling and accepts its fixed recipe for T2I and 1-image opaque edits', () => {
  const frame = JSON.parse(JSON.stringify(request({ seed: 0 }))).keyFrames[0];
  assert.deepEqual([frame.steps, frame.guidanceScale, frame.comfySampler, frame.comfyScheduler],
    [12, 1, 'euler', 'simple']);
  const recipe = { steps: 12, guidance: 1, sampler: 'euler', scheduler: 'simple', seed: 0 };
  assert.deepEqual(request(recipe).keyFrames[0], request({ seed: 0 }).keyFrames[0]);
  assert.equal(frame.seed, 0);
  assert.equal(frame.hasContextImage1, false);
  assert.ok(!Object.hasOwn(frame, 'negativePrompt'));
  assert.equal(getMaxContextImages(modelId), 1);
  assert.equal(isEditImageModel(modelId), true);
  assert.equal(resolveHostedToolModelSelector('edit_image', { model: 'ming-image-design' }), modelId);

  // 1 context image opaque edit succeeds and sets hasContextImage1 without transparentBackground.
  const editWire = request({ contextImages: [true], seed: 0 });
  assert.equal(editWire.keyFrames[0].hasContextImage1, true);
  assert.equal(editWire.keyFrames[0].hasContextImage2, false);
  assert.deepEqual(
    [
      editWire.keyFrames[0].steps,
      editWire.keyFrames[0].guidanceScale,
      editWire.keyFrames[0].comfySampler,
      editWire.keyFrames[0].comfyScheduler
    ],
    [12, 1, 'euler', 'simple']
  );
  assert.ok(!Object.hasOwn(editWire, 'transparentBackground'));
  assert.equal(
    JSON.stringify(request({ contextImages: [true], seed: 0, transparentBackground: false })),
    JSON.stringify(editWire)
  );
  // Empty contextImages array is T2I and still allows transparentBackground: true.
  const emptyContextTransparent = request({ contextImages: [], transparentBackground: true });
  assert.equal(emptyContextTransparent.transparentBackground, true);
  assert.equal(emptyContextTransparent.keyFrames[0].hasContextImage1, false);

  for (const [params, error] of [
    [{ steps: 11 }, /12 steps/],
    [{ guidance: 2 }, /guidance of 1/],
    [{ startingImage: true }, /startingImage or controlNet/],
    [{ controlNet: { name: 'canny' } }, /startingImage or controlNet/],
    [{ contextImages: [true, true] }, /at most 1 non-empty context image/],
    [{ contextImages: [null] }, /at most 1 non-empty context image/],
    [{ contextImages: [true], transparentBackground: true }, { message: mingOpaqueEditError }],
    [{ negativePrompt: 'blur' }, /negative prompts/],
    [{ loras: ['adapter'] }, /LoRAs/]
  ])
    assert.throws(() => request(params), error);

  const flexible = {
    ...options,
    sampler: { allowed: ['euler', 'heun'], default: 'heun' },
    scheduler: { allowed: ['simple', 'karras'], default: 'karras' }
  };
  assert.throws(() => request({ sampler: 'heun' }, flexible), /requires the euler sampler/);
  assert.throws(() => request({ scheduler: 'karras' }, flexible), /requires the simple scheduler/);
  assert.deepEqual(request({}, flexible), request({}));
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

function imageChat(entries) {
  const submissions = [];
  const chat = new ChatToolsApi({
    waitForModels: async () => entries.map(([id, workerCount]) => ({ id, media: 'image', workerCount })),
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
  const edit = (args) =>
    chat.execute({
      id: 'ming-edit-tool',
      type: 'function',
      function: { name: 'edit_image', arguments: JSON.stringify({ prompt, ...args }) }
    });
  return { generate, edit, submissions };
}

test('Ming estimates quote the recipe it submits and refuse invalid canvases before transport', async () => {
  const api = Object.create(ProjectsApi.prototype);
  const urls = [];
  api.getModelOptions = async () => options;
  api.getSizePresets = async () => [{ id: 'square', width: 1024, height: 1024 }];
  api.client = { socket: { get: async (url) => {
    urls.push(url);
    return { quote: { project: {} } };
  } } };
  const estimate = (params) => api.estimateCost({
    model: modelId, imageCount: 1, stepCount: 12, previewCount: 0, ...params
  });
  // The quote carries the steps, guidance and sampler the submitted keyframe carries.
  const frame = request({ width: 1024, height: 1024 }).keyFrames[0];
  const prefix = `/api/v3/job/estimate/spark/fast/${modelId}/1/${frame.steps}/0/0/0`;
  const suffix = `${frame.guidanceScale}/${frame.comfySampler}/0`;
  assert.equal(`${prefix}/1024/1024/${suffix}`,
    `/api/v3/job/estimate/spark/fast/${modelId}/1/12/0/0/0/1024/1024/1/euler/0`);
  // Reviewer counterexample: 12 steps, Euler, guidance omitted quoted guidance 0.
  for (const controls of [
    { sampler: 'euler' }, {}, { guidance: 0 }, { stepCount: 50, guidance: 4, sampler: 'heun' }
  ]) {
    await estimate({ width: 1024, height: 1024, ...controls });
    assert.equal(urls.at(-1), `${prefix}/1024/1024/${suffix}`, JSON.stringify(controls));
  }
  await estimate({ sizePreset: 'square' });
  assert.equal(urls.at(-1), `${prefix}/1024/1024/${suffix}`);
  await estimate({ width: 1536, height: 672 });
  assert.equal(urls.at(-1), `${prefix}/1536/672/${suffix}`);
  await estimate({ width: 1024, height: 1024, contextImages: 1 });
  assert.equal(urls.at(-1), `${prefix}/1024/1024/${frame.guidanceScale}/${frame.comfySampler}/1`);
  const count = urls.length;
  await assert.rejects(
    estimate({ width: 1024, height: 1024, contextImages: 2 }),
    /at most 1 non-empty context image/
  );
  for (const params of [
    { width: 2048, height: 512, stepCount: 50, guidance: 4, sampler: 'euler' },
    { width: 496, height: 1024 }, { width: 1024, height: 1040 }, { width: 1023, height: 1024 },
    { width: 2048, height: 2048 }, { width: 512 }, { height: 512 }, { sizePreset: 'custom' }
  ]) {
    await assert.rejects(estimate(params), { message: mingSizeError }, JSON.stringify(params));
    assert.throws(() => request({ width: params.width, height: params.height, sizePreset: params.sizePreset }),
      { message: mingSizeError });
  }
  assert.equal(urls.length, count);

  // Other models keep quoting what the caller passed.
  for (const [params, url] of [
    [{ model: 'z_image_turbo_bf16', stepCount: 50, guidance: 4, sampler: 'euler', width: 2048, height: 512 },
      '/api/v3/job/estimate/spark/fast/z_image_turbo_bf16/1/50/0/0/0/2048/512/4/euler/0'],
    [{ model: 'z_image_turbo_bf16', width: 496, height: 1024 },
      '/api/v2/job/estimate/spark/fast/z_image_turbo_bf16/1/12/0/0/0/496/1024']
  ]) {
    await estimate(params);
    assert.equal(urls.at(-1), url);
  }
});

const zTurbo = 'z_image_turbo_bf16';
const steppe = 'moss_image_sft_int8_convrot_steppe_2x';
const kandinsky = 'kandinsky_imagesr2_int8_convrot';

test('direct Ming calls refuse image inputs and invalid canvases before creating a project', async () => {
  const { generate, submissions } = imageChat([[modelId, 1], [zTurbo, 5]]);
  for (const model of ['ming-image-design', modelId]) {
    for (const fields of [
      { sourceImageIndex: 0, starting_image_strength: 0.5 }, { sourceImageIndex: 0 },
      { starting_image_strength: 0 }, { sourceImageIndex: -1 }, { referenceImageIndices: [0] },
      { reference_image_urls: ['fixture'] }, { contextImages: ['fixture'] },
      { controlNet: {} }, { startingImage: 'fixture' }
    ]) {
      const result = await generate({ model, ...fields });
      assert.equal(result.success, false);
      assert.equal(
        result.error,
        'Ming Image 0.2 Design generate_image takes text only; use edit_image with 1 reference image to edit.'
      );
    }
    for (const fields of [
      { aspectRatio: '2048x512' }, { aspectRatio: '512 × 2048' }, { width: 496 }, { height: 512 },
      { width: 1024, height: 1040 }, { width: 1023, height: 1024 }, { width: 0, height: 512 },
      { width: 1024, height: 1024, aspectRatio: '2048x512' }
    ]) {
      const result = await generate({ model, ...fields });
      assert.equal(result.success, false);
      assert.equal(result.error, mingSizeError);
    }
  }
  assert.equal(submissions.length, 0);
  for (const aspectRatio of ['1:1', '1024x1024']) {
    assert.equal((await generate({ model: modelId, aspectRatio, referenceImageIndices: [] })).success, true);
  }
  assert.equal((await generate({ model: modelId, width: 1536, height: 672 })).success, true);
  assert.deepEqual(submissions.at(-1), {
    type: 'image', modelId, positivePrompt: prompt, numberOfMedia: 1,
    width: 1536, height: 672, sizePreset: 'custom'
  });
  const fallback = imageChat([[zTurbo, 1]]);
  const legacyArgs = { width: 496, sourceImageIndex: 0, starting_image_strength: 0.5, aspectRatio: '2048x512' };
  for (const model of ['z-turbo', 'ming-image-design']) {
    assert.equal((await fallback.generate({ model, ...legacyArgs })).success, true);
    assert.deepEqual(fallback.submissions.at(-1), {
      type: 'image', modelId: zTurbo, positivePrompt: prompt, numberOfMedia: 1
    });
  }
});

test('prompt-only generation excludes the launch models even with the most workers', async () => {
  for (const id of [modelId, steppe, kandinsky]) {
    const { generate, submissions } = imageChat([[zTurbo, 1], [id, 100]]);
    assert.equal((await generate({})).success, true);
    assert.equal(submissions[0].modelId, zTurbo);
    assert.ok(!Object.hasOwn(submissions[0], 'transparentBackground'));
  }
  const onlyUpscaler = imageChat([[kandinsky, 100]]);
  for (const args of [{}, { model: kandinsky }]) {
    assert.equal((await onlyUpscaler.generate(args)).success, false);
  }
  assert.equal(onlyUpscaler.submissions.length, 0);
});

test('named Ming and Steppe win by selector or id, with the usual unavailable-model fallback', async () => {
  const { generate, submissions } = imageChat([[zTurbo, 100], [modelId, 1], [steppe, 1]]);
  for (const [model, expected] of [['moss-steppe-2x', steppe], [steppe, steppe], [modelId, modelId]]) {
    assert.equal((await generate({ model })).success, true);
    assert.equal(submissions.at(-1).modelId, expected);
  }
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
  assert.equal(submissions.at(-1).modelId, modelId);
  assert.equal(submissions.at(-1).transparentBackground, true);
  assert.equal(submissions.at(-1).outputFormat, 'webp');
  assert.equal(submissions.at(-1).positivePrompt, prompt);
  assert.equal((await generate({ model: 'z-turbo', transparentBackground: true })).success, false);
  const fallback = imageChat([[zTurbo, 1], [kandinsky, 100]]);
  for (const model of ['seedream-5-0-pro', 'moss-steppe-2x', steppe, 'ming-image-design', modelId, kandinsky]) {
    assert.equal((await fallback.generate({ model })).success, true);
    assert.equal(fallback.submissions.at(-1).modelId, zTurbo);
  }
});

test('Ming chat edit_image routing requires naming Ming, caps at 1 image, and refuses transparency', async () => {
  const qwenLightning = 'qwen_image_edit_2511_fp8_lightning';
  const { edit, submissions } = imageChat([[qwenLightning, 1], [modelId, 100]]);

  // Model-less edit_image never auto-selects Ming even when it has the most workers.
  const defaultEdit = await edit({ source_image_url: tinyPngDataUri });
  assert.equal(defaultEdit.success, true);
  assert.equal(submissions.at(-1).modelId, qwenLightning);

  // Named Ming edit with 1 context image succeeds (both selector and raw id).
  for (const model of ['ming-image-design', modelId]) {
    const ok = await edit({ model, source_image_url: tinyPngDataUri, width: 1024, height: 1024 });
    assert.equal(ok.success, true);
    const submitted = submissions.at(-1);
    assert.equal(submitted.modelId, modelId);
    assert.equal(submitted.contextImages.length, 1);
    assert.ok(!Object.hasOwn(submitted, 'transparentBackground'));
    assert.equal(submitted.width, 1024);
    assert.equal(submitted.height, 1024);
  }

  const submittedBeforeErrors = submissions.length;
  // 2 images are rejected.
  const twoImages = await edit({
    model: 'ming-image-design',
    source_image_url: tinyPngDataUri,
    reference_image_urls: [tinyPngDataUri]
  });
  assert.equal(twoImages.success, false);
  assert.match(twoImages.error, /accepts at most 1 reference images/);

  // Transparent background is rejected on Ming edits with the exact error.
  for (const model of ['ming-image-design', modelId]) {
    const transparentEdit = await edit({
      model,
      source_image_url: tinyPngDataUri,
      transparentBackground: true
    });
    assert.equal(transparentEdit.success, false);
    assert.equal(transparentEdit.error, mingOpaqueEditError);
  }

  // Unsupported edit inputs and invalid canvases are rejected before project creation.
  for (const [fields, expected] of [
    [{ negative_prompt: 'blur' }, /negative prompts or LoRAs/],
    [{ mask_image_url: tinyPngDataUri }, /does not support startingImage, controlNet, masks, or markup/],
    [{ width: 2048, height: 512 }, mingSizeError],
    [{ aspectRatio: '2048x512' }, mingSizeError]
  ]) {
    const bad = await edit({ model: 'ming-image-design', source_image_url: tinyPngDataUri, ...fields });
    assert.equal(bad.success, false);
    if (typeof expected === 'string') assert.equal(bad.error, expected);
    else assert.match(bad.error, expected);
  }
  assert.equal(submissions.length, submittedBeforeErrors);
});

test('legacy catalog selections reproduce the 5.92.0 generate_image request bytes', async () => {
  const moss = 'moss_image_sft_int8_convrot';
  const seedream = 'seedream-5-0-pro';
  const krea = 'krea2_turbo_fp8_scaled';
  const catalog = [[seedream, 99], [zTurbo, 8], [krea, 8], [moss, 2]];
  const { generate, submissions } = imageChat(catalog);
  for (const [args, expected] of [
    [{}, zTurbo], [{ model: 'krea-2-turbo' }, krea], [{ model: 'moss-image' }, moss],
    [{ model: seedream }, seedream], [{ model: 'seedream-5-5-uncensored' }, zTurbo],
    [{ model: 'missing-model' }, zTurbo]
  ]) {
    assert.equal((await generate(args)).success, true);
    assert.equal(JSON.stringify(submissions.at(-1)),
      JSON.stringify({ type: 'image', modelId: expected, positivePrompt: prompt, numberOfMedia: 1 }));
  }
});
