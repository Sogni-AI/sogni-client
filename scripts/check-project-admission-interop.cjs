'use strict';

// Exercise mixed SDK versions sharing one BroadcastChannel socket.
// From the repo root, with a separate installation of the 5.91.x SDK:
// npm run build && node scripts/check-project-admission-interop.cjs /absolute/path/to/node_modules/@sogni-ai/sogni-client
const assert = require('node:assert/strict');
const path = require('node:path');
const { once } = require('node:events');
const { test } = require('node:test');
const { WebSocketServer } = require('ws');
require('../dist/index.js');
const ApiClient = require('../dist/ApiClient/index.js').default;
const BrowserSocket =
  require('../dist/ApiClient/WebSocketClient/BrowserWebSocketClient/index.js').default;
const ProjectsApi = require('../dist/Projects/index.js').default;
const legacyRoot = process.argv[2];
assert.ok(legacyRoot, 'pass a 5.91.x package dir');
const legacyVersion = require(path.join(legacyRoot, 'package.json')).version;
assert.match(legacyVersion, /^5\.91\.\d+$/);
require(path.join(legacyRoot, 'dist/index.js'));
const LegacyBrowser = require(
  path.join(legacyRoot, 'dist/ApiClient/WebSocketClient/BrowserWebSocketClient/index.js')
).default;
const LegacyAuth = require(
  path.join(legacyRoot, 'dist/lib/AuthManager/CookieAuthManager.js')
).default;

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
const frame = (type, data) =>
  JSON.stringify({ type, data: Buffer.from(JSON.stringify(data)).toString('base64') });
const snapshot = { activeProjects: [], unclaimedCompletedProjects: [] };

async function harness(t, onJob) {
  const server = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port;
  const received = [];
  const peers = [];
  const live = new Set();
  const disposers = [];
  server.on('connection', (peer) => {
    peers.push(peer);
    peer.send(frame('authenticated', { clientType: 'artist', ...snapshot }));
    peer.on('message', (raw) => {
      const message = JSON.parse(raw);
      if (message.type !== 'jobRequest') return;
      const request = JSON.parse(Buffer.from(message.data, 'base64'));
      received.push(request.jobID);
      if (onJob) onJob(peer, request, received, live);
      else live.add(request.jobID);
    });
  });
  t.after(async () => {
    for (const dispose of disposers.reverse()) {
      try {
        dispose();
      } catch {}
    }
    for (const peer of peers) peer.terminate();
    await new Promise((resolve) => server.close(resolve));
  });
  async function newTab() {
    const client = new ApiClient({
      appId: 'mixed-test',
      baseUrl: url,
      socketUrl: url,
      authType: 'cookies',
      networkType: 'fast',
      logger,
      disableSocket: true
    });
    disposers.push(() => client.dispose());
    await client.auth.authenticate();
    client.socket.dispose();
    client._socket = new BrowserSocket(url, client.auth, client.appId, 'fast', logger);
    client.socket.on('connected', client.handleSocketConnect.bind(client));
    client.socket.on('disconnected', client.handleSocketDisconnect.bind(client));
    client.socket.on('authenticated', client.handleSocketAuthenticated.bind(client));
    await client.socket.coordinator.isReady();
    client._disableSocket = false;
    const api = new ProjectsApi({ client, eip712: {} });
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
    client.socket.get = async (p) =>
      p.endsWith('/sync') ? snapshot : { projects: [...live].map((id) => ({ id })) };
    client.rest.get = async () => {
      throw Object.assign(new Error('Not found'), { status: 404 });
    };
    await client.socket.connect();
    await pause(80);
    return { client, socket: client.socket, api };
  }
  async function oldTab() {
    const auth = new LegacyAuth(logger);
    await auth.authenticate();
    const socket = new LegacyBrowser(url, auth, 'mixed-test', 'fast', logger);
    disposers.push(() => socket.dispose());
    await socket.coordinator.isReady();
    await socket.connect();
    await pause(80);
    return socket;
  }
  function dropWrites(browserSocket) {
    const physical = browserSocket.socketClient.socket;
    const writes = [];
    physical.send = (raw) => {
      const message = JSON.parse(raw);
      if (message.type === 'jobRequest')
        writes.push(JSON.parse(Buffer.from(message.data, 'base64')).jobID);
    };
    return writes;
  }
  return { newTab, oldTab, dropWrites, received, peers, live };
}

test(`old (${legacyVersion}) follower -> new primary: opted-in request delivered once`, async (t) => {
  const h = await harness(t);
  const primary = await h.newTab();
  const old = await h.oldTab();
  assert.equal(primary.socket.coordinator.isPrimary, true);
  assert.equal(old.coordinator.isPrimary, false);
  await old.send('jobRequest', { jobID: 'OLD-FOLLOWER-OPTED-IN', retainFailureMessage: true });
  await pause(50);
  assert.deepEqual(h.received, ['OLD-FOLLOWER-OPTED-IN']);
  assert.equal(h.peers.length, 1);
});

test(`new follower -> old (${legacyVersion}) primary: opted-in create delivered once`, async (t) => {
  const h = await harness(t);
  const old = await h.oldTab();
  const follower = await h.newTab();
  assert.equal(old.coordinator.isPrimary, true);
  const project = await follower.api.create(params);
  await pause(50);
  assert.deepEqual(h.received, [project.id]);
  const result = await follower.api.sync();
  assert.deepEqual(result.lost, []);
  assert.equal(h.received.length, 1);
});

test(`a restart refusal is resubmitted through a ${legacyVersion} primary`, async (t) => {
  const h = await harness(t, (peer, request, received, live) => {
    if (received.length === 1) {
      peer.send(
        frame('jobError', {
          jobID: request.jobID,
          isFromWorker: false,
          error: '1001',
          error_message: 'Server restarting'
        })
      );
    } else live.add(request.jobID);
  });
  const old = await h.oldTab();
  const follower = await h.newTab();
  assert.equal(old.coordinator.isPrimary, true);
  const refused = new Promise((resolve) => follower.socket.once('jobError', resolve));
  const project = await follower.api.create(params);
  await refused;
  follower.client.emit('connected', { network: 'fast' });
  await pause(400);
  assert.deepEqual(h.received, [project.id, project.id]);
  assert.deepEqual((await follower.api.sync()).active, [project.id]);
});

test(`generation recovery writes through a ${legacyVersion} primary elected during send`, async (t) => {
  const h = await harness(t);
  const primary = await h.newTab();
  const follower = await h.newTab();
  const successor = await h.oldTab();
  const writes = h.dropWrites(primary.socket);
  const project = await follower.api.create({ ...params, retainFailureMessage: false });
  assert.deepEqual(writes, [project.id]);
  follower.client.emit('connecting', { network: 'fast' });
  follower.client.emit('connected', { network: 'fast' });
  t.mock.method(
    follower.socket.coordinator,
    'ensureFreshPrimaryBeforeRequest',
    async () => {
      assert.ok(follower.socket._admissionConnection, 'the incumbent advertised a connection');
      primary.client.dispose();
      await pause(1500);
      assert.equal(successor.coordinator.isPrimary, true);
      assert.equal(follower.socket.coordinator.currentPrimaryId, successor.coordinator.id);
      assert.equal(follower.socket._admissionConnection, undefined);
    },
    { times: 1 }
  );
  await pause(30);
  await follower.api.sync();
  await pause(50);
  assert.deepEqual(h.received, [project.id]);
  assert.deepEqual((await follower.api.sync()).active, [project.id]);
});

test(`a missing request settles after a ${legacyVersion} tab takes over`, async (t) => {
  const h = await harness(t);
  const primary = await h.newTab();
  const follower = await h.newTab();
  const old = await h.oldTab(); // created last: wins the next election
  const writes = h.dropWrites(primary.socket);
  const project = await follower.api.create(params);
  assert.deepEqual(writes, [project.id], 'new primary ACKed a write that never left');
  primary.client.dispose(); // tab closed
  await pause(1500);
  assert.equal(old.coordinator.isPrimary, true, 'the old tab is now primary');
  const outcomes = [];
  for (let i = 0; i < 4; i++) {
    await pause(30);
    const r = await follower.api.sync();
    outcomes.push(
      r.lost.includes(project.id) ? 'lost' : r.active.includes(project.id) ? 'active' : 'other'
    );
    if (project.finished) break;
  }
  console.log(
    JSON.stringify({
      outcomes,
      serverReceived: h.received.length,
      status: project.status,
      error: project.error && project.error.message
    })
  );
  assert.ok(
    h.received.length === 1 || project.status === 'failed',
    'a request the server never saw must be resent or reported, not left pending forever'
  );
});

test('an expired forward recovers on the successor without closing its socket', async (t) => {
  const h = await harness(t);
  const primary = await h.newTab();
  const follower = await h.newTab();
  const successor = await h.newTab(); // created last: wins the next election
  const channel = follower.socket.coordinator.channel;
  const post = channel.postMessage.bind(channel);
  channel.postMessage = (envelope) => {
    // The addressed primary never sees the request (frozen, then closed).
    if (envelope.message.payload?.payload?.type === 'jobRequest' && !envelope.dropped) return;
    post(envelope);
  };
  const setTimer = global.setTimeout;
  global.setTimeout = (fn, delay, ...args) => setTimer(fn, delay === 35000 ? 10 : delay, ...args);
  let project;
  try {
    project = await follower.api.create(params);
  } finally {
    global.setTimeout = setTimer;
  }
  channel.postMessage = post;
  // Evaluate the expired forward only after the handoff completes.
  clearTimeout(follower.api._recheckTimer);
  follower.api._recheckTimer = null;
  primary.client.dispose();
  await pause(1500);
  assert.equal(successor.socket.coordinator.isPrimary, true);
  const peersBefore = h.peers.length;
  for (let i = 0; i < 4 && h.received.length === 0; i++) {
    await pause(1300);
    await follower.api.sync();
  }
  await pause(1500);
  console.log(
    JSON.stringify({
      connectionsBeforeRecovery: peersBefore,
      connectionsAfter: h.peers.length,
      writes: h.received.length,
      status: project.status
    })
  );
  assert.equal(h.received.length, 1, 'the missing request is sent once');
  assert.equal(
    h.peers.length,
    2,
    'dead primary socket + successor socket only: the successor never saw the request, so its healthy socket need not be retired'
  );
});
