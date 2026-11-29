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

async function fixture(t, { shared = false, delayAuthentication = false } = {}) {
  const server = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port;
  const received = [];
  const peers = [];
  const clients = [];
  const live = new Set();
  const lookups = [];
  const authenticated = frame('authenticated', { clientType: 'artist', ...snapshot });
  server.on('connection', (peer) => {
    peers.push(peer);
    if (!delayAuthentication) peer.send(authenticated);
    peer.on('message', (raw) => {
      const message = JSON.parse(raw);
      if (message.type !== 'jobRequest') return;
      const request = JSON.parse(Buffer.from(message.data, 'base64'));
      received.push(request);
      live.add(request.jobID);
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
    api._recoveryTuning = {
      authenticatedGraceMs: 40,
      recentlyCreatedGraceMs: 10,
      missingProjectAttempts: 1,
      missingProjectRetryMs: 0
    };
    api.getModelOptions = async () => ({
      type: 'image',
      sampler: { allowed: [], default: null },
      scheduler: { allowed: [], default: null }
    });
    client.socket.get = async (path) => {
      if (path.endsWith('/sync')) return snapshot;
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
  return { tab, peers, received, live, lookups, dropWrites, authenticated };
}

async function waitFor(predicate, description) {
  const until = Date.now() + 4000;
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

test('an admission found on the replacement connection cancels the retry', async (t) => {
  const f = await fixture(t);
  const { api, socket } = await f.tab();
  const writes = f.dropWrites(socket);
  const project = await api.create(params);
  await pause(20);
  const ready = new Promise((resolve) => socket.once('authenticated', resolve));
  await api.sync();
  assert.equal(project.finished, false, 'the first absence keeps the project pending');
  // The original frame reached admission while the old browser buffer drained.
  f.live.add(project.id);
  await ready;
  await api.sync();
  assert.equal(f.peers.length, 2);
  assert.equal(writes.length, 1);
  assert.equal(f.received.length, 0, 'nothing written on the replacement');
});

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
  f.peers[0].send(f.authenticated);
  await pending;
  await waitFor(() => f.received.length === 2, 'opted-in write after authentication');
});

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
