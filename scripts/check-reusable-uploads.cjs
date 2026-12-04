'use strict';
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const ReusableUploads = require('../dist/Projects/ReusableUploads.js').default;
const { ApiError } = require('../dist/ApiClient/index.js');

async function main() {
  const originalFetch = global.fetch;
  let uploaded = 0;
  let ready = false;
  const bindings = [];
  const calls = [];
  const record = { id: 'asset-id', name: 'Saved upload', bytes: 5, contentType: 'image/png', state: 'ready', createdAt: 1, expiresAt: 2 };
  const rest = {
    async get(path) { return { data: path.endsWith('/capabilities') ? { enabled: true } : { assets: [record], limits: {} } }; },
    async delete(path) { calls.push(path); },
    async post(path, data) {
      calls.push(path);
      if (path.endsWith('/prepare')) {
        assert.match(data.sha256, /^[a-f0-9]{64}$/);
        return { data: { ...record, state: ready ? 'ready' : 'uploading', reused: ready,
          uploadUrl: 'https://uploads.example.test/file', uploadHeaders: { 'Content-Type': 'image/png', 'If-None-Match': '*' } } };
      }
      if (path.endsWith('/finalize')) { ready = true; return { data: record }; }
      if (path.endsWith('/bind')) { bindings.push(data); return { data: { contentType: 'image/png' } }; }
      throw new Error('Unexpected request');
    }
  };
  try {
    global.fetch = async (_url, init) => {
      uploaded += 1;
      assert.equal(init.credentials, 'omit');
      assert.equal(init.redirect, 'error');
      assert.equal(init.headers['If-None-Match'], '*');
      return { ok: true, status: 200 };
    };
    const assets = new ReusableUploads(rest);
    const file = new Blob(['image'], { type: 'image/png' });
    await Promise.all(['project-one', 'project-two'].map(projectId => assets.tryBindFile(file, 'image/png', { projectId, type: 'referenceImage' })));
    assert.equal(uploaded, 1);
    assert.equal(bindings.length, 2);
    // The API keeps the saved file locked while copying it into a project.
    // A second submission must share preparation and wait for that copy,
    // rather than exhaust the ordinary 423 retry window against our own bind.
    let locked = false;
    let prepares = 0;
    let collisions = 0;
    let firstHash;
    let copyReleased = false;
    let releaseCopy;
    let firstCopyStarted;
    const copyGate = new Promise(resolve => { releaseCopy = resolve; });
    const started = new Promise(resolve => { firstCopyStarted = resolve; });
    const concurrent = new ReusableUploads({
      get: rest.get,
      async post(path, data) {
        const sameFile = path.endsWith('/prepare') ? !firstHash || data.sha256 === firstHash : path.includes('/asset-id/');
        if (locked && sameFile) {
          collisions++;
          throw new ApiError(423, { status: 'error', errorCode: 163, message: 'This upload is busy. Try again shortly.' });
        }
        if (path.endsWith('/prepare')) {
          if (!firstHash) firstHash = data.sha256;
          if (sameFile) prepares++;
          return { data: sameFile ? record : { ...record, id: 'other-asset' } };
        }
        if (path.endsWith('/bind')) {
          if (!sameFile) return { data: {} };
          locked = true;
          firstCopyStarted();
          await copyGate;
          locked = false;
          return { data: {} };
        }
        throw new Error('Unexpected saved-upload request');
      }
    });
    const firstBinding = concurrent.tryBindFile(file, 'image/png', { projectId: 'slow-copy-one', type: 'referenceImage' });
    await started;
    assert.equal((await concurrent.upload(file, 'image/png')).id, record.id, 'an explicit upload can use the prepared file without waiting for a project copy');
    const secondBinding = concurrent.tryBindFile(file, 'image/png', { projectId: 'slow-copy-two', type: 'referenceImage' });
    const releaseTimer = setTimeout(() => { copyReleased = true; releaseCopy(); }, 4200);
    const results = Promise.allSettled([firstBinding, secondBinding]);
    await concurrent.tryBindFile(new Blob(['other-image'], { type: 'image/png' }), 'image/png', { projectId: 'independent-copy', type: 'referenceImage' });
    assert.equal(copyReleased, false, 'a waiting same-file binding does not occupy both upload lanes');
    const concurrentResults = await results;
    clearTimeout(releaseTimer);
    assert.deepEqual(concurrentResults.map(result => result.status), ['fulfilled', 'fulfilled'], 'same-file submissions survive a copy longer than the 423 retry window');
    assert.equal(prepares, 1, 'preparation remains coalesced until the outstanding bindings finish');
    assert.equal(collisions, 0, 'the SDK never sends a second same-file request into its own active copy');

    // Repeated submissions of one stalled file must not occupy both upload lanes
    // or head-of-line block unrelated files on a shared client.
    let stalledPutStarted;
    let releaseStalledPut;
    let stalledPutReleased = false;
    let stalledPuts = 0;
    const stalledPutReady = new Promise(resolve => { stalledPutStarted = resolve; });
    const stalledPutGate = new Promise(resolve => { releaseStalledPut = resolve; });
    const holBindings = [];
    let stalledSha;
    const prevFetch = global.fetch;
    global.fetch = async (url) => {
      if (url === 'https://uploads.example.test/stalled') {
        stalledPuts += 1;
        stalledPutStarted();
        await stalledPutGate;
      }
      return { ok: true, status: 200 };
    };
    try {
      const holAssets = new ReusableUploads({
        get: rest.get,
        async post(path, data) {
          if (path.endsWith('/prepare')) {
            if (!stalledSha) stalledSha = data.sha256;
            const isStalled = data.sha256 === stalledSha;
            return {
              data: {
                ...record,
                id: isStalled ? 'stalled-asset' : `other-${data.sha256.slice(0, 8)}`,
                state: 'uploading',
                reused: false,
                uploadUrl: isStalled ? 'https://uploads.example.test/stalled' : 'https://uploads.example.test/fast',
                uploadHeaders: { 'Content-Type': 'image/png', 'If-None-Match': '*' }
              }
            };
          }
          if (path.endsWith('/finalize')) {
            const id = path.split('/')[3];
            return { data: { ...record, id, state: 'ready' } };
          }
          if (path.endsWith('/bind')) {
            holBindings.push({ path, data });
            return { data: {} };
          }
          throw new Error(`Unexpected request: ${path}`);
        }
      });
      const stalledFile = new Blob(['stalled-frame'], { type: 'image/png' });
      const firstStalled = holAssets.tryBindFile(stalledFile, 'image/png', { projectId: 'stalled-1', type: 'referenceImage' });
      await stalledPutReady;
      const duplicateStalled = Array.from({ length: 5 }, (_, index) =>
        holAssets.tryBindFile(stalledFile, 'image/png', { projectId: `stalled-${index + 2}`, type: 'referenceImage' })
      );
      // Multiple unrelated files must all finish while the stalled file and its 5 duplicates are still in flight.
      for (let i = 0; i < 4; i += 1) {
        await holAssets.tryBindFile(new Blob([`unrelated-${i}`], { type: 'image/png' }), 'image/png', { projectId: `unrelated-${i}`, type: 'referenceImage' });
      }
      assert.equal(stalledPutReleased, false, 'unrelated uploads must not block behind a stalled file and its duplicates');
      stalledPutReleased = true;
      releaseStalledPut();
      const stalledResults = await Promise.all([firstStalled, ...duplicateStalled]);
      assert.deepEqual(stalledResults, [true, true, true, true, true, true], 'all deduplicated stalled callers resolve once the single upload finishes');
      assert.equal(stalledPuts, 1, 'duplicate callers share the single in-flight upload PUT');
      assert.equal(holBindings.length, 10, 'all 6 stalled callers and 4 unrelated callers bind cleanly');
    } finally {
      global.fetch = prevFetch;
    }

    let directCalls = 0;
    const direct = new ReusableUploads({
      async post() {
        if (++directCalls === 1) throw new ApiError(404, { status: 'error', errorCode: 0, message: 'Saved upload unavailable' });
        return { data: {} };
      }
    });
    const directResults = await Promise.allSettled([
      direct.bind('shared-file', { projectId: 'failed-copy', type: 'referenceImage' }),
      direct.bind('shared-file', { projectId: 'next-copy', type: 'referenceImage' })
    ]);
    assert.deepEqual(directResults.map(result => result.status), ['rejected', 'fulfilled'], 'a failed copy does not poison a later independent binding');
    assert.equal(directCalls, 2);

    const queuedAuth = new EventEmitter();
    let finishOldCopy;
    let announceOldCopy;
    let oldCopyCalls = 0;
    const oldCopyStarted = new Promise(resolve => { announceOldCopy = resolve; });
    const oldCopyGate = new Promise(resolve => { finishOldCopy = resolve; });
    const queuedAccount = new ReusableUploads({ auth: queuedAuth, async post() {
      oldCopyCalls++;
      announceOldCopy();
      await oldCopyGate;
      return { data: {} };
    } });
    const oldCopies = Promise.allSettled([
      queuedAccount.bind('account-file', { projectId: 'old-copy-one', type: 'referenceImage' }),
      queuedAccount.bind('account-file', { projectId: 'old-copy-two', type: 'referenceImage' })
    ]);
    await oldCopyStarted;
    queuedAuth.emit('updated', false);
    finishOldCopy();
    const switchedCopies = await oldCopies;
    assert(switchedCopies.every(result => result.status === 'rejected' && /account changed/.test(result.reason.message)), 'queued copies retain their originating account session');
    assert.equal(oldCopyCalls, 1, 'an account change prevents a queued copy from sending its request');
    assert.equal((await assets.list()).assets[0].id, record.id);
    await assets.remove(record.id);
    assert(calls.includes('/v1/assets/asset-id'));
    let checks = 0;
    const unavailable = new ReusableUploads({ get: async () => { checks++; return { data: { enabled: false } }; }, post: async () => { throw new ApiError(403, { status: 'error', errorCode: 0, message: 'Subscription required' }); } });
    assert.equal(await unavailable.tryBindFile(file, 'image/png', { projectId: 'legacy', type: 'referenceImage' }), false);
    assert.equal(await unavailable.tryBindFile(file, 'image/png', { projectId: 'legacy-two', type: 'referenceImage' }), false);
    assert.equal(checks, 1, 'capability checks are coalesced and cached before hashing');
    await assert.rejects(() => unavailable.upload(file, 'image/png'), /Subscription/);
    const wrongChecksum = new ReusableUploads({ get: rest.get, post: async (path) => path.endsWith('/prepare') ? { data: { ...record, state: 'uploading', uploadUrl: 'https://uploads.example.test/file', uploadHeaders: { 'If-None-Match': '*' } } } : Promise.reject(new ApiError(409, { status: 'error', errorCode: 0, message: 'Checksum mismatch' })) });
    await assert.rejects(() => wrongChecksum.tryBindFile(file, 'image/png', { projectId: 'never-queued', type: 'referenceImage' }), /Checksum/);
    let quotaPrepares = 0;
    const quotaAuth = new EventEmitter();
    const noQuota = new ReusableUploads({
      auth: quotaAuth,
      get: rest.get,
      delete: rest.delete,
      post: async () => {
        quotaPrepares += 1;
        throw new ApiError(409, { status: 'error', errorCode: 0, message: 'Your saved upload library is full. Remove an upload and try again.' });
      }
    });
    assert.equal(await noQuota.tryBindFile(file, 'image/png', { projectId: 'legacy-three', type: 'referenceImage' }), false);
    assert.equal(await noQuota.tryBindFile(file, 'image/png', { projectId: 'legacy-four', type: 'referenceImage' }), false);
    assert.equal(quotaPrepares, 1, 'a quota response suppresses repeated automatic prepare probes');
    quotaAuth.emit('updated', false);
    assert.equal(await noQuota.tryBindFile(file, 'image/png', { projectId: 'legacy-five', type: 'referenceImage' }), false);
    assert.equal(quotaPrepares, 2, 'an account change clears the quota suppression');
    await noQuota.remove(record.id);
    assert.equal(await noQuota.tryBindFile(file, 'image/png', { projectId: 'legacy-six', type: 'referenceImage' }), false);
    assert.equal(quotaPrepares, 3, 'an explicit removal clears the quota suppression');
    let concurrentQuotaPrepares = 0;
    const concurrentQuota = new ReusableUploads({
      get: rest.get,
      post: async () => {
        concurrentQuotaPrepares += 1;
        await new Promise(resolve => setTimeout(resolve, 10));
        throw new ApiError(409, { status: 'error', errorCode: 0, message: 'Your saved upload library is full. Remove an upload and try again.' });
      }
    });
    await Promise.all(Array.from({ length: 8 }, (_, index) =>
      concurrentQuota.tryBindFile(new Blob([`image-${index}`], { type: 'image/png' }), 'image/png', { projectId: `concurrent-${index}`, type: 'referenceImage' })
    ));
    assert.equal(concurrentQuotaPrepares, 2, 'only the two active lanes probe before queued automatic saves observe the quota block');
    const auth = new EventEmitter();
    const switched = new ReusableUploads({ ...rest, auth });
    const inFlight = switched.upload(file, 'image/png');
    auth.emit('updated', false);
    await assert.rejects(() => inFlight, /account changed/);
    const ProjectsApi = require('../dist/Projects/index.js').default;
    const client = Object.assign(new EventEmitter(), {
      rest, socket: Object.assign(new EventEmitter(), { send: async () => {} }),
      logger: { debug() {}, info() {}, warn() {}, error() {} }
    });
    const projects = new ProjectsApi({ client, eip712: {} });
    const uploadsBefore = uploaded;
    for (const method of ['uploadGuideImage', 'uploadCNImage', 'uploadReferenceImage', 'uploadReferenceMask', 'uploadReferenceImageEnd']) await projects[method]('project-inputs', file);
    await projects.uploadContextImage('project-inputs', 15, file);
    await projects.uploadReferenceVideo('project-inputs', new Blob(['video'], { type: 'video/mp4' }), 'referenceVideo2');
    await projects.uploadReferenceAudio('project-inputs', new Blob(['audio'], { type: 'audio/wav' }), 'referenceAudio3');
    assert.equal(uploaded, uploadsBefore, 'all project helpers bind cached files before falling back to direct uploads');
    assert.deepEqual(bindings.slice(-8).map(value => [value.type, value.id]), [
      ['startingImage', undefined], ['cnImage', undefined], ['referenceImage', undefined], ['referenceMask', undefined],
      ['referenceImageEnd', undefined], ['contextImage16', undefined], ['referenceVideo', 'referenceVideo2'], ['referenceAudio', 'referenceAudio3']
    ]);
    const sent = [];
    client.socket.send = async (type, data) => sent.push({ type, data });
    projects._assets = wrongChecksum;
    projects.getModelOptions = async () => ({ type: 'image', steps: { min: 1, max: 1, step: 1, default: 1 }, guidance: { min: 0, max: 1, step: 0.1, default: 0 }, sampler: { allowed: [], default: null }, scheduler: { allowed: [], default: null } });
    await assert.rejects(() => projects.create({ type: 'image', modelId: 'birefnet_image_background_removal_fp16', positivePrompt: '', numberOfMedia: 1, startingImage: file }), /Checksum/);
    assert.equal(sent.some(message => message.type === 'jobRequest'), false, 'verification failure must precede socket submission');

    // savedUploads: false (client-level and per-project) skips /v1/assets/* and uploads via direct presigned URLs.
    const { SogniClient } = require('../dist/index.js');
    const optOutCalls = [];
    const directPuts = [];
    const directSent = [];
    global.fetch = async (url, init) => {
      directPuts.push({
        url,
        method: init.method,
        redirect: init.redirect,
        credentials: init.credentials,
        hasSignal: Boolean(init.signal)
      });
      return { ok: true, status: 200 };
    };
    const directRest = {
      async get(path, params) {
        optOutCalls.push({ method: 'GET', path, params });
        if (path === '/v1/assets') return { data: { assets: [record], limits: {} } };
        if (path.startsWith('/v1/assets')) throw new Error(`Unexpected saved-uploads GET: ${path}`);
        if (path === '/v1/image/uploadUrl') return { data: { uploadUrl: `https://direct.example.test/image/${params.type}` } };
        if (path === '/v1/media/uploadUrl') return { data: { uploadUrl: `https://direct.example.test/media/${params.type}` } };
        throw new Error(`Unexpected GET: ${path}`);
      },
      async post(path) {
        optOutCalls.push({ method: 'POST', path });
        throw new Error(`Unexpected saved-uploads POST: ${path}`);
      }
    };
    const directClient = Object.assign(new EventEmitter(), {
      rest: directRest,
      socket: Object.assign(new EventEmitter(), { send: async (type, data) => directSent.push({ type, data }) }),
      logger: { debug() {}, info() {}, warn() {}, error() {} }
    });
    const directProjects = new ProjectsApi({ client: directClient, eip712: {}, savedUploads: false });
    directProjects.getModelOptions = projects.getModelOptions;
    const directProject = await directProjects.create({
      type: 'image',
      modelId: 'birefnet_image_background_removal_fp16',
      positivePrompt: '',
      numberOfMedia: 1,
      startingImage: file
    });
    directProject._dispose();
    await directProjects.uploadReferenceImage('direct-video-project', file);
    await directProjects.uploadReferenceAudio('direct-audio-project', new Blob(['audio'], { type: 'audio/wav' }));
    assert.equal(optOutCalls.some(c => c.path.startsWith('/v1/assets')), false, 'savedUploads: false must never call /v1/assets/* during uploads');
    assert.deepEqual(directPuts, [
      { url: 'https://direct.example.test/image/startingImage', method: 'PUT', redirect: 'error', credentials: 'omit', hasSignal: true },
      { url: 'https://direct.example.test/image/referenceImage', method: 'PUT', redirect: 'error', credentials: 'omit', hasSignal: true },
      { url: 'https://direct.example.test/media/referenceAudio', method: 'PUT', redirect: 'error', credentials: 'omit', hasSignal: true }
    ]);
    assert.equal('savedUploads' in directSent[0].data, false, 'savedUploads must never leak onto jobRequest wire payload');
    assert.equal('savedUploads' in directSent[0].data.keyFrames[0], false, 'savedUploads must never leak onto keyFrames wire payload');
    // Explicit projects.assets.* calls still work on a savedUploads: false client.
    assert.deepEqual((await directProjects.assets.list()).assets, [record]);

    // Concurrent per-project savedUploads: false and savedUploads: true on one shared ProjectsApi stay isolated.
    let assetCallsOnOverride = 0;
    let directCallsOnOverride = 0;
    const mixedSent = [];
    const mixedRest = {
      async get(path, params) {
        if (path.startsWith('/v1/assets')) {
          assetCallsOnOverride += 1;
          return { data: { enabled: true } };
        }
        if (path === '/v1/image/uploadUrl') {
          directCallsOnOverride += 1;
          return { data: { uploadUrl: `https://direct.example.test/override/${params.type}` } };
        }
        throw new Error(`Unexpected GET: ${path}`);
      },
      async post(path, data) {
        assetCallsOnOverride += 1;
        return rest.post(path, data);
      }
    };
    const mixedClient = Object.assign(new EventEmitter(), {
      rest: mixedRest,
      socket: Object.assign(new EventEmitter(), { send: async (type, data) => mixedSent.push({ type, data }) }),
      logger: { debug() {}, info() {}, warn() {}, error() {} }
    });
    const sharedProjects = new ProjectsApi({ client: mixedClient, eip712: {} });
    sharedProjects.getModelOptions = projects.getModelOptions;
    const [overrideOffProject, overrideOnProject] = await Promise.all([
      sharedProjects.create({
        type: 'image',
        modelId: 'birefnet_image_background_removal_fp16',
        positivePrompt: '',
        numberOfMedia: 1,
        startingImage: file,
        savedUploads: false
      }),
      sharedProjects.create({
        type: 'image',
        modelId: 'birefnet_image_background_removal_fp16',
        positivePrompt: '',
        numberOfMedia: 1,
        startingImage: file,
        savedUploads: true
      })
    ]);
    overrideOffProject._dispose();
    overrideOnProject._dispose();
    assert.equal(directCallsOnOverride, 1, 'concurrent per-project savedUploads: false must use direct upload');
    assert.ok(assetCallsOnOverride > 0, 'concurrent per-project savedUploads: true must still use /v1/assets/*');
    for (const msg of mixedSent) {
      assert.equal('savedUploads' in msg.data, false, 'per-project savedUploads must never leak onto wire payload');
    }

    // Per-project savedUploads: true overrides client savedUploads: false.
    const assetCallsBefore = assetCallsOnOverride;
    const defaultOffProjects = new ProjectsApi({ client: mixedClient, eip712: {}, savedUploads: false });
    defaultOffProjects.getModelOptions = projects.getModelOptions;
    const reenabledProject = await defaultOffProjects.create({
      type: 'image',
      modelId: 'birefnet_image_background_removal_fp16',
      positivePrompt: '',
      numberOfMedia: 1,
      startingImage: file,
      savedUploads: true
    });
    reenabledProject._dispose();
    assert.ok(assetCallsOnOverride > assetCallsBefore, 'per-project savedUploads: true must re-enable /v1/assets/* when client default is false');

    // SogniClient.createInstance wires savedUploads: false through to projects (REST-only and WebSocket).
    const restOnlyOptOut = await SogniClient.createInstance({ disableSocket: true, savedUploads: false });
    assert.equal(restOnlyOptOut.projects._savedUploads, false, 'SogniClient.createInstance (REST-only) must forward savedUploads: false');
    restOnlyOptOut.dispose();
    const wsOptOut = await SogniClient.createInstance({ appId: 'server-worker-test', savedUploads: false });
    assert.equal(wsOptOut.projects._savedUploads, false, 'SogniClient.createInstance (WebSocket) must forward savedUploads: false');
    wsOptOut.dispose();
    const restOnlyDefault = await SogniClient.createInstance({ disableSocket: true });
    assert.equal(restOnlyDefault.projects._savedUploads, true, 'SogniClient.createInstance must default savedUploads to true');
    restOnlyDefault.dispose();

    process.stdout.write('Reusable upload checks passed: single upload, cross-project binding, owner-scoped management, fallback, opt-out, and pre-submission errors.\n');
  } finally { global.fetch = originalFetch; }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
