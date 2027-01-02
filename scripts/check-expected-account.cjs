/** Browser cookie ownership. HTTP and WebSocket are in memory, tabs use real BroadcastChannel. */
'use strict';

const assert = require('node:assert/strict');
const { setTimeout: sleep } = require('node:timers/promises');
const A = '0x' + 'a'.repeat(40);
const B = '0x' + 'b'.repeat(40);
const header = 'X-Sogni-Expected-Account';
const me = '/v1/account/me';
const sockets = [];
const clients = [];
const requests = [];
const warnings = [];
const logger = { debug() {}, info() {}, warn: (message) => warnings.push(message), error() {} };
const tick = () => new Promise((resolve) => setImmediate(resolve));
const success = (data = {}) => Response.json({ status: 'success', data });
const refused = (errorCode = 236, status = 409) =>
  Response.json({ status: 'error', message: 'Conflict', errorCode }, { status });
const account = (walletAddress) =>
  success({ walletAddress, username: walletAddress, currentEmail: '' });
const paths = (path) => requests.filter((request) => request.path === path);
const writes = () => sockets.flatMap((socket) => socket.sent);
let cookie, respond;

class Socket {
  static OPEN = 1;
  constructor(url, options) {
    this.url = url;
    this.options = options;
    this.readyState = Socket.OPEN;
    this.sent = [];
    sockets.push(this);
    queueMicrotask(() => this.onopen?.());
  }
  close(code = 1000) {
    this.readyState = 3;
    this.onclose?.({ target: this, code, reason: 'Closed' });
  }
  send(frame) {
    assert.equal(this.readyState, Socket.OPEN);
    const { type, data } = JSON.parse(frame);
    this.sent.push({ type, data: JSON.parse(atob(data)) });
  }
  receive(type, payload) {
    const wire = JSON.stringify({ type, data: btoa(JSON.stringify(payload)) });
    this.onmessage?.({ target: this, data: { text: async () => wire, toString: () => wire } });
  }
  async handshake(address) {
    this.receive('authenticated', {
      address,
      clientType: 'artist',
      activeProjects: [],
      unclaimedCompletedProjects: [],
      subscriptionEntitlement: { active: false }
    });
    await tick();
  }
}

const socketPath = require.resolve('isomorphic-ws');
require(socketPath);
require.cache[socketPath].exports = Socket;
const runtime = require('../dist/lib/isNodejs.js');
const { SogniClient, ApiError } = require('../dist/index.js');
const { RequestSessionError } = require('../dist/lib/requestSession.js');
const { submissionSignals } = require('../dist/ApiClient/WebSocketClient/requestDelivery.js');
const changed = (error) =>
  error instanceof RequestSessionError && error.reason === 'accountChanged';
// Socket chat has its own published error for this. Apps handle it by name, so it stays.
const chatEnded = (error) => error.errorType === 'session_ended' && !error.retryable;
global.location = new URL('https://studio.example.test');
global.fetch = async (url, init) => {
  const path = new URL(url).pathname;
  const request = { path, init, address: new Headers(init.headers).get(header) };
  requests.push(request);
  return respond?.(request) ?? (path === me ? account(cookie) : success());
};

async function until(condition, description) {
  const deadline = Date.now() + 1800;
  while (!condition()) {
    assert.ok(Date.now() < deadline, description);
    await sleep(5);
  }
}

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

const cases = [];
function check(name, test) {
  cases.push({ name, test });
}

check('writes, three issuing GETs, recovery and ordinary reads', async () => {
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

check('helper follows the known cookie address and invalidation', async () => {
  const sdk = await client({}, false);
  const { auth, rest } = sdk.apiClient;
  assert.deepEqual(sdk.account.getExpectedAccountHeaders(), {});
  await rest.post('/v1/account/login');
  assert.equal(requests.at(-1).address, null);
  await sdk.checkAuth();
  await tick();
  assert.deepEqual(sdk.account.getExpectedAccountHeaders(), { [header]: A });
  auth._invalidateSession();
  await rest.post('/v1/chat/runs');
  assert.equal(requests.at(-1).address, null);
  assert.deepEqual(sdk.account.getExpectedAccountHeaders(), {});
});

check('only the configured API origin can receive the address', async () => {
  for (const [origin, allowed] of [
    ['https://api-staging.sogni.ai', true],
    ['https://sogni.ai', true],
    [location.origin, true],
    ['http://localhost:3000', true],
    ['http://127.0.0.1:8080', true],
    ['http://[::1]:8080', true],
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

check('Socket HTTP and presigned PUT never carry the API header', async () => {
  const sdk = await client({ disableSocket: false });
  const { socket } = sdk.apiClient;
  await sockets[0].handshake(A);
  await socket.post('/api/v1/estimate');
  const data = { jobID: 'TEST' };
  submissionSignals.set(data, new AbortController().signal);
  const submit = socket.send('jobRequest', data);
  await tick();
  const prepare = writes().find((w) => w.type === 'prepareProjectSubmission');
  sockets[0].receive('projectSubmissionReady', {
    ...prepare.data,
    clientId: 'c',
    connection: 'id'
  });
  await submit;
  await sdk.projects._putPresignedUpload('https://uploads.sogni.ai/path', new Blob(['x']), {});
  assert.deepEqual(
    requests.map((r) => r.address),
    [null, null, null]
  );
  assert.equal(requests[1].path, '/api/v1/artist/projects/submit-prepared');
  assert.equal(requests[2].init.credentials, 'omit');
});

check('code 236 alone triggers recovery, even for an app with no listeners', async () => {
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

check(
  'hosted writes, workflows, templates, Worlds, replay and render click share one /me',
  async () => {
    const sdk = await client();
    const read = Promise.withResolvers();
    const updates = [];
    sdk.currentAccount.on('updated', () => updates.push(sdk.currentAccount.walletAddress));
    await sdk.mediaEncryption.setAccountKey(new Uint8Array(32).fill(1));
    assert.equal(await sdk.mediaEncryption.isUnlocked(), true);
    respond = (r) => (r.path === me ? read.promise : refused());
    const calls = [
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
    await until(() => paths(me).length, 'a refused click must not block its own recovery');
    await tick();
    read.resolve(account(B));
    for (const result of await results) assert.ok(changed(result.reason), result.reason);
    assert.ok(updates.includes(B));
    assert.equal(await sdk.mediaEncryption.isUnlocked(), false);
    assert.equal(paths(me).length, 1);
    assert.equal(paths(me)[0].address, null);
    assert.equal(requests.length, calls.length + 1, 'no automatic replay');
    assert.ok(requests.every((r) => r.path === me || r.address === A));
  }
);

check('logout 236 clears only this page, other conflicts still reject', async () => {
  const sdk = await client({ multiInstance: true });
  const coordinator = sdk.apiClient.socket.coordinator;
  const sent = [];
  coordinator.notify = coordinator.sendMessage = async (message) => sent.push(message);
  respond = () => refused(235);
  await assert.rejects(sdk.account.logout(), ApiError);
  assert.equal(sdk.apiClient.auth.isAuthenticated, true);
  respond = () => refused();
  await sdk.account.logout();
  await tick();
  assert.equal(sdk.currentAccount.walletAddress, undefined);
  assert.equal(sdk.apiClient.auth.isAuthenticated, false);
  assert.deepEqual(sdk.account.getExpectedAccountHeaders(), {});
  assert.deepEqual(sent, []);
  assert.match(warnings.join(' '), /another account is signed in to this browser/i);
  assert.deepEqual(
    requests.map((r) => r.address),
    [A, A]
  );
});

const chat = { model: 'test', stream: true, messages: [{ role: 'user', content: 'test' }] };
const image = {
  type: 'image',
  modelId: 'flux1-schnell-fp8',
  positivePrompt: 'test',
  numberOfMedia: 1
};

for (const reconnect of [false, true]) {
  check(
    'mismatch on ' + (reconnect ? 'reconnect' : 'connect') + ' ends waiting work without replay',
    async () => {
      const sdk = await client({ disableSocket: false });
      const { socket, rest } = sdk.apiClient;
      const ready = [];
      socket.on('authenticated', (data) => ready.push(data.address));
      if (reconnect) {
        await sockets[0].handshake(A);
        sockets[0].close(1001);
        await until(() => sockets.length === 2, 'reconnect');
        ready.length = 0;
      }
      const read = Promise.withResolvers();
      const upload = Promise.withResolvers();
      respond = (r) =>
        r.path === me ? read.promise : r.path === '/v1/assets/prepare' ? upload.promise : refused();
      sdk.projects.getModelOptions = async () => ({
        type: 'image',
        steps: { default: 1 },
        guidance: { default: 1 },
        sampler: { allowed: [], default: null },
        scheduler: { allowed: [], default: null }
      });
      const pending = Promise.allSettled([
        sdk.chat.completions.create(chat),
        sdk.projects.create(image),
        sdk.projects.assets.upload(new Blob(['x']), 'image/png'),
        sdk.chat.runs.create({ messages: chat.messages }),
        rest.post('/v1/account/2fa/disable')
      ]);
      await until(() => paths('/v1/assets/prepare').length, 'upload reached preparation');
      const wrong = sockets.at(-1);
      await wrong.handshake(B);
      await tick();
      assert.deepEqual(ready, []);
      assert.equal(socket._admissionConnection, undefined);
      assert.equal(paths(me).length, 1);
      assert.deepEqual(writes(), []);
      read.resolve(account(B));
      await until(() => sdk.currentAccount.walletAddress === B, 'account follows cookie');
      upload.resolve(success({ uploadUrl: 'https://storage.invalid/file', uploadHeaders: {} }));
      const [chatResult, ...others] = await pending;
      assert.ok(chatEnded(chatResult.reason), chatResult.reason);
      for (const result of others) assert.ok(changed(result.reason), result.reason);
      assert.equal(paths(me).length, 1);
      assert.equal(paths('/file').length, 0);
      assert.equal(wrong.readyState, 3);
      assert.notEqual(sockets.at(-1), wrong);
      await sockets.at(-1).handshake(B);
      assert.deepEqual(writes(), []);
      assert.deepEqual(ready, [B]);
    }
  );
}

check('a Socket mismatch alone ends a prepared render before it can submit', async () => {
  const sdk = await client({ disableSocket: false });
  const { socket } = sdk.apiClient;
  await sockets[0].handshake(A);
  const data = { jobID: 'WAITING' };
  submissionSignals.set(data, new AbortController().signal);
  const pending = Promise.allSettled([socket.send('jobRequest', data)]);
  await tick();
  assert.deepEqual(
    writes().map((w) => w.type),
    ['prepareProjectSubmission']
  );
  cookie = B;
  await socket.connect();
  await sockets[1].handshake(B);
  assert.equal(paths(me).length, 1);
  assert.ok(changed((await pending)[0].reason));
  assert.equal(sdk.currentAccount.walletAddress, B);
  assert.equal(paths('/api/v1/artist/projects/submit-prepared').length, 0);
});

check('same cookie reconnects at most twice and stops on a third mismatch', async () => {
  const sdk = await client({ disableSocket: false });
  const { socket } = sdk.apiClient;
  const pending = Promise.allSettled([socket.send('jobRequest', { jobID: 'A' })]);
  for (let i = 0; i < 3; i++) {
    await sockets[i].handshake(B);
    assert.deepEqual(writes(), []);
    assert.equal(sockets[i].readyState, 3);
  }
  assert.match((await pending)[0].reason.message, /connection failed/i);
  assert.equal(paths(me).length, 1);
  assert.equal(sockets.length, 3);
  assert.equal(sdk.apiClient._reconnectTimer, null);
  assert.equal(sdk.currentAccount.walletAddress, A);
});

check('corrected connection and same-account sign-in preserve a single pending send', async () => {
  const sdk = await client({ disableSocket: false });
  const { auth, socket } = sdk.apiClient;
  const version = auth.sessionVersion;
  const pending = socket.send('jobRequest', { jobID: 'A' });
  await sockets[0].handshake(B);
  assert.equal(paths(me).length, 1);
  await sockets[1].handshake(B);
  assert.equal(sockets.length, 3);
  await sdk.account.acceptLogin({}, A.toUpperCase());
  await tick();
  await sockets[2].handshake(A.toUpperCase());
  await pending;
  assert.equal(auth.sessionVersion, version);
  assert.deepEqual(writes(), [{ type: 'jobRequest', data: { jobID: 'A' } }]);
  assert.equal(paths(me).length, 2, 'one recovery plus ordinary sign-in');
});

check('unknown address on either side keeps the existing handshake', async () => {
  const sdk = await client({ disableSocket: false });
  const { auth, socket } = sdk.apiClient;
  await sockets[0].handshake(undefined);
  await socket.send('jobRequest', { jobID: '1' });
  auth._invalidateSession();
  await socket.connect();
  await sockets[1].handshake(B);
  await socket.send('jobRequest', { jobID: '2' });
  assert.equal(paths(me).length, 0);
  assert.equal(writes().length, 2);
});

check(
  'already sent chat and running render leave the page without cancellation or resubmission',
  async () => {
    const sdk = await client({ disableSocket: false });
    await sockets[0].handshake(A);
    const stream = await sdk.chat.completions.create(chat);
    const waiting = Promise.allSettled([stream[Symbol.asyncIterator]().next()]);
    sdk.projects.getModelOptions = async () => ({
      type: 'image',
      steps: { default: 1 },
      guidance: { default: 1 },
      sampler: { allowed: [], default: null },
      scheduler: { allowed: [], default: null }
    });
    const project = await sdk.projects.create(image);
    cookie = B;
    respond = (r) => (r.path === me ? undefined : refused());
    await assert.rejects(sdk.apiClient.rest.post('/v1/account/sso/link'), changed);
    assert.ok(chatEnded((await waiting)[0].reason));
    await sockets.at(-1).handshake(B);
    assert.ok(!sdk.projects.projects.includes(project));
    assert.deepEqual(
      writes().map((w) => w.type),
      ['llmJobRequest', 'jobRequest']
    );
  }
);

async function tab() {
  const sdk = await client({ multiInstance: true, disableSocket: false });
  const socket = sdk.apiClient.socket;
  await socket.coordinator.isReady();
  await until(() => socket._sessionId, 'tab joined the shared session');
  return sdk;
}

check('a late tab checks the primary address before accepting replay or sending', async () => {
  cookie = B;
  const primary = await tab();
  await sockets[0].handshake(B);
  sockets[0].receive('balanceUpdate', { private: true });
  await tick();
  cookie = A;
  const read = Promise.withResolvers();
  let reads = 0;
  respond = (r) => (r.path === me && ++reads > 2 ? read.promise : undefined);
  const secondary = await tab();
  const peer = secondary.apiClient.socket;
  const sending = Promise.allSettled([peer.send('jobRequest', { jobID: 'A' })]);
  await until(() => reads === 3, 'late tab verifies the cookie');
  assert.equal(secondary.currentAccount.balance.private, undefined);
  assert.equal(peer.isConnected, false);
  assert.deepEqual(writes(), []);
  cookie = B;
  respond = undefined;
  read.resolve(account(B));
  assert.ok(changed((await sending)[0].reason));
  await until(() => secondary.currentAccount.walletAddress === B, 'changed tab');
  assert.deepEqual(writes(), []);
  await until(() => peer.isConnected, 'the corrected tab rejoins the same primary');
  assert.equal(primary.currentAccount.walletAddress, B);
  assert.equal(sockets.length, 1, 'the primary already belonged to B');
  assert.equal(paths(me).length, 1, 'the current primary keeps its session');
  await peer.send('jobRequest', { jobID: 'MANUAL' });
  assert.deepEqual(
    writes().map((w) => w.data.jobID),
    ['MANUAL']
  );
});

check(
  'live shared handshake fences already forwarded work and preserves the typed ACK',
  async () => {
    cookie = B;
    await tab();
    cookie = A;
    const secondary = await tab();
    const peer = secondary.apiClient.socket;
    const sending = Promise.allSettled([peer.send('jobRequest', { jobID: 'A' })]);
    await sleep(15);
    cookie = B;
    await sockets[0].handshake(B);
    await until(() => secondary.currentAccount.walletAddress === B, 'live shared address');
    assert.ok(changed((await sending)[0].reason));
    assert.deepEqual(writes(), []);
  }
);

check(
  'a secondary with the right cookie asks the primary to replace a wrong Socket twice',
  async () => {
    const sdk = await client({ multiInstance: true });
    const peer = sdk.apiClient.socket;
    const renewals = [];
    peer.coordinator.primaryId = 'writer';
    peer.coordinator.sendMessage = async (message) => renewals.push(message);
    peer._wantConnected = true;
    peer._sessionId = 'session';
    let ended = 0;
    peer.on('disconnected', () => ended++);
    for (const connectionId of ['one', 'one', 'two', 'three']) {
      await peer.handleNotification(
        {
          type: 'socket-event',
          sessionId: 'session',
          address: B,
          connectionId,
          payload: { type: 'authenticated', data: { address: B } }
        },
        'writer'
      );
      assert.equal(peer.isConnected, false);
    }
    assert.equal(paths(me).length, 1);
    assert.deepEqual(
      renewals.map((m) => [m.type, m.connectionId]),
      [
        ['renew-connection', 'one'],
        ['renew-connection', 'two']
      ]
    );
    assert.equal(ended, 1);
  }
);

check('older primary omits the address and older secondary omits its expectation', async () => {
  const primary = await tab();
  await sockets[0].handshake(A);
  const writer = primary.apiClient.socket;
  const original = writer.coordinator.notify.bind(writer.coordinator);
  writer.coordinator.notify = (message) => {
    delete message.address;
    original(message);
  };
  cookie = B;
  const secondary = await tab();
  const peer = secondary.apiClient.socket;
  await tick();
  assert.equal(paths(me).length, 0, 'no mismatch check without a peer address');
  // Read only the fields understood by a pre-upgrade primary.
  const send = peer.coordinator.sendMessage.bind(peer.coordinator);
  peer.coordinator.sendMessage = (message) => {
    delete message.expectedAccount;
    return send(message);
  };
  await peer.send('jobRequest', { jobID: 'legacy' });
  assert.deepEqual(
    writes().map((w) => w.data.jobID),
    ['legacy']
  );
  assert.equal(sockets.length, 1);
});

function token(payload) {
  return (
    'e30.' +
    Buffer.from(JSON.stringify({ exp: 4102444800, ...payload })).toString('base64url') +
    '.test'
  );
}

for (const node of [true, false]) {
  for (const authType of node ? ['token', 'apiKey', 'cookies'] : ['token', 'apiKey']) {
    check(
      (node ? 'Node ' : 'browser ') + authType + ' retains exact request init and handshake',
      async () => {
        runtime.default = node;
        const sdk = await client({ authType, disableSocket: false }, false);
        const { auth, rest, socket } = sdk.apiClient;
        const access = token({ addr: A });
        if (authType === 'token')
          await auth.authenticate({ token: access, refreshToken: token({ type: 'refresh' }) });
        if (authType === 'apiKey') await auth.authenticate('local-key');
        if (authType === 'cookies') {
          auth._setSessionIdentity(A);
          await auth.authenticate();
        }
        await tick();
        requests.length = 0;
        const credentials =
          authType === 'token'
            ? { Authorization: access }
            : authType === 'apiKey'
              ? { 'api-key': 'local-key' }
              : {};
        const options = authType === 'cookies' ? { credentials: 'include' } : {};
        const redirect = node ? { redirect: 'manual' } : {};
        // Exact 5.120.0 fetch arguments. Preserve the signal instance allocated by RestClient.
        const write = rest.post('/v1/chat/completions', { input: 7 });
        assert.equal(requests.length, 0);
        await Promise.resolve();
        assert.equal(requests.length, 1, 'no extra await before dispatch');
        await write;
        await rest.get('/v1/account/media-key');
        const [post, get] = requests.map((r) => r.init);
        assert.ok(post.signal instanceof AbortSignal && get.signal instanceof AbortSignal);
        assert.deepEqual(post, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...credentials },
          body: '{"input":7}',
          ...options,
          ...redirect,
          signal: post.signal
        });
        assert.deepEqual(get, {
          ...(authType === 'cookies' ? {} : { headers: credentials }),
          ...options,
          ...redirect,
          signal: get.signal
        });
        respond = () => refused();
        await assert.rejects(
          rest.post('/v1/test'),
          (e) => e instanceof ApiError && e.payload.errorCode === 236
        );
        await sockets[0].handshake(B);
        await socket.send('jobRequest', { jobID: 'unchanged' });
        assert.deepEqual(writes(), [{ type: 'jobRequest', data: { jobID: 'unchanged' } }]);
        assert.equal(paths(me).length, 0);
        if (sdk.account.getExpectedAccountHeaders)
          assert.deepEqual(sdk.account.getExpectedAccountHeaders(), {});
      }
    );
  }
}

async function main() {
  let failures = 0;
  for (const { name, test } of cases) {
    runtime.default = false;
    cookie = A;
    respond = undefined;
    sockets.length = requests.length = warnings.length = 0;
    let timer;
    try {
      await Promise.race([
        test(),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('test timed out')), 4500);
        })
      ]);
      console.log('PASS', name);
    } catch (error) {
      failures++;
      console.error('FAIL', name, error);
    } finally {
      clearTimeout(timer);
      for (const sdk of clients.splice(0)) sdk.dispose();
      await tick();
    }
  }
  assert.equal(failures, 0);
  console.log('Expected account checks passed:', cases.length);
}

process.exitCode = 1;
main().then(
  () => {
    process.exitCode = 0;
  },
  (error) => console.error(error)
);
