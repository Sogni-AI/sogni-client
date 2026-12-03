'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { SogniClient } = require('../dist/index.js');

const LIST = '/api/v1/models/list';
const TIERS = '/api/v2/models/tiers';
const LAYER = 'ming_image_02_design_layer_int8_convrot';
const OTHER = 'sample-image';
const refresh = { forceRefresh: true };
const imageTier = { type: 'image', steps: { min: 12, max: 12, default: 12 } };
const wide = { 512: { 3: 1 }, 1024: { 6: 1 } };
const draft = { 512: { 3: 1 } };

async function catalog(t) {
  const sdk = await SogniClient.createInstance({ disableSocket: true });
  const models = [{ id: OTHER, tier: 'ordinary' }];
  const tiers = { ordinary: imageTier };
  const get = t.mock.method(sdk.apiClient.socket, 'get', async (path) => {
    if (path === LIST) return structuredClone(models);
    assert.equal(path, TIERS);
    return structuredClone(tiers);
  });
  const paths = () => get.mock.calls.map((call) => call.arguments[0]);
  const layer = (counts) => {
    if (!tiers.layer) models.push({ id: LAYER, tier: 'layer' });
    tiers.layer = {
      ...imageTier,
      mingLayerModes: ['general'],
      mingLayerPricing: { warmSecondsByBucketAndLayerCount: counts }
    };
  };
  return { projects: sdk.projects, get, paths, layer };
}

test('a cached missing model appears only after an explicit refresh', async (t) => {
  const { projects, paths, layer } = await catalog(t);
  await assert.rejects(projects.getModelOptions(LAYER), /not supported/);
  assert.deepEqual(paths(), [LIST, TIERS]);
  layer(wide);
  for (const options of [undefined, {}, { forceRefresh: false }]) {
    await assert.rejects(projects.getModelOptions(LAYER, options), /not supported/);
  }
  assert.deepEqual(paths(), [LIST, TIERS]);
  const options = await projects.getModelOptions(LAYER, refresh);
  assert.deepEqual(options.mingLayerCounts, { 512: [3], 1024: [6] });
  assert.deepEqual(await projects.getModelOptions(LAYER), options);
  assert.deepEqual(paths(), [LIST, TIERS, LIST, TIERS]);
});

test('an existing model sees a narrowed tier only after an explicit refresh', async (t) => {
  const { projects, paths, layer } = await catalog(t);
  layer(wide);
  const original = await projects.getModelOptions(LAYER);
  layer(draft);
  assert.deepEqual((await projects.getModelOptions(LAYER)).mingLayerCounts, {
    512: [3],
    1024: [6]
  });
  assert.deepEqual(paths(), [LIST, TIERS]);
  const narrowed = await projects.getModelOptions(LAYER, refresh);
  assert.notDeepEqual(narrowed, original);
  assert.deepEqual(narrowed.mingLayerCounts, { 512: [3] });
  assert.deepEqual(await projects.getModelOptions(LAYER), narrowed);
  assert.deepEqual(paths(), [LIST, TIERS, LIST, TIERS]);
});

for (const failedPath of [LIST, TIERS]) {
  test(`an ordinary lookup retries the expired cache after ${failedPath} fails`, async (t) => {
    const { projects, get, paths, layer } = await catalog(t);
    layer(wide);
    await projects.getModelOptions(LAYER);
    layer(draft);
    get.mock.mockImplementationOnce(
      async () => {
        throw new Error('offline');
      },
      failedPath === LIST ? 2 : 3
    );
    await assert.rejects(projects.getModelOptions(LAYER, refresh), /offline/);
    const afterFailure = paths();
    assert.deepEqual(
      afterFailure,
      failedPath === LIST ? [LIST, TIERS, LIST] : [LIST, TIERS, LIST, TIERS]
    );
    assert.deepEqual((await projects.getModelOptions(LAYER)).mingLayerCounts, { 512: [3] });
    assert.deepEqual(
      paths().slice(afterFailure.length),
      failedPath === LIST ? [LIST, TIERS] : [TIERS]
    );
  });
}

test('warm default lookups preserve Fast, estimate, Relaxed request order', async (t) => {
  const sdk = await SogniClient.createInstance({ disableSocket: true });
  const { projects } = sdk;
  const fast = '/api/v1/status/network/fast/models';
  const relaxed = '/api/v1/status/network/relaxed/models';
  const price = `/api/v2/job/estimate/spark/fast/${OTHER}/1/1/0/0/0/0/0`;
  const get = t.mock.method(sdk.apiClient.socket, 'get', async (path) => {
    if (path === LIST) return [{ id: OTHER, tier: 'ordinary', SID: 1 }];
    if (path === TIERS) return { ordinary: imageTier };
    if (path === fast || path === relaxed) return { 1: 1 };
    assert.equal(path, price);
    return { quote: { project: { costInToken: '1' } } };
  });
  await projects.getModelOptions(OTHER);
  const [quote, available] = await Promise.all([
    projects.estimateCost({ model: OTHER, imageCount: 1, stepCount: 1, previewCount: 0 }),
    projects.getAvailableModels('fast').then(() => projects.getAvailableModels('relaxed'))
  ]);
  assert.equal(quote.token, '1');
  assert.equal(available[0].id, OTHER);
  assert.deepEqual(
    get.mock.calls.map((call) => call.arguments[0]),
    [LIST, TIERS, fast, price, relaxed]
  );
});
