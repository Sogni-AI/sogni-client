/** Offline browser-cookie API checks. All requests, including storage and deposits, are simulated. */
'use strict';

const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const A = '0x' + 'a'.repeat(40);
const B = '0x' + 'b'.repeat(40);
const header = 'X-Sogni-Expected-Account';
const me = '/v1/account/me';
const clients = [];
const requests = [];
const logger = { debug() {}, info() {}, warn() {}, error() {} };
const tick = () => new Promise((resolve) => setImmediate(resolve));
const success = (data = {}) => Response.json({ status: 'success', data });
const refused = (errorCode = 236, status = 409) =>
  Response.json({ status: 'error', message: 'Conflict', errorCode }, { status });
const account = (walletAddress) =>
  success({ walletAddress, username: walletAddress, currentEmail: '' });
const paths = (path) => requests.filter((request) => request.path === path);
let cookie, respond;
const runtime = require('../dist/lib/isNodejs.js');
const { SogniClient, ApiError } = require('../dist/index.js');
const { RequestSessionError } = require('../dist/lib/requestSession.js');
const changed = (error) =>
  error instanceof RequestSessionError && error.reason === 'accountChanged';
global.location = new URL('https://studio.example.test');
global.fetch = async (url, init) => {
  const path = new URL(url).pathname;
  const request = { path, init, address: new Headers(init.headers).get(header) };
  requests.push(request);
  return respond?.(request) ?? (path === me ? account(cookie) : success());
};

beforeEach(() => {
  runtime.default = false;
  cookie = A;
  respond = undefined;
  requests.length = 0;
});
afterEach(() => {
  for (const sdk of clients.splice(0)) sdk.dispose();
});

async function client(options = {}, signIn = true) {
  const sdk = await SogniClient.createInstance({
    appId: 'test',
    authType: 'cookies',
    disableSocket: true,
    savedUploads: false,
    socketEventSubscriptions: { projectQueue: false },
    logger,
    ...options
  });
  clients.push(sdk);
  if (signIn) {
    assert.equal(await sdk.checkAuth(), true);
    await tick();
    assert.equal(sdk.currentAccount.walletAddress, cookie);
    requests.length = 0;
  }
  return sdk;
}

test('writes, three issuing GETs, recovery and ordinary reads', async () => {
  const sdk = await client();
  const { rest } = sdk.apiClient;
  await rest.post('/v1/account/2fa/disable');
  await rest.post('/v1/account/sso/link');
  await rest.delete('/v1/assets/id');
  await sdk.projects.uploadUrl({ imageId: 'i' });
  await sdk.projects.mediaUploadUrl({ id: 'i' });
  await rest.get('/v1/account/media-key');
  assert.deepEqual(
    requests.map((r) => r.address),
    Array(6).fill(A)
  );
  for (const { init } of requests) {
    assert.equal(init.credentials, 'include');
  }
  requests.length = 0;
  await rest.get(me);
  await rest.post('/v1/account/session/refresh');
  await rest.get('/v4/account/balance');
  await rest.get('/v1/image/downloadUrl');
  await rest.get('/v1/media/downloadUrl');
  await rest.get('/v1/assets/capabilities');
  await sdk.replay.list();
  assert.deepEqual(
    requests.map((r) => r.address),
    Array(7).fill(null)
  );
  assert.equal(requests[0].init.headers, undefined);
});

test('helper follows the known cookie address and invalidation', async () => {
  const sdk = await client({}, false);
  const { auth, rest } = sdk.apiClient;
  assert.deepEqual(sdk.account.getExpectedAccountHeaders(), {});
  await rest.post('/v1/account/login');
  assert.equal(requests.at(-1).address, null);
  await sdk.checkAuth();
  await tick();
  assert.deepEqual(sdk.account.getExpectedAccountHeaders(), { [header]: A });
  await sdk.account.logout();
  assert.deepEqual(sdk.account.getExpectedAccountHeaders(), {});
  await sdk.account.me();
  assert.deepEqual(sdk.account.getExpectedAccountHeaders(), { [header]: A });
  auth._invalidateSession();
  await rest.post('/v1/chat/runs');
  assert.equal(requests.at(-1).address, null);
  assert.deepEqual(sdk.account.getExpectedAccountHeaders(), {});
});

test('only the configured API origin can receive the address', async () => {
  for (const [origin, allowed] of [
    ['https://api-staging.sogni.ai', true],
    ['https://sogni.ai', true],
    [location.origin, false],
    ['http://localhost:3000', false],
    ['http://api.sogni.ai', false],
    ['https://api.sogni.ai.example.test', false],
    ['https://notsogni.ai', false],
    ['https://custom.example.test', false]
  ]) {
    const {
      apiClient: { rest }
    } = await client({ restEndpoint: origin });
    await rest.post('/v1/chat/runs');
    assert.equal(requests.at(-1).address, allowed ? A : null, origin);
    await rest.post('https://socket.sogni.ai/api/v1/artist/projects/submit-prepared');
    assert.equal(requests.at(-1).address, null);
  }
});

test('Socket HTTP and presigned PUTs omit the header', async () => {
  const sdk = await client();
  await sdk.apiClient.socket.post('/api/v1/estimate');
  await sdk.projects._putPresignedUpload('https://uploads.sogni.ai/path', new Blob(['x']), {});
  assert.deepEqual(
    requests.map((r) => r.address),
    [null, null]
  );
  assert.equal(requests[1].init.credentials, 'omit');
});

test('a site that wraps fetch and spreads the headers keeps all of them', async () => {
  const sdk = await client();
  const direct = global.fetch;
  const sent = [];
  global.fetch = (url, init) => {
    const headers = { ...init.headers, 'X-Trace': '1' };
    sent.push(new Headers(headers));
    return direct(url, { ...init, headers });
  };
  try {
    await sdk.apiClient.rest.post('/v1/account/sso/link', { a: 1 });
    await sdk.apiClient.rest.get('/v1/image/uploadUrl');
  } finally {
    global.fetch = direct;
  }
  assert.equal(sent[0].get('content-type'), 'application/json');
  for (const headers of sent) assert.deepEqual([headers.get('x-trace'), headers.get(header)], ['1', A]);
});

test('a page alone in its browser connects again for the account it now shows', async () => {
  for (const [who, connects] of [[B, 1], [A, 0]]) {
    cookie = A;
    const sdk = await client();
    let calls = 0;
    // The open connection belongs to A. The SDK reports it as closed for anybody else.
    Object.defineProperty(sdk.apiClient.socket, 'isConnected', {
      get: () => sdk.currentAccount.walletAddress === A
    });
    sdk.apiClient.socket.connect = async () => void (calls += 1);
    sdk.apiClient._disableSocket = false;
    cookie = who;
    respond = (r) => (r.path === me ? undefined : refused(236));
    const writes = ['/v1/account/sso/link', '/v1/chat/runs'].map((path) => sdk.apiClient.rest.post(path));
    for (const { reason } of await Promise.allSettled(writes)) assert.ok(changed(reason), reason);
    await tick();
    assert.deepEqual([sdk.currentAccount.walletAddress, calls], [who, connects]);
    respond = undefined;
  }
});

test('code 236 alone triggers recovery, even for an app with no listeners', async () => {
  const sdk = await client();
  const { rest } = sdk.apiClient;
  respond = (r) => (r.path === me ? undefined : refused(235));
  await assert.rejects(
    rest.post('/v1/chat/runs'),
    (e) => e instanceof ApiError && e.status === 409
  );
  assert.equal(paths(me).length, 0);
  cookie = B;
  respond = (r) => (r.path === me ? undefined : refused(236, 400));
  await assert.rejects(rest.post('/v1/account/sso/link'), changed);
  assert.equal(sdk.currentAccount.walletAddress, B);
  assert.equal(paths(me).length, 1);
  assert.equal(paths('/v1/account/sso/link').length, 1);
});

test('hosted writes, workflows, templates, Worlds, replay and render click share one /me', async () => {
  const sdk = await client();
  const read = Promise.withResolvers();
  const updates = [];
  sdk.currentAccount.on('updated', () => updates.push(sdk.currentAccount.walletAddress));
  await sdk.mediaEncryption.setAccountKey(new Uint8Array(32).fill(1));
  assert.equal(await sdk.mediaEncryption.isUnlocked(), true);
  respond = (r) => {
    if (r.path === me) return read.promise;
    const response = refused();
    response.clone = () => assert.fail('error response must be consumed only once');
    return response;
  };
  const calls = [
    sdk.account.createSubscriptionCheckout('unlimited', 'monthly'),
    sdk.projects.uploadUrl({ imageId: 'i' }),
    sdk.projects.mediaUploadUrl({ id: 'i' }),
    sdk.apiClient.rest.get('/v1/account/media-key'),
    sdk.apiClient.rest.beginRenderClick('test'),
    sdk.chat.hosted.create({ model: 'test', messages: [] }),
    sdk.chat.runs.create({ messages: [] }),
    sdk.chat.runs.confirmCost('run', { toolCallId: 'call', decision: 'cancel' }),
    sdk.chat.runs.cancel('run'),
    sdk.workflows.start({ workflowId: 'test' }),
    sdk.workflows.resume('workflow'),
    sdk.workflows.cancel('workflow'),
    sdk.workflows.templates.update('template', {}),
    sdk.workflows.templates.delete('template'),
    sdk.replay.write({}),
    sdk.worlds.builds.cancel('run'),
    sdk.apiClient.rest.post('/v1/account/2fa/disable'),
    sdk.account.createSubscriptionPortalSession()
  ];
  const results = Promise.allSettled(calls);
  await tick();
  assert.equal(paths(me).length, 1, 'a refused click must not block its own recovery');
  read.resolve(account(B));
  for (const result of await results) assert.ok(changed(result.reason), result.reason);
  assert.ok(updates.includes(B));
  assert.equal(await sdk.mediaEncryption.isUnlocked(), false);
  assert.equal(paths(me).length, 1);
  assert.equal(paths(me)[0].address, null);
  assert.equal(requests.length, calls.length + 1, 'no automatic replay');
  assert.ok(requests.every((r) => r.path === me || r.address === A));
});

for (const stage of ['fallback', 'automatic']) {
  for (const rejected of [true, false]) {
    test(
      'saved upload ' + stage + (rejected ? ' refused with 236' : ' accepted during a switch'),
      async () => {
        const sdk = await client();
        const prepare = '/v1/assets/prepare';
        const answer = Promise.withResolvers();
        const started = Promise.withResolvers();
        respond = ({ path }) => {
          if (path === '/v1/assets/capabilities') return success({ enabled: true });
          if (path === '/file') throw new TypeError('simulated storage failure');
          if (path !== prepare) return;
          if (stage === 'fallback' && paths(prepare).length === 1)
            return success({
              uploadUrl: 'https://test.r2.cloudflarestorage.com/file',
              uploadHeaders: {}
            });
          started.resolve();
          return answer.promise;
        };
        const { assets } = sdk.projects;
        const file = new Blob(['test'], { type: 'image/png' });
        const pending =
          stage === 'fallback'
            ? assets.upload(file, file.type)
            : assets.tryBindFile(file, file.type, { projectId: 'id', type: 'startingImage' });
        await started.promise;
        cookie = B;
        if (!rejected) await sdk.account.me();
        answer.resolve(rejected ? refused() : success({ state: 'ready', id: 'saved' }));
        await assert.rejects(
          pending,
          rejected
            ? changed
            : (e) => e.constructor === Error && /Select the upload again/.test(e.message)
        );
        assert.equal(sdk.currentAccount.walletAddress, B);
        assert.equal(paths(me).length, 1);
        assert.equal(paths('/file')[0]?.address ?? null, null);
      }
    );
  }
}

test('logout refusal follows the cookie without clearing shared auth', async () => {
  const sdk = await client({ multiInstance: true });
  const notifications = [];
  const coordinator = sdk.apiClient.socket.coordinator;
  coordinator.notify = coordinator.sendMessage = async (message) => notifications.push(message);
  cookie = B;
  respond = ({ path }) => (path === me ? undefined : refused());
  await assert.rejects(sdk.account.logout(), changed);
  assert.equal(sdk.currentAccount.walletAddress, B);
  assert.equal(sdk.apiClient.auth.isAuthenticated, true);
  assert.deepEqual(sdk.account.getExpectedAccountHeaders(), { [header]: B });
  assert.deepEqual(
    requests.map((r) => r.address),
    [A, null]
  );
  assert.ok(!notifications.some((m) => m.type === 'disconnect' || m.payload === false));
});

for (const stage of ['headers', 'body']) {
  test('one 5s deadline covers stalled ' + stage + ' and ignores late reads', async (t) => {
    const sdk = await client();
    const late = Promise.withResolvers();
    t.mock.timers.enable({ apis: ['setTimeout'] });
    respond = ({ path }) => {
      if (path !== me) return refused();
      if (stage === 'headers') return late.promise;
      return { ok: true, status: 200, text: () => late.promise };
    };
    const results = Promise.allSettled([sdk.account.setDeviceId('x'), sdk.replay.write({})]);
    await tick();
    assert.equal(paths(me).length, 1);
    const signal = paths(me)[0].init.signal;
    t.mock.timers.tick(5000);
    await tick();
    assert.equal(signal.aborted, true);
    for (const result of await results) assert.ok(changed(result.reason));
    late.resolve(stage === 'headers' ? refused(1, 401) : await account(B).text());
    await tick();
    assert.equal(sdk.currentAccount.walletAddress, A);
    respond = ({ path }) => (path === me ? account(B) : refused());
    await assert.rejects(sdk.account.setDeviceId('y'), changed);
    assert.equal(sdk.currentAccount.walletAddress, B);
    assert.equal(paths(me).length, 2);
  });
}

test('failed /me cannot recurse, replay or replace accountChanged', async () => {
  const sdk = await client();
  for (const answer of [
    account(A),
    refused(),
    refused(1, 503),
    new Response('bad'),
    refused(1, 401)
  ]) {
    requests.length = 0;
    respond = ({ path }) => (path === me ? answer : refused());
    await assert.rejects(sdk.account.setDeviceId('x'), changed);
    assert.equal(paths(me).length, 1);
    assert.equal(requests.length, 2);
  }
  assert.equal(sdk.apiClient.auth.isAuthenticated, false);
  assert.deepEqual(sdk.account.getExpectedAccountHeaders(), {});
});

test('401 clears auth at headers and consumes the error body once', async () => {
  const sdk = await client();
  const body = Promise.withResolvers();
  let reads = 0;
  respond = () => ({
    status: 401,
    ok: false,
    headers: new Headers(),
    text() {
      reads++;
      return body.promise;
    }
  });
  const done = Promise.allSettled([sdk.account.setDeviceId('x')]);
  await tick();
  assert.equal(sdk.apiClient.auth.isAuthenticated, false);
  body.resolve('Unauthorized');
  const [{ reason }] = await done;
  assert.ok(reason instanceof ApiError && reason.status === 401);
  assert.equal(reads, 1);
});

for (const stage of ['headers', 'body']) {
  test('accepted workflow keeps its ID across a switch during ' + stage, async () => {
    const sdk = await client();
    const gate = Promise.withResolvers();
    const accepted = Response.json({ data: { workflow: { id: 'accepted' } } }, { status: 202 });
    respond = ({ path }) => {
      if (path === me) return account(B);
      if (stage === 'headers') return gate.promise;
      return { ok: true, status: 202, json: () => gate.promise };
    };
    const result = sdk.workflows.start({ workflowId: 'test' });
    await tick();
    await sdk.account.me();
    gate.resolve(stage === 'headers' ? accepted : await accepted.json());
    assert.equal((await result).id, 'accepted');
    assert.equal(requests.length, 2);
  });
}

test('deposit never rebuilds a wallet for B after allowance error 149', async (t) => {
  const sdk = await client();
  const wallets = [];
  sdk.account.getWallet = (address) => {
    wallets.push(address);
    return { address };
  };
  sdk.account.approveTokenUsage = async () => {};
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const deposit = '/v3/account/token/deposit';
  respond = ({ path }) =>
    path === deposit && paths(deposit).length === 1 ? refused(149, 400) : undefined;
  const result = Promise.allSettled([sdk.account.deposit('mock', 1)]);
  await tick();
  cookie = B;
  await sdk.account.me();
  t.mock.timers.tick(10000);
  const [{ reason }] = await result;
  assert.deepEqual(wallets, [A]);
  assert.equal(paths(deposit).length, 1);
  assert.ok(changed(reason));
});

for (const stage of ['validation', 'encryption']) {
  test('guide image cannot enter B’s saved uploads after ' + stage, async () => {
    const sdk = await client({ savedUploads: true });
    const file = new Blob([Uint8Array.of(137, 80, 78, 71)], { type: 'image/png' });
    const gate = Promise.withResolvers();
    if (stage === 'validation') file.slice = () => ({ arrayBuffer: () => gate.promise });
    else
      sdk.projects._projectEncryptionFor = () => ({
        encryptInputs: true,
        encryption: { encrypt: () => gate.promise }
      });
    sdk.projects.getModelOptions = async () => ({
      type: 'image',
      sampler: { allowed: [], default: null },
      scheduler: { allowed: [], default: null }
    });
    respond = ({ path }) => {
      if (path === '/v1/assets/capabilities') return success({ enabled: true });
      if (path === '/v1/assets/prepare') return success({ id: 'saved', state: 'ready' });
    };
    const result = Promise.allSettled([
      sdk.projects.create({
        type: 'image',
        modelId: 'flux1-schnell-fp8',
        steps: 4,
        positivePrompt: 'test',
        startingImage: file
      })
    ]);
    await tick();
    cookie = B;
    await sdk.account.me();
    gate.resolve(stage === 'validation' ? await file.arrayBuffer() : file);
    const [{ reason }] = await result;
    assert.deepEqual(
      requests.map((r) => r.path),
      [me]
    );
    assert.ok(changed(reason));
  });
}

function token(payload) {
  return (
    'e30.' +
    Buffer.from(JSON.stringify({ exp: 4102444800, ...payload })).toString('base64url') +
    '.test'
  );
}

for (const node of [true, false]) {
  for (const authType of node ? ['token', 'apiKey', 'cookies'] : ['token', 'apiKey']) {
    test((node ? 'Node ' : 'browser ') + authType + ' keeps the original API error', async () => {
      runtime.default = node;
      const sdk = await client({ authType }, false);
      const { auth, rest } = sdk.apiClient;
      if (authType === 'token')
        await auth.authenticate({
          token: token({ addr: A }),
          refreshToken: token({ type: 'refresh' })
        });
      if (authType === 'apiKey') await auth.authenticate('local-key');
      if (authType === 'cookies') await sdk.checkAuth();
      await tick();
      requests.length = 0;
      respond = () => refused();
      await assert.rejects(
        rest.post('/v1/test'),
        (e) => e instanceof ApiError && e.payload.errorCode === 236
      );
      assert.deepEqual(
        requests.map((r) => r.address),
        [null]
      );
      if (sdk.account.getExpectedAccountHeaders)
        assert.deepEqual(sdk.account.getExpectedAccountHeaders(), {});
    });
  }
}
