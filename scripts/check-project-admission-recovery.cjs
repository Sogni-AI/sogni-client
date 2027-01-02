'use strict';

// Cross the actual write, channel ACK, election and authentication boundaries.
// Only project lookups and the initial loss of a frame are simulated.
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { test } = require('node:test');
const { WebSocketServer } = require('ws');
require('../dist/index.js');
const ApiClient = require('../dist/ApiClient/index.js').default;
const BrowserSocket =
  require('../dist/ApiClient/WebSocketClient/BrowserWebSocketClient/index.js').default;
const ProjectsApi = require('../dist/Projects/index.js').default;
const { submissionConnections } = require('../dist/ApiClient/WebSocketClient/requestDelivery.js');

const logger = { info() {}, warn() {}, debug() {}, error() {} };
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const params = {
  type: 'image',
  modelId: 'flux1-schnell-fp8',
  steps: 4,
  numberOfMedia: 1,
  positivePrompt: 'A lighthouse',
  retainFailureMessage: true
};
const snapshot = { activeProjects: [], unclaimedCompletedProjects: [] };
const notFound = () => Object.assign(new Error('Not found'), { status: 404 });
const frame = (type, data) =>
  JSON.stringify({ type, data: Buffer.from(JSON.stringify(data)).toString('base64') });

async function fixture(t, { shared = false, delayAuthentication = false, onRequest } = {}) {
  const server = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port;
  const received = [];
  const peers = [];
  const clients = [];
  const live = new Set();
  const lookups = [];
  const socketGets = [];
  const state = { ...snapshot };
  const authenticated = () => frame('authenticated', { clientType: 'artist', ...state });
  server.on('connection', (peer) => {
    peers.push(peer);
    if (!delayAuthentication) peer.send(authenticated());
    peer.on('message', (raw) => {
      const message = JSON.parse(raw);
      if (message.type !== 'jobRequest') return;
      const request = JSON.parse(Buffer.from(message.data, 'base64'));
      received.push(request);
      if (onRequest) onRequest({ request, peer, live, state });
      else live.add(request.jobID);
    });
  });
  t.after(async () => {
    for (const client of clients.reverse()) client.dispose();
    for (const peer of peers) peer.terminate();
    await new Promise((resolve) => server.close(resolve));
  });
  async function tab() {
    const client = new ApiClient({
      appId: 'admission-test',
      baseUrl: url,
      socketUrl: url,
      authType: 'cookies',
      networkType: 'fast',
      logger,
      disableSocket: true
    });
    clients.push(client);
    await client.auth.authenticate();
    if (shared) {
      client.socket.dispose();
      client._socket = new BrowserSocket(url, client.auth, client.appId, 'fast', logger);
      client.socket.on('connected', client.handleSocketConnect.bind(client));
      client.socket.on('disconnected', client.handleSocketDisconnect.bind(client));
      client.socket.on('authenticated', client.handleSocketAuthenticated.bind(client));
      await client.socket.coordinator.isReady();
    }
    client._disableSocket = false;
    const api = new ProjectsApi({ client, eip712: {} });
    api.realTuning = api._recoveryTuning;
    api._recoveryTuning = {
      authenticatedGraceMs: 40,
      recentlyCreatedGraceMs: 10,
      admissionConfirmationMs: 80,
      droppedConfirmationMs: 80,
      resentConfirmationMs: 80,
      missingProjectAttempts: 1,
      missingProjectRetryMs: 0
    };
    api.getModelOptions = async () => ({
      type: 'image',
      sampler: { allowed: [], default: null },
      scheduler: { allowed: [], default: null }
    });
    client.socket.get = async (path) => {
      socketGets.push(path);
      if (path.endsWith('/sync')) return state;
      assert.ok(path.endsWith('/active'));
      return { projects: [...live].map((id) => ({ id })) };
    };
    client.rest.get = async (path) => {
      lookups.push(path);
      throw notFound();
    };
    const ready = new Promise((resolve) =>
      client.socket.once(
        (shared && !client.socket.coordinator.isPrimary) || delayAuthentication
          ? 'connected'
          : 'authenticated',
        resolve
      )
    );
    await client.socket.connect();
    await ready;
    return { client, socket: client.socket, api };
  }
  function dropWrites(socket) {
    const physical = (socket.socketClient ?? socket).socket;
    const writes = [];
    physical.send = (raw) => {
      const message = JSON.parse(raw);
      if (message.type === 'jobRequest')
        writes.push(JSON.parse(Buffer.from(message.data, 'base64')));
    };
    return writes;
  }
  return { tab, peers, received, live, lookups, socketGets, dropWrites, authenticated };
}

async function waitFor(predicate, description, timeoutMs = 4000) {
  const until = Date.now() + timeoutMs;
  while (!predicate() && Date.now() < until) await pause(10);
  assert.ok(predicate(), description);
}

for (const scenario of [
  'standalone',
  'shared socket',
  'promoted requester',
  'new primary in another tab'
]) {
  test(scenario + ' resubmits the identical missing request once', async (t) => {
    const shared = scenario !== 'standalone';
    const f = await fixture(t, { shared });
    const original = await f.tab();
    const requester = shared ? await f.tab() : original;
    const successor = scenario === 'new primary in another tab' ? await f.tab() : requester;
    const writes = f.dropWrites(original.socket);
    const project = await requester.api.create(params);
    assert.equal(writes.length, 1, 'the OPEN socket accepted the write and ACKed it');
    assert.equal(f.received.length, 0);
    await pause(25);
    if (scenario.includes('primary') || scenario === 'promoted requester') {
      // Drive the coordinator's real stale-primary takeover without a 12s timer.
      successor.socket.coordinator.tabIsVisible = () => true;
      successor.socket.coordinator.lastHeartbeatFromPrimary = 0;
      assert.equal(successor.socket.coordinator.takeOverFromSilentPrimary(), true);
    } else {
      await requester.api.sync();
    }
    await waitFor(() => f.received.length === 1, 'server received the recovery write');
    assert.deepEqual(f.received, writes);
    assert.equal(f.peers.length, 2, 'exactly one replacement connection');
    assert.ok(f.lookups.includes('/v2/projects/' + project.id));
    f.live.clear(); // even a second disappearance cannot trigger a third write
    await pause(20);
    await Promise.all([
      requester.api.resolveMissing([project.id]),
      requester.api.resolveMissing([project.id])
    ]);
    assert.equal(f.received.length, 1);
    assert.equal(f.peers.length, 2);
  });
}

for (const knownBy of ['live list', 'status lookup', 'invalid status response']) {
  test(knownBy + ' prevents replacing a socket or repeating its write', async (t) => {
    const f = await fixture(t);
    const { api, client } = await f.tab();
    const project = await api.create(params);
    await waitFor(() => f.received.length === 1, 'original reached the server');
    if (knownBy !== 'live list') {
      f.live.clear();
      api.getStatus = async () =>
        knownBy === 'status lookup' ? { id: project.id, status: 'queued', finished: false } : {};
    }
    await pause(20);
    const result = await api.sync();
    assert.deepEqual(result.lost, []);
    assert.deepEqual(knownBy === 'invalid status response' ? result.unverified : result.active, [
      project.id
    ]);
    assert.equal(f.peers.length, 1);
    if (knownBy !== 'invalid status response') {
      f.live.clear();
      api.getStatus = async () => {
        throw notFound();
      };
      // Another recovery pass sees a transport loss and no remaining server
      // record. The earlier affirmative lookup still rules out a replay.
      client.emit('connecting', { network: 'fast' });
      client.emit('connected', { network: 'fast' });
      const gone = await api.resolveMissing([project.id]);
      assert.equal(gone[project.id].state, 'lost', 'the request is no longer eligible for retry');
      assert.equal(f.peers.length, 1, 'a previous admission permanently disables replay');
    }
    assert.equal(f.received.length, 1);
  });
}

test('a project with no numberOfMedia counts one output and fails with its only job', async (t) => {
  const f = await fixture(t, { onRequest() {} });
  const { api } = await f.tab();
  const { numberOfMedia, ...withoutCount } = params;
  const project = await api.create(withoutCount);
  await waitFor(() => f.received.length === 1, 'the request reached the server');
  assert.equal(f.received[0].numberOfImages, 1);
  assert.equal(project.params.numberOfMedia, 1);
  const done = assert.rejects(project.waitForCompletion());
  api.emit('job', {
    type: 'error',
    projectId: project.id,
    jobId: 'only-job',
    error: { code: 1, message: 'Generation failed' }
  });
  await done;
  assert.equal(project.status, 'failed');
});

test('an admission found on the replacement connection cancels the retry', async (t) => {
  const f = await fixture(t);
  const { api, socket } = await f.tab();
  const writes = f.dropWrites(socket);
  const project = await api.create(params);
  await pause(20);
  const closing = new Promise((resolve) => socket.once('disconnected', resolve));
  const ready = new Promise((resolve) => socket.once('authenticated', resolve));
  await api.sync();
  assert.equal(project.finished, false, 'the first absence keeps the project pending');
  await closing;
  // The original frame reached admission while the old browser buffer drained.
  f.live.add(project.id);
  await ready;
  await api.sync();
  assert.equal(f.peers.length, 2);
  assert.equal(writes.length, 1);
  assert.equal(f.received.length, 0, 'nothing written on the replacement');
});

test('a slow admission becomes visible between passes without a duplicate write', async (t) => {
  const f = await fixture(t, { onRequest() {} });
  const { api, socket, client } = await f.tab();
  const project = await api.create(params);
  await waitFor(() => f.received.length === 1, 'the server received the original');
  await pause(20);
  await api.sync();
  assert.equal(socket.socket.readyState, 1, 'first absence leaves the healthy writer open');
  const lookupCount = f.lookups.length + f.socketGets.length;
  assert.deepEqual((await api.sync()).active, [project.id], 'Create can skip resolveMissing');
  assert.equal(
    f.lookups.length + f.socketGets.length,
    lookupCount + 1,
    'only the snapshot was read'
  );
  project.lastUpdated = new Date(0);
  project._checkForTimeout();
  assert.equal(
    f.lookups.length + f.socketGets.length,
    lookupCount + 1,
    'watchdog waits for confirmation'
  );
  f.live.add(project.id);
  await waitFor(
    () => f.socketGets.filter((p) => p.endsWith('/active')).length === 2,
    'scheduled confirmation checked the live list'
  );
  await api._syncChain;
  assert.equal(client.auth.isAuthenticated, true);
  assert.equal(project.finished, false);
  assert.equal(f.peers.length, 1);
  assert.deepEqual(
    f.received.map((r) => r.jobID),
    [project.id]
  );
});

async function checkDuplicateRecovery(t, shared, advertised = true) {
  const accepted = new Set();
  let duplicates = 0;
  const f = await fixture(t, {
    shared,
    onRequest({ request, peer, state }) {
      if (accepted.has(request.jobID)) {
        duplicates++;
        state.activeProjects = [{ id: request.jobID, status: 'progress', workerJobs: [] }];
        peer.close(4037, 'Project ID already used');
      }
      accepted.add(request.jobID);
    }
  });
  const primary = await f.tab();
  const requester = shared ? await f.tab() : primary;
  const project = await requester.api.create(params);
  if (!advertised) {
    // The replacement primary can be ready to write before the follower has
    // its connection announcement. Exercise the socket-send fallback on it.
    const send = requester.socket.send;
    t.mock.method(requester.socket, 'send', function (...args) {
      this._sharedConnection = undefined;
      return send.apply(this, args);
    });
  }
  let recovered = false;
  requester.api.on('projectsSynced', (result) => {
    if (
      result.reason === 'authenticated' &&
      result.snapshot.activeProjects.some((p) => p.id === project.id)
    )
      recovered = result.active.includes(project.id);
  });
  await pause(20);
  await requester.api.sync();
  await waitFor(() => recovered, 'original project recovered from the reconnect snapshot');
  assert.equal(duplicates, 1);
  assert.equal(f.peers.length, 3);
  assert.deepEqual(
    f.received.map((r) => r.jobID),
    [project.id, project.id]
  );
  assert.ok(primary.client.auth.isAuthenticated && requester.client.auth.isAuthenticated);
  assert.equal(project.finished, false);

  // The new socket has never written a recovery request.
  f.peers[2].close(4037, 'Project ID already used');
  await waitFor(
    () => !primary.client.auth.isAuthenticated && !requester.client.auth.isAuthenticated,
    'an unrelated duplicate still ends the shared session'
  );
}

test('a duplicate recovery write from another tab reconnects and replays the original', (t) =>
  checkDuplicateRecovery(t, true));

test('a duplicate recovery write on a standalone socket keeps the session', (t) =>
  checkDuplicateRecovery(t, false));

test('an updated primary recognizes a retry before its connection is advertised', (t) =>
  checkDuplicateRecovery(t, true, false));

test('a fresh forward survives an hour of device sleep on the follower', async (t) => {
  const f = await fixture(t, { shared: true });
  const primary = await f.tab();
  const follower = await f.tab();
  assert.equal(primary.socket.coordinator.isPrimary, true);
  const coordinator = follower.socket.coordinator;
  const send = coordinator.send;
  const now = performance.now.bind(performance);
  t.mock.method(coordinator, 'send', function (...args) {
    // Only the follower building the envelope runs under the older tab's clock.
    const lag = t.mock.method(performance, 'now', () => now() - 3_600_000);
    try {
      return send.apply(this, args);
    } finally {
      lag.mock.restore();
    }
  });
  const project = await follower.api.create(params);
  await waitFor(() => f.received.length > 0, 'the primary wrote the fresh submission');
  assert.deepEqual(
    f.received.map((request) => request.jobID),
    [project.id]
  );
});

test('a primary that never receives the renewal cannot keep an absent project pending', async (t) => {
  const f = await fixture(t, { shared: true });
  const primary = await f.tab();
  const follower = await f.tab();
  f.dropWrites(primary.socket);
  const channel = follower.socket.coordinator.channel;
  const post = channel.postMessage.bind(channel);
  let renewals = 0;
  channel.postMessage = (envelope) => {
    if (envelope.message.payload?.type === 'renew-connection') renewals++;
    else post(envelope);
  };
  const project = await follower.api.create(params);
  await pause(20);
  await follower.api.sync();
  await waitFor(() => renewals === 1, 'one renewal addressed to the writer');
  assert.deepEqual((await follower.api.sync()).active, [project.id]);
  const expired = performance.now() + 61_000;
  t.mock.method(performance, 'now', () => expired);
  assert.deepEqual((await follower.api.sync()).lost, [project.id]);
  assert.equal(project.finished, true);
  assert.equal(renewals, 1);
  assert.equal(f.received.length, 0);
});

test('4037 is terminal after the recovery window expires on the same socket', async (t) => {
  const f = await fixture(t);
  const { api, client, socket } = await f.tab();
  f.dropWrites(socket);
  await api.create(params);
  await pause(20);
  await api.sync();
  await waitFor(() => f.received.length === 1, 'replacement delivered the recovery write');
  const expired = performance.now() + 60_001;
  t.mock.method(performance, 'now', () => expired);
  f.peers[1].close(4037, 'Project ID already used');
  await waitFor(() => !client.auth.isAuthenticated, 'expired recovery write keeps 4037 terminal');
});

test('an unanswered close reconnects once and ignores the retired socket’s late close', async (t) => {
  const f = await fixture(t);
  const { api, socket } = await f.tab();
  f.dropWrites(socket);
  const project = await api.create(params);
  f.peers[0]._socket.pause(); // accept TCP bytes but never answer the WebSocket close
  await pause(20);
  const close = new Promise((resolve) =>
    socket.once('disconnected', (event) => resolve({ code: event.code, at: performance.now() }))
  );
  await api.sync();
  await waitFor(() => socket.socket?.readyState === 2, 'socket entered CLOSING');
  const started = performance.now();
  assert.deepEqual(
    (await api.sync()).active,
    [project.id],
    'a check during close preserves the project'
  );
  await waitFor(() => f.received.length === 1, 'missing write reached a replacement', 6500);
  const { code, at } = await close;
  assert.equal(code, 3001);
  assert.ok(at - started >= 3000 && at - started <= 5000, 'close settled in the 3–5 s window');
  f.peers[0]._socket.resume();
  await pause(80);
  assert.equal(f.peers.length, 2);
  assert.deepEqual(
    f.received.map((r) => r.jobID),
    [project.id]
  );
  assert.ok(socket._admissionConnection, 'the late close leaves the replacement usable');
});

for (const visibleOnRetry of [true, false]) {
  test(
    'bounded lookup cost when the recovery write ' + (visibleOnRetry ? 'is admitted' : 'is lost'),
    async (t) => {
      const f = await fixture(t, {
        onRequest({ request, state }) {
          if (visibleOnRetry)
            state.activeProjects = [{ id: request.jobID, status: 'progress', workerJobs: [] }];
        }
      });
      const { api, socket } = await f.tab();
      api._recoveryTuning.missingProjectAttempts = 4;
      f.dropWrites(socket);
      const project = await api.create(params);
      let finalCheck = false;
      api.on('projectsSynced', (r) => {
        if (
          r.reason === 'recheck' &&
          (r.lost.includes(project.id) || r.snapshot.activeProjects.length)
        )
          finalCheck = true;
      });
      await pause(20);
      await api.sync();
      await waitFor(() => finalCheck, 'post-resend snapshot settled the recovery');
      assert.equal(f.received.length, 1);
      assert.equal(project.finished, !visibleOnRetry);
      assert.equal(api._recheckTimer, null);
      // A terminal failure also reads its final record once.
      assert.equal(f.lookups.length + f.socketGets.length, visibleOnRetry ? 21 : 28);
    }
  );
}

test('a slow handshake preserves legacy sends and gates opted-in submissions', async (t) => {
  const f = await fixture(t, { delayAuthentication: true });
  const { socket } = await f.tab();
  socket._openedAt = Date.now() - 11000;
  const pending = socket.send('jobRequest', { jobID: 'RECOVERABLE', retainFailureMessage: true });
  await socket.send('jobRequest', { jobID: 'LEGACY' });
  await waitFor(() => f.received.length > 0, 'legacy fallback delivered');
  assert.deepEqual(
    f.received.map((r) => r.jobID),
    ['LEGACY']
  );
  f.peers[0].send(f.authenticated());
  await pending;
  await waitFor(() => f.received.length === 2, 'opted-in write after authentication');
});

// The connection that wrote the request is gone: these run with the real 180 s
// for an open connection, so only the short wait can send anything.
async function lostWithItsConnection(t, { shared = false, onRequest, change } = {}) {
  const f = await fixture(t, { shared, onRequest });
  const primary = await f.tab();
  const requester = shared ? await f.tab() : primary;
  for (const { api } of [primary, requester]) {
    api._recoveryTuning.admissionConfirmationMs = 180_000;
    api._recoveryTuning.droppedConfirmationMs = 300;
  }
  const writes = f.dropWrites(primary.socket);
  const project = await requester.api.create(params);
  assert.equal(writes.length, 1);
  const request = requester.api._unadmittedRequests.get(project.id);
  change?.(request);
  const failures = [];
  requester.api.on('project', (event) => event.type === 'error' && failures.push(event));
  const reconnected = async (close = (peer) => peer.terminate()) => {
    const back = new Promise((resolve) =>
      requester.socket.once(shared ? 'connected' : 'authenticated', resolve)
    );
    close(f.peers.at(-1));
    await back;
  };
  return { ...f, primary, requester, project, writes, failures, reconnected };
}

for (const [name, shared, close] of [
  ['a dropped connection', false, undefined],
  ['a server restart', false, (peer) => peer.close(1001, 'Server restarting')],
  ['a dropped connection shared by two tabs', true, undefined]
]) {
  test(name + ' sends the same request once, soon after the return', async (t) => {
    const f = await lostWithItsConnection(t, { shared });
    await f.reconnected(close);
    await pause(150);
    assert.equal(f.received.length, 0, 'the server first gets time to finish its checks');
    await waitFor(() => f.received.length === 1, 'the request was sent again');
    assert.deepEqual(f.received, f.writes);
    f.live.clear();
    await f.reconnected();
    await waitFor(() => f.failures.length === 1, 'a second loss is reported');
    assert.equal(f.received.length, 1, 'and never sent a third time');
  });
}

test('a wait that began on the open connection ends soon after a drop', async (t) => {
  const f = await lostWithItsConnection(t);
  await pause(20);
  assert.deepEqual((await f.requester.api.sync()).active, [f.project.id]);
  await pause(400);
  assert.equal(f.peers.length, 1, 'an open connection keeps the long wait');
  await f.reconnected();
  await waitFor(() => f.received.length === 1, 'the request was sent again');
  assert.deepEqual(f.received, f.writes);
});

for (const [name, change] of [
  ['with a reference video', (request) => (request.keyFrames[0].hasReferenceVideo2 = true)],
  ['with a reference audio link', (request) => (request.keyFrames[0].referenceAudioURLs = ['a'])],
  ['that is encrypted', (request) => (request.mediaEncryption = { version: 1 })],
  ['from a tab with no connection id', (request) => submissionConnections.delete(request)]
]) {
  test('a request ' + name + ' keeps the long wait after a drop', async (t) => {
    const f = await lostWithItsConnection(t, { change });
    await f.reconnected();
    await pause(900);
    assert.equal(f.received.length, 0);
    assert.equal(f.project.finished, false);
    assert.deepEqual(f.failures, []);
  });
}

// The SDK's own waits, in real seconds, on a clock that runs 40 times faster.
function useRealTimings(t, api) {
  api._recoveryTuning = api.realTuning;
  const setTimer = global.setTimeout;
  const clocks = [performance, Date].map((clock) => [clock, clock.now.bind(clock), clock.now()]);
  for (const [clock, now, start] of clocks)
    t.mock.method(clock, 'now', () => start + (now() - start) * 40);
  global.setTimeout = (fn, ms, ...args) => setTimer(fn, ms / 40, ...args);
  t.after(() => (global.setTimeout = setTimer));
}

for (const [name, checkMs, change] of [
  ['an ordinary request checked for 25 s', 25_000, undefined],
  ['a prompt expanded for 120 s', 120_000, (request) => (request.keyFrames[0].promptExtend = true)]
]) {
  test('with the real timings, a resend of ' + name + ' is not reported lost', async (t) => {
    const f = await lostWithItsConnection(t, {
      onRequest: ({ request, live }) => void pause(checkMs).then(() => live.add(request.jobID)),
      change
    });
    const { api } = f.requester;
    useRealTimings(t, api);
    await f.reconnected();
    await waitFor(() => f.received.length === 1, 'sent again', 240_000);
    await waitFor(() => !api._unadmittedRequests.has(f.project.id), 'then listed', 240_000);
    assert.deepEqual(f.failures, []);
    assert.equal(f.project.finished, false);
    assert.equal(f.received.length, 1);
  });
}

test('with the real timings, a resend that is lost too is reported within a minute', async (t) => {
  const f = await lostWithItsConnection(t, { onRequest() {} });
  useRealTimings(t, f.requester.api);
  await f.reconnected();
  await waitFor(() => f.received.length === 1, 'sent again', 60_000);
  await pause(25_000);
  assert.deepEqual(f.failures, []);
  await waitFor(() => f.project.finished, 'reported', 35_000);
  assert.equal(f.failures.length, 1);
  assert.equal(f.received.length, 1);
});

test('with the real timings, a request refused by a restart is not reported lost', async (t) => {
  const f = await fixture(t, {
    onRequest({ request, peer, live }) {
      if (f.received.length > 1) return void pause(25_000).then(() => live.add(request.jobID));
      peer.send(
        frame('jobError', {
          jobID: request.jobID,
          isFromWorker: false,
          error: '1001',
          error_message: 'Server restarting'
        })
      );
      setImmediate(() => peer.close(1001, 'Server restarting'));
    }
  });
  const { api } = await f.tab();
  useRealTimings(t, api);
  const failures = [];
  api.on('project', (event) => event.type === 'error' && failures.push(event));
  const project = await api.create(params);
  await waitFor(() => f.received.length === 2, 'sent again after the restart', 120_000);
  await pause(60_000);
  assert.deepEqual(failures, []);
  assert.equal(project.finished, false);
});

test('with the real timings, a prompt that takes 120 s to expand is never reported lost', async (t) => {
  const f = await lostWithItsConnection(t, {
    onRequest() {},
    change: (request) => (request.keyFrames[0].promptExtend = true)
  });
  const { api } = f.requester;
  useRealTimings(t, api);
  await f.reconnected();
  await pause(120_000);
  assert.equal(f.received.length, 0, 'nothing was sent again during the expansion');
  assert.deepEqual(f.failures, []);
  f.live.add(f.project.id);
  await waitFor(() => !api._unadmittedRequests.has(f.project.id), 'found in the list', 120_000);
  assert.equal(f.received.length, 0);
  assert.equal(f.project.finished, false);
  assert.deepEqual(f.failures, []);
});

test('an original still in its checks at the return is neither repeated nor refused', async (t) => {
  const f = await lostWithItsConnection(t);
  await f.reconnected();
  await pause(150);
  f.live.add(f.project.id);
  await waitFor(() => !f.requester.api._unadmittedRequests.has(f.project.id), 'found in the list');
  await pause(400);
  assert.equal(f.received.length, 0);
  assert.equal(f.project.finished, false);
  assert.deepEqual(f.failures, []);
});

test('an original that finished during the absence delivers its result', async (t) => {
  const f = await lostWithItsConnection(t);
  const { api } = f.requester;
  api.get = async (id) => ({ id, status: 'completed', completedWorkerJobs: [], workerJobs: [] });
  const synced = new Promise((resolve) =>
    api.on('projectsSynced', (r) => r.completed.includes(f.project.id) && resolve())
  );
  await f.reconnected();
  await synced;
  await pause(400);
  assert.equal(f.received.length, 0);
  assert.deepEqual(f.failures, []);
});

for (const [code, isRunning] of [
  [4037, true],
  [4037, false],
  [4012, true]
]) {
  test(
    'a resend answered ' +
      code +
      ', id already used, ' +
      (isRunning ? 'follows the original' : 'reports the loss once nothing is found'),
    async (t) => {
      // The server answers with the error. 4037 also closes the connection.
      const f = await lostWithItsConnection(t, {
        onRequest({ request, peer, state }) {
          if (isRunning)
            state.activeProjects = [{ id: request.jobID, status: 'progress', workerJobs: [] }];
          peer.send(
            frame('jobError', {
              jobID: request.jobID,
              isFromWorker: false,
              error: String(code),
              error_message: 'Malformed job request, cannot reuse jobID'
            })
          );
          if (code === 4037) peer.close(4037, 'Malformed job request, cannot reuse jobID');
        }
      });
      await f.reconnected();
      if (code === 4037) await waitFor(() => f.peers.length === 3, 'reconnected after the answer');
      else await waitFor(() => f.received.length === 1, 'sent again');
      if (isRunning) {
        await pause(500);
        assert.equal(f.project.finished, false);
        assert.deepEqual(f.failures, []);
      } else {
        await waitFor(() => f.project.finished, 'the loss is reported');
        assert.equal(f.failures.length, 1);
        assert.notEqual(f.failures[0].error.code, 4037);
      }
      assert.equal(f.received.length, 1);
    }
  );
}

for (const admitted of [false, true]) {
  test(
    admitted
      ? 'loss of the ACK for admitted work never repeats it'
      : 'an expired request to a suspended primary recovers after confirmed absence',
    async (t) => {
      const f = await fixture(t, { shared: true });
      const primary = await f.tab();
      const requester = await f.tab();
      const channel = requester.socket.coordinator.channel;
      const post = channel.postMessage.bind(channel);
      let held;
      channel.postMessage = (envelope) => {
        if (!held && envelope.message.payload?.payload?.type === 'jobRequest') {
          held = envelope;
          if (admitted) post(envelope);
        } else post(envelope);
      };
      const primaryChannel = primary.socket.coordinator.channel;
      const reply = primaryChannel.postMessage.bind(primaryChannel);
      primaryChannel.postMessage = (envelope) => {
        if (
          admitted &&
          held &&
          envelope.message.type === 'request_ack' &&
          envelope.message.payload.id === held.id
        )
          return;
        reply(envelope);
      };
      // Advance just the request's delivery timeout. The original envelope is
      // already expired when the suspended receiver finally sees it.
      const setTimer = global.setTimeout;
      global.setTimeout = (fn, delay, ...args) =>
        setTimer(fn, delay === 35000 ? 10 : delay, ...args);
      let project;
      try {
        project = await requester.api.create(params);
      } finally {
        global.setTimeout = setTimer;
      }
      assert.ok(held);
      assert.equal(project.id, held.message.payload.payload.data.jobID);
      if (admitted) {
        await waitFor(() => f.live.has(project.id), 'the original was admitted');
        await pause(20);
        assert.deepEqual((await requester.api.sync()).active, [project.id]);
        assert.equal(f.received.length, 1);
        assert.equal(f.peers.length, 1, 'an ACK timeout alone cannot retire the writer');
        return;
      }
      held.timestamp -= 35000;
      await waitFor(() => f.received.length === 1, 'an expired forward gets one replacement write');
      assert.ok(f.lookups.includes('/v2/projects/' + project.id));
      assert.equal(held.recipientId, primary.socket.coordinator.id);
      post(held);
      await pause(60);
      assert.deepEqual(f.received, [JSON.parse(JSON.stringify(held.message.payload.payload.data))]);
    }
  );
}
