'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const sdk = require('../dist');
const {
  PREFERRED_MODEL_IDS,
  isEditImageModel,
  resolveHostedToolModelSelector
} = require('../dist/Chat/modelRouting.js');
const createJobRequestMessage = require('../dist/Projects/createJobRequestMessage.js').default;
const ProjectsApi = require('../dist/Projects/index.js').default;
const { options } = require('./fixtures/seedream-request-baseline-5.80.1.json');

const standard55 = 'seedream-5-5';
const standardPro = 'seedream-5-0-pro';
const uncensored55 = 'seedream-5-5-uncensored';
const uncensoredPro = 'seedream-5-0-pro-uncensored';

function request(modelId, params) {
  return createJobRequestMessage(
    'test-image',
    { type: 'image', modelId, positivePrompt: 'A white cat', numberOfMedia: 1, ...params },
    options
  );
}

test('Standard IDs and artist-facing names resolve on both image tools', () => {
  assert.equal(sdk.SEEDREAM_5_5_MODEL_ID, standard55);
  assert.equal(sdk.SEEDREAM_5_PRO_MODEL_ID, standardPro);
  assert.equal(PREFERRED_MODEL_IDS.image.seedream55, standard55);
  assert.equal(PREFERRED_MODEL_IDS.image.seedream5Pro, standardPro);
  for (const [model, aliases] of [
    [standard55, ['Seedream 5.5 Standard', 'Seedream 5.5 Filtered']],
    [standardPro, ['Seedream 5.0 Pro', 'Seedream 5 Pro', 'Seedream 5.0 Pro Standard']],
    [uncensored55, ['Seedream 5.5']],
    [uncensoredPro, ['Seedream Uncensored']]
  ]) {
    assert.ok(sdk.isSeedreamModel(model));
    assert.ok(isEditImageModel(model));
    for (const tool of ['generate_image', 'edit_image']) {
      for (const name of [model, ...aliases]) {
        assert.equal(resolveHostedToolModelSelector(tool, { model: name }), model);
      }
    }
  }
});

test('Standard image requests carry the same fields as their Uncensored twins', () => {
  const layers = {
    contextImages: ['poster'],
    seedreamLayerDecomposition: true,
    seedreamLayerSize: '2K'
  };
  for (const [standard, uncensored] of [
    [standardPro, uncensoredPro],
    [standard55, uncensored55]
  ]) {
    const cases = [{}, layers];
    for (const outputFormat of ['png', 'jpg', 'webp']) {
      cases.push({
        contextImages: Array(10).fill('portrait'),
        negativePrompt: 'blurry',
        outputFormat
      });
    }
    if (standard === standard55) {
      cases.push({ seedreamBackground: 'transparent', outputFormat: 'webp' });
      cases.push({ ...layers, seedreamLayerMaxImages: 100, seedreamLayerTextRecognition: true });
    }
    for (const params of cases) {
      const expected = request(uncensored, params);
      assert.equal(expected.keyFrames[0].modelID, uncensored);
      expected.keyFrames[0].modelID = standard;
      assert.deepEqual(request(standard, params), expected);
    }
    assert.throws(() => request(standard, { contextImages: Array(11).fill('ref') }), /up to 10/);
    assert.throws(
      () => request(standard, { ...layers, contextImages: [] }),
      /exactly one reference/
    );
  }
  for (const option of [
    { seedreamBackground: 'opaque' },
    { seedreamLayerMaxImages: 2 },
    { seedreamLayerTextRecognition: true }
  ]) {
    assert.throws(() => request(standardPro, { ...layers, ...option }), /requires seedream-5-5$/);
  }
});

test('both 5.5 IDs accept every 4K size and enforce the pixel and aspect limits', () => {
  for (const model of [standard55, uncensored55]) {
    for (const [width, height] of [
      [2880, 2880],
      [3840, 2160],
      [2160, 3840],
      [3264, 2448],
      [2448, 3264],
      [3504, 2336],
      [2336, 3504],
      [4368, 1872],
      [11520, 720],
      [720, 11520]
    ]) {
      const frame = request(model, { width, height }).keyFrames[0];
      assert.deepEqual([frame.width, frame.height], [width, height]);
    }
    // Every integer factor pair of 8,294,401 is also outside the aspect limit.
    assert.throws(() => request(model, { width: 13801, height: 601 }), /Width/);
    assert.throws(() => request(model, { width: 2881, height: 2880 }), /8,294,400 pixels/);
    assert.throws(() => request(model, { width: 4096, height: 240 }), /aspect ratio/);
  }
  for (const model of [standardPro, uncensoredPro]) {
    assert.equal(request(model, { width: 2048, height: 2048 }).keyFrames[0].width, 2048);
    assert.throws(() => request(model, { width: 2049, height: 2048 }), /4,194,304 pixels/);
  }
});

test('quotes send the chosen model, dimensions and layer controls and preserve the quoted price', async () => {
  // The service sets the price. Exercise the SDK with a service response for each size band.
  for (const [model, width, height, spark] of [
    [standard55, 1536, 1536, '5.6'],
    [standard55, 2048, 2048, '9.8'],
    [standard55, 3840, 2160, '22.12'],
    [uncensored55, 1536, 1536, '6'],
    [uncensored55, 2048, 2048, '10.5'],
    [uncensored55, 3840, 2160, '23.7'],
    [standardPro, 1536, 1536, '12.6'],
    [standardPro, 2048, 2048, '25.2'],
    [uncensoredPro, 1536, 1536, '13.5'],
    [uncensoredPro, 2048, 2048, '27']
  ]) {
    const paths = [];
    const projects = Object.create(ProjectsApi.prototype);
    projects.getModelOptions = async () => options;
    projects.client = {
      socket: {
        get: async (path) => {
          paths.push(path);
          return { quote: { project: { costInSpark: spark, costInToken: spark } } };
        }
      }
    };
    const base = { model, width, height, imageCount: 1, stepCount: 1, previewCount: 0 };
    assert.equal((await projects.estimateCost(base)).spark, spark);
    assert.equal(paths[0], `/api/v2/job/estimate/spark/fast/${model}/1/1/0/0/0/${width}/${height}`);
    if (width !== 1536) continue;
    const is55 = model === standard55 || model === uncensored55;
    await projects.estimateCost({
      ...base,
      contextImages: 1,
      seedreamLayerDecomposition: true,
      seedreamLayerSize: '2K',
      ...(is55 && { seedreamLayerMaxImages: 8, seedreamLayerTextRecognition: true })
    });
    assert.equal(
      paths[1],
      `/api/v3/job/estimate/spark/fast/${model}/1/1/0/0/0/${width}/${height}/0/_/1` +
        '?seedreamLayerDecomposition=true&seedreamLayerSize=2K' +
        (is55 ? '&seedreamLayerMaxImages=8' : '')
    );
  }
});
