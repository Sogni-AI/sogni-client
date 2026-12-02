'use strict';

const assert = require('node:assert/strict');
const { EventEmitter, once } = require('node:events');
const test = require('node:test');
const ChatToolsApi = require('../dist/Chat/ChatTools.js').default;
const ProjectsApi = require('../dist/Projects/index.js').default;
const Job = require('../dist/Projects/Job.js').default;
const build = require('../dist/Projects/createJobRequestMessage.js').default;
const { mingLayerSetFromResult } = require('../dist/Projects/utils/imageLayers.js');
const { resolveHostedToolModelSelector } = require('../dist/Chat/modelRouting.js');
const { SogniTools } = require('../dist/Chat/tools.js');
const { isComfyModel, getMaxContextImages } = require('../dist/lib/validation.js');
const baseline = require('./fixtures/seedream-request-baseline-5.80.1.json');

const modelId = 'ming_image_02_design_layer_int8_convrot';
const params = {
  type: 'image',
  modelId,
  startingImage: true,
  positivePrompt: '',
  numberOfMedia: 1
};
// Initial canary tier. The desk can extend its live counterpart without an SDK release.
const MING_LAYER_CANARY_TIER = { warmSecondsByBucketAndLayerCount: { 512: { 6: 15.7544 } } };
const options = { type: 'image', ...baseline.options, mingLayerCounts: { 512: [6] } };
const request = (overrides = {}) => build('job', { ...params, ...overrides }, options);
const parts = Array.from({ length: 6 }, (_, i) => ({
  name: `Part ${i + 1}`,
  description: `  Part ${i + 1} — 青  `
}));
const layerSet = {
  primaryRole: 'composite',
  width: 448,
  height: 544,
  layers: parts.map(({ name }, i) => ({ index: i + 1, zIndex: 6 - i, name }))
};
const compositeUrl = 'https://fixture.invalid/composite';
const rawJob = {
  id: 'img',
  imgID: 'img',
  status: 'jobCompleted',
  reason: 'jobCompleted',
  worker: {},
  seedUsed: 42,
  performedSteps: 12,
  result: { layerSet },
  resultUrl: compositeUrl
};
function harness() {
  const client = new EventEmitter();
  client.logger = { debug() {}, info() {}, warn() {}, error() {} };
  client.socket = new EventEmitter();
  client.socket.send = async () => {};
  client.resolveWorkloadAttribution = () => undefined;
  client.rest = {
    get: async () => {
      throw Object.assign(new Error('Not archived'), { status: 404 });
    }
  };
  client.appId = 'layer-test';
  const api = new ProjectsApi({ client, eip712: {} });
  api.getModelOptions = async () => options;
  return { api, client };
}

test('existing request bytes and default tool list stay intact', () => {
  for (const [name, { params, message }] of Object.entries(baseline.requests)) {
    for (const extra of [{}, { mingLayers: undefined }, { mingLayers: { ignored: true } }]) {
      assert.equal(
        JSON.stringify(build(`baseline-${name}`, { ...params, ...extra }, baseline.options)),
        JSON.stringify(message),
        name
      );
    }
  }
  assert.equal(
    SogniTools.all.some((t) => t.function.name === 'decompose_image'),
    false
  );
  assert.equal(
    resolveHostedToolModelSelector('decompose_image', { model: 'ming-image-design-layer' }),
    modelId
  );
  assert.ok(isComfyModel(modelId));
  assert.equal(getMaxContextImages(modelId), 0);
});

test('ordinary chat never selects the decomposition checkpoint, even as the only worker', async () => {
  const chat = new ChatToolsApi({
    waitForModels: async () => [{ id: modelId, media: 'image', workerCount: 100 }],
    create: () => assert.fail('generate_image submitted a decomposition')
  });
  for (const args of [
    { prompt: 'A poster' },
    { prompt: 'A poster', model: 'ming-image-design-layer' }
  ]) {
    const reply = await chat.execute({
      id: 'call',
      type: 'function',
      function: { name: 'generate_image', arguments: JSON.stringify(args) }
    });
    assert.equal(reply.success, false);
  }
});

test('one source selects the fixed PNG recipe and forwards only supplied options unchanged', () => {
  const plain = request();
  assert.equal(plain.outputFormat, 'png');
  assert.equal(plain.numberOfImages, 1);
  assert.ok(!Object.hasOwn(plain, 'mingLayers'));
  const frame = plain.keyFrames[0];
  assert.deepEqual(
    [frame.hasStartingImage, frame.steps, frame.guidanceScale, frame.seed],
    [true, 12, 2, 42]
  );
  assert.ok(!Object.hasOwn(frame, 'strength'));
  assert.ok(!Object.hasOwn(frame, 'negativePrompt'));
  assert.equal(request({ seed: 0 }).keyFrames[0].seed, 0);
  const boxes = parts.map((p, i) => (i < 5 ? { ...p, box: [0, 1, 998, 999] } : p));
  for (const supplied of [
    {},
    { layerCount: 6 },
    { mode: 'general', layers: parts },
    { mode: 'rigging', bucket: 512, layerCount: 6, layers: parts },
    { mode: 'boxes', layers: boxes }
  ]) {
    assert.deepEqual(request({ mingLayers: supplied }), { ...plain, mingLayers: supplied });
  }
});

test('refuses incompatible models, sources, recipes, counts, names and boxes', () => {
  for (const format of ['jpg', 'jpeg', 'webp', 'gif']) {
    assert.throws(() => request({ outputFormat: format }), {
      message: 'Ming Image 0.2 Design-Layer outputs transparent PNG layers'
    });
  }
  for (const modelId of [
    'ming_image_02_design_int8_convrot',
    'seedream-5-5',
    'z_image_turbo_bf16'
  ]) {
    const ordinary = { modelId, startingImage: undefined, positivePrompt: 'A poster' };
    assert.deepEqual(request({ ...ordinary, mingLayers: {} }), request(ordinary));
  }
  for (const bad of [
    { startingImage: false },
    { startingImage: [true] },
    { contextImages: [true] },
    { controlNet: { image: true } },
    { gptImageMask: true },
    { startingImage: 'invalid' },
    { startingImage: {} },
    { sampler: 'heun' },
    { scheduler: 'karras' },
    { numberOfMedia: 2 },
    { steps: 13 },
    { guidance: 3 },
    { startingImageStrength: 0 },
    { loras: ['adapter'] },
    { loraStrengths: [0.4] },
    { negativePrompt: 'noise' }
  ])
    assert.throws(() => request(bad), /Ming Image/);
  for (const bad of [
    null,
    [],
    { size: 512 },
    { mode: 'flat' },
    { bucket: '512' },
    { bucket: 1024 },
    { layerCount: 0 },
    { layerCount: 2.5 },
    { bucket: 512, layerCount: 7 },
    { layers: [] },
    { mode: 'rigging' },
    { mode: 'boxes' },
    { layerCount: 5, layers: parts },
    { layers: [null, ...parts.slice(1)] },
    { layers: [{ description: ' ' }, ...parts.slice(1)] },
    { layers: [{ name: 4, description: 'x' }, ...parts.slice(1)] },
    { layers: [{ description: 'x', role: 'bad' }, ...parts.slice(1)] },
    { mode: 'boxes', layers: parts },
    { mode: 'rigging', layers: parts.map((p) => ({ ...p, box: [0, 0, 5, 5] })) }
  ]) {
    assert.throws(() => request({ mingLayers: bad }));
  }
  for (const box of [
    [0, 0, 1000, 1],
    [-1, 0, 5, 4],
    [0, 0.5, 5, 4],
    [5, 0, 5, 8],
    [0, 5, 8, 5],
    [0, 0, 2],
    null
  ]) {
    assert.throws(
      () => request({ mingLayers: { mode: 'boxes', layers: parts.map((p) => ({ ...p, box })) } }),
      /box/
    );
  }
});

test('plan keeps its descriptions and quotes send only pricing fields on both networks', async () => {
  const { api, client } = harness();
  const input = {
    source_image_url: 'https://fixture.invalid/one.png',
    mode: 'rigging',
    layerCount: 6
  };
  client.rest = {
    post: async (route, body) => {
      assert.equal(route, '/v1/image/planLayers');
      assert.deepEqual(body, input);
      return { layers: parts };
    }
  };
  const plan = await api.planLayers(input);
  const mingLayers = { bucket: 512, mode: 'rigging', layers: plan.layers };
  // SDK transports the Socket quote. These are the two reference-network responses.
  for (const [network, spark] of [
    ['fast', '5.94'],
    ['relaxed', '2.97']
  ]) {
    const paths = [];
    client.socket.get = async (path) => {
      paths.push(path);
      return { quote: { project: { costInSpark: spark } } };
    };
    const quote = {
      model: modelId,
      network,
      imageCount: 1,
      stepCount: 12,
      previewCount: 0,
      outputFormat: 'png'
    };
    assert.equal((await api.estimateCost({ ...quote, mingLayers })).spark, spark);
    const url = new URL(paths[0], 'https://fixture.invalid');
    assert.equal(
      url.pathname,
      `/api/v3/job/estimate/spark/${network}/${modelId}/1/12/0/0/0/0/0/2/euler/0`
    );
    assert.deepEqual(JSON.parse(url.searchParams.get('mingLayers')), {
      bucket: 512,
      mode: 'rigging',
      layerCount: parts.length,
      hasOrderedList: true,
      hasBoxes: false
    });
    await api.estimateCost(quote);
    assert.equal(new URL(paths[1], url).searchParams.has('mingLayers'), false);
    for (const invalid of [
      { outputFormat: 'webp' },
      { startingImageStrength: 0 },
      { cnEnabled: true },
      { contextImages: 1 },
      { mingLayers: { bucket: 1024 } }
    ]) {
      await assert.rejects(api.estimateCost({ ...quote, ...invalid }));
    }
    await api.estimateCost({ ...quote, model: 'seedream-5-5', mingLayers: {} });
    assert.equal(paths.length, 3);
    assert.equal(new URL(paths[2], url).searchParams.has('mingLayers'), false);
  }
});

test('estimate and submission enforce the quoted UTF-8 name size before sending', async () => {
  const { api, client } = harness();
  let quotes = 0;
  client.socket.get = async () => {
    quotes++;
    return { quote: { project: { costInSpark: '1' } } };
  };
  const quote = { model: modelId, network: 'fast', imageCount: 1, stepCount: 12 };
  for (const name of ['x'.repeat(1022), '😀'.repeat(255) + 'ab', '"'.repeat(511)]) {
    const mingLayers = { layers: [...parts.slice(1), { description: 'back', name }] };
    await api.estimateCost({ ...quote, mingLayers });
    assert.equal(request({ mingLayers }).mingLayers.layers.at(-1).name, name);
    mingLayers.layers.at(-1).name += 'a';
    await assert.rejects(
      api.estimateCost({ ...quote, mingLayers }),
      /layer 6.*1024 encoded bytes/i
    );
    await assert.rejects(api.create({ ...params, mingLayers }), /layer 6.*1024 encoded bytes/i);
  }
  assert.equal(quotes, 3);
});

test('uses the advertised count table and leaves the default bucket to the server', async () => {
  const { api } = harness();
  api.getSupportedModels = async () => [{ id: modelId, tier: 'layer' }];
  let pricing = MING_LAYER_CANARY_TIER;
  const capabilities = {};
  api._getModelTiers = async () => ({
    layer: {
      type: 'image',
      steps: { min: 12, max: 12, default: 12 },
      mingLayerPricing: pricing,
      ...capabilities
    }
  });
  const catalog = () => ProjectsApi.prototype.getModelOptions.call(api, modelId);
  const initial = await catalog();
  assert.deepEqual(initial.mingLayerCounts, { 512: [6] });
  assert.deepEqual(initial.mingLayerModes, []);
  assert.equal(initial.mingLayerPlan, false);
  Object.assign(capabilities, { mingLayerModes: ['general', 'boxes'], mingLayerPlan: false });
  const make = (mingLayers, opts) => build('job', { ...params, mingLayers }, opts);
  assert.throws(() => make({ bucket: 1024, layerCount: 6 }, initial), /no qualified price/);
  pricing = {
    warmSecondsByBucketAndLayerCount: { 512: { 3: 10.61, 6: 15.03, 8: 17.85 }, 1024: { 6: 63.76 } }
  };
  const expanded = await catalog();
  assert.deepEqual(expanded.mingLayerModes, ['general', 'boxes']);
  assert.equal(expanded.mingLayerPlan, false);
  capabilities.mingLayerPlan = true;
  assert.equal((await catalog()).mingLayerPlan, true);
  assert.throws(() => make({ layerCount: 7 }, expanded), /Count-only/);
  assert.deepEqual(expanded.mingLayerCounts, { 512: [3, 6, 8], 1024: [6] });
  for (const mingLayers of [
    { bucket: 1024, layerCount: 6 },
    { bucket: 512, layerCount: 8, layers: [...parts, ...parts.slice(0, 2)] },
    { layerCount: 6 }
  ]) {
    assert.deepEqual(make(mingLayers, expanded).mingLayers, mingLayers);
  }
});

test('one completed job emits the composite once and signs each editable member on demand', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { api, client } = harness();
  const project = await api.create(params);
  const events = [];
  api.on('job', (e) => {
    if (e.type === 'completed') events.push(e);
  });
  const completed = project.waitForCompletion();
  const original = once(project, 'jobCompleted');
  client.socket.emit('jobResult', {
    jobID: project.id,
    imgID: 'img',
    resultUrl: compositeUrl,
    layerSet
  });
  const [job] = await original;
  client.socket.emit('jobState', { type: 'jobCompleted', jobID: project.id });
  assert.deepEqual(await completed, [compositeUrl]);
  assert.equal(job, project.jobs[0]);
  assert.deepEqual(job.layerSet, layerSet);
  assert.equal(job.layers, undefined);
  assert.deepEqual(
    events.map((e) => e.layerSet),
    [layerSet]
  );
  assert.equal(await job.getResultUrl(), compositeUrl);
  const calls = [];
  client.rest = {
    get: async (route, query) => {
      assert.equal(route, '/v1/image/downloadUrl');
      calls.push(query);
      return {
        data: { downloadUrl: `https://fixture.invalid/${query.layerIndex}/${calls.length}` }
      };
    }
  };
  for (const { zIndex } of layerSet.layers) await job.getLayerUrl(zIndex);
  const fresh = await job.getLayerUrl(6);
  assert.equal(fresh, 'https://fixture.invalid/6/7');
  assert.deepEqual(
    calls.map((c) => c.layerIndex),
    [6, 5, 4, 3, 2, 1, 6]
  );
  assert.deepEqual(calls[0], {
    jobId: project.id,
    imageId: job.id,
    type: 'complete',
    layerIndex: 6
  });
  for (const index of [0, 7, 1.5, '1'])
    await assert.rejects(job.getLayerUrl(index), /Layer is not available/);
  assert.equal(calls.length, 7);
});

test('an untracked live result can mint its composite from the complete manifest', async () => {
  const { api, client } = harness();
  const calls = [];
  client.rest.get = async (route, query) => {
    calls.push([route, query]);
    return { data: { downloadUrl: compositeUrl } };
  };
  const completed = once(api, 'job');
  client.socket.emit('jobResult', { jobID: 'other-tab', imgID: 'output', layerSet });
  const [event] = await completed;
  assert.deepEqual(event.layerSet, layerSet);
  assert.equal(event.resultUrl, compositeUrl);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], '/v1/image/downloadUrl');
  assert.equal(calls[0][1].layerIndex, undefined);
});

test('hydration, REST sync, owner lookup and reconnect recover the same layer set', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { api, client } = harness();
  const project = await api.create(params);
  const job = Job.fromRaw({ id: project.id, stepCount: 12 }, rawJob, {
    api,
    project,
    logger: client.logger
  });
  assert.deepEqual(job.layerSet, layerSet);
  const another = { ...layerSet, layers: layerSet.layers.map((l) => ({ ...l, name: 'Restored' })) };
  await job._syncWithRestData({ ...rawJob, result: { layerSet: another } });
  assert.deepEqual(job.layerSet, another);
  const snapshot = {
    id: project.id,
    model: { id: modelId, type: 'image' },
    imageCount: 1,
    stepCount: 12,
    status: 'completed',
    finished: true,
    reason: 'allJobsCompleted',
    workerJobs: [],
    completedWorkerJobs: [rawJob]
  };
  api.getStatus = async () => snapshot;
  const detail = await api.getResult(project.id);
  assert.deepEqual(detail.jobs[0].layerSet, layerSet);
  const done = once(api, 'projectsSynced');
  client.emit('connected', { network: 'fast' });
  client.socket.emit('authenticated', {
    clientType: 'artist',
    activeProjects: [],
    unclaimedCompletedProjects: [{ ...snapshot, appId: client.appId }]
  });
  await done;
  assert.deepEqual(project.job('img').layerSet, layerSet);
  assert.deepEqual(await project.waitForCompletion(), [compositeUrl]);
});

test('omits malformed, incomplete, canceled, withheld and unrelated layer descriptors', () => {
  for (const bad of [
    { ...layerSet, width: 0 },
    { ...layerSet, primaryRole: 'layer' },
    { ...layerSet, layers: [] },
    { ...layerSet, layers: layerSet.layers.slice(1) },
    { ...layerSet, layers: layerSet.layers.toReversed() },
    { ...layerSet, layers: layerSet.layers.map((l) => ({ ...l, zIndex: 1 })) }
  ])
    assert.equal(mingLayerSetFromResult(bad), undefined);
  const { api, client } = harness();
  for (const [id, override] of [
    [modelId, { reason: 'artistCanceled' }],
    [modelId, { triggeredNSFWFilter: true }],
    [modelId, { status: 'jobError' }],
    ['seedream-5-5', {}]
  ]) {
    const job = Job.fromRaw(
      { id: 'project', stepCount: 12 },
      { ...rawJob, ...override },
      { api, project: { params: { modelId: id } }, logger: client.logger }
    );
    assert.equal(job.layerSet, undefined);
  }
});
