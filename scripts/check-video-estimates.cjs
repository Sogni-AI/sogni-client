/**
 * Regression checks for estimate-only video request metadata.
 * Runs against compiled output so it also checks the published API shape.
 */

'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const ProjectsApi = require('../dist/Projects/index.js').default;
const { countSeedTtsCharacters } = require('../dist/index.js');

class SocketStub extends EventEmitter {
  constructor() {
    super();
    this.paths = [];
  }

  async get(path) {
    this.paths.push(path);
    return {
      ...(path.includes('includeAccountPrice=true') ? { accountPrice: { spark: '1.8', token: '1.8', usd: '0.009', sogni: '2.7', discountBps: 1000 } } : {}),
      quote: {
        job: {
          costInToken: '1',
          costInUSD: '0.01',
          costInSpark: '2',
          costInSogni: '3',
          costInRenderSec: '8'
        },
        project: {
          costInToken: '1',
          costInUSD: '0.01',
          costInSpark: '2',
          costInSogni: '3',
          costInRenderSec: '8'
        }
      }
    };
  }
}

class ClientStub extends EventEmitter {
  constructor() {
    super();
    this.socket = new SocketStub();
    this.logger = { info() {}, warn() {}, error() {}, debug() {} };
  }
}

async function estimate(projects, overrides = {}) {
  return projects.estimateVideoCost({
    tokenType: 'spark',
    model: 'minimax-h3-ref2va-fp8_r2v',
    width: 1344,
    height: 768,
    duration: 6,
    fps: 24,
    steps: 20,
    numberOfMedia: 1,
    ...overrides
  });
}

async function main() {
  const client = new ClientStub();
  const projects = new ProjectsApi({ client, eip712: {} });
  const personal = await estimate(projects, { includeAccountPrice: true });
  assert.equal(personal.spark, '2');
  assert.equal(personal.accountPrice.spark, '1.8');
  assert.equal((await estimate(projects)).accountPrice, undefined);
  await projects.estimateAudioCost({ tokenType: 'spark', model: 'speech', duration: 30, steps: 1, numberOfMedia: 1, characters: 137, includeAccountPrice: true });
  const speechQuery = new URL('https://socket.test' + client.socket.paths.at(-1)).searchParams;
  assert.equal(speechQuery.get('characters'), '137');
  assert.equal(speechQuery.get('includeAccountPrice'), 'true');
  const query0 = () => new URL(`https://socket.test${client.socket.paths.at(-1)}`).searchParams;

  await estimate(projects);
  assert.equal(
    client.socket.paths.at(-1),
    '/api/v1/job-video/estimate/spark/minimax-h3-ref2va-fp8_r2v/1344/768/141/24/20/1',
    'omitting the additive field must preserve the legacy request exactly'
  );

  await estimate(projects, {
    model: 'minimax-h3-ref2va-fp8_r2v_balanced',
    steps: 8
  });
  assert.equal(
    client.socket.paths.at(-1),
    '/api/v1/job-video/estimate/spark/minimax-h3-ref2va-fp8_r2v_balanced/1344/768/141/24/8/1',
    'Balanced pricing must be requested from the server with its exact model id and fixed step count'
  );

  await estimate(projects, { referenceImageCount: 6 });
  assert.equal(
    new URL(`https://socket.test${client.socket.paths.at(-1)}`).searchParams.get(
      'referenceImageCount'
    ),
    '6',
    'the actual reference image count must reach the estimate endpoint'
  );

  await estimate(projects, {
    referenceVideoCount: 2,
    referenceVideoDurationSeconds: 13.5
  });
  const h3VideoInput = new URL(`https://socket.test${client.socket.paths.at(-1)}`).searchParams;
  assert.equal(h3VideoInput.get('referenceVideoCount'), '2');
  assert.equal(h3VideoInput.get('referenceVideoDurationSeconds'), '13.5');

  // MiniMax H3 two-stage output is priced by its own model id on the canvas the
  // job renders (768p for 2K, a 544 short edge for 1080p, a 384 short edge for
  // 720p); nothing rides the query.
  await estimate(projects, { model: 'minimax-h3-fastvideo-int8_t2v_turbo_2stage', steps: 4 });
  assert.equal(
    client.socket.paths.at(-1),
    '/api/v1/job-video/estimate/spark/minimax-h3-fastvideo-int8_t2v_turbo_2stage/1344/768/141/24/4/1',
    '2K pricing must be requested with the two-stage model id and the 768p canvas'
  );
  await estimate(projects, {
    model: 'minimax-h3-fastvideo-int8_i2v_turbo_2stage',
    width: 960,
    height: 544,
    steps: 4
  });
  assert.equal(
    client.socket.paths.at(-1),
    '/api/v1/job-video/estimate/spark/minimax-h3-fastvideo-int8_i2v_turbo_2stage/960/544/141/24/4/1',
    '1080p pricing must be requested with the two-stage model id and the 544 canvas'
  );
  await estimate(projects, {
    model: 'minimax-h3-fastvideo-int8_flf2v_turbo_2stage',
    width: 672,
    height: 384,
    steps: 4
  });
  assert.equal(
    client.socket.paths.at(-1),
    '/api/v1/job-video/estimate/spark/minimax-h3-fastvideo-int8_flf2v_turbo_2stage/672/384/141/24/4/1',
    '720p pricing must be requested with the two-stage model id and the 384 canvas'
  );
  // Two-stage reference-to-video is priced the same way: its own id on the
  // canvas the job renders, at its tier's own step count.
  await estimate(projects, {
    model: 'minimax-h3-ref2va-fp8_r2v_2stage',
    width: 960,
    height: 544,
    steps: 20
  });
  assert.equal(
    client.socket.paths.at(-1),
    '/api/v1/job-video/estimate/spark/minimax-h3-ref2va-fp8_r2v_2stage/960/544/141/24/20/1',
    '1080p Standard R2V two-stage pricing must be requested with the two-stage model id and the 544 canvas'
  );
  await estimate(projects, { model: 'minimax-h3-ref2va-fp8_r2v_balanced_2stage', steps: 8 });
  assert.equal(
    client.socket.paths.at(-1),
    '/api/v1/job-video/estimate/spark/minimax-h3-ref2va-fp8_r2v_balanced_2stage/1344/768/141/24/8/1',
    '2K Balanced R2V two-stage pricing must be requested with the two-stage model id and the 768p canvas'
  );
  // FastH3 Reference prices at its own 8 steps although its ids end in _turbo.
  await estimate(projects, { model: 'minimax-h3-fastvideo-omni-int8_r2v_turbo', steps: 8 });
  assert.equal(
    client.socket.paths.at(-1),
    '/api/v1/job-video/estimate/spark/minimax-h3-fastvideo-omni-int8_r2v_turbo/1344/768/141/24/8/1',
    'FastH3 Reference pricing must be requested with its exact model id and fixed step count'
  );
  await estimate(projects, {
    model: 'minimax-h3-fastvideo-omni-int8_r2v_turbo_2stage',
    width: 960,
    height: 544,
    steps: 8
  });
  assert.equal(
    client.socket.paths.at(-1),
    '/api/v1/job-video/estimate/spark/minimax-h3-fastvideo-omni-int8_r2v_turbo_2stage/960/544/141/24/8/1',
    '1080p FastH3 Reference two-stage pricing must be requested with the two-stage model id and the 544 canvas'
  );
  // Prism is priced by the server from its own id at its fixed 8 steps, with the
  // reference counts on the query like every other r2v id.
  await estimate(projects, {
    model: 'minimax-h3-prism-int8_r2v',
    steps: 8,
    referenceImageCount: 2,
    keyframeCount: 1
  });
  assert.equal(
    new URL(`https://socket.test${client.socket.paths.at(-1)}`).pathname,
    '/api/v1/job-video/estimate/spark/minimax-h3-prism-int8_r2v/1344/768/141/24/8/1',
    'Prism pricing must be requested with its exact model id and fixed step count'
  );
  assert.equal(query0().get('referenceImageCount'), '2');
  assert.equal(query0().get('keyframeCount'), '1');
  // outputScale is retired: an untyped caller that still passes it (any value)
  // is refused with the socket's wording before any estimate request is made.
  const requestsBefore = client.socket.paths.length;
  for (const outputScale of [2, 1, null]) {
    await assert.rejects(
      estimate(projects, { model: 'minimax-h3-fastvideo-int8_t2v_turbo', steps: 4, outputScale }),
      (error) =>
        error.status === 400 &&
        error.message ===
          'outputScale is no longer supported. For MiniMax H3 1080p or 2K output use the two-stage model ids minimax-h3-fastvideo-int8_t2v_turbo_2stage, minimax-h3-fastvideo-int8_i2v_turbo_2stage or minimax-h3-fastvideo-int8_flf2v_turbo_2stage.'
    );
  }
  assert.equal(
    client.socket.paths.length,
    requestsBefore,
    'a retired outputScale sends no request'
  );

  await estimate(projects, {
    model: 'seedance-2-0',
    hasVideoInput: true,
    referenceImageCount: 5.9
  });
  const combined = new URL(`https://socket.test${client.socket.paths.at(-1)}`).searchParams;
  assert.equal(combined.get('hasVideoInput'), '1');
  assert.equal(combined.get('referenceImageCount'), '5');

  // MiniMax H3 keyframes: the count reaches the endpoint (the first two are included server-side);
  // a keyframes list is counted; none sent adds no parameter.
  await estimate(projects, { model: 'minimax-h3-fastvideo-int8_ia2v_turbo', steps: 4, keyframeCount: 8 });
  assert.equal(query0().get('keyframeCount'), '8', 'keyframeCount must reach the estimate endpoint');
  await estimate(projects, { model: 'minimax-h3-fastvideo-int8_ia2v_turbo', steps: 4, keyframes: [{}, {}, {}] });
  assert.equal(query0().get('keyframeCount'), '3', 'a keyframes list must be priced by its length');
  await estimate(projects, { model: 'minimax-h3-fastvideo-int8_ia2v_turbo', steps: 4, keyframeCount: 0 });
  assert.equal(query0().has('keyframeCount'), false, 'no keyframes must add no parameter');

  await estimate(projects, { referenceImageCount: Number.NaN });
  assert.equal(
    new URL(`https://socket.test${client.socket.paths.at(-1)}`).searchParams.has(
      'referenceImageCount'
    ),
    false,
    'invalid optional metadata must not corrupt a backwards-compatible estimate'
  );

  // Daily fair-use share: the network the job renders on and an explicit token
  // billing intent reach the socket, and its share comes back on the estimate.
  const query = () => new URL(`https://socket.test${client.socket.paths.at(-1)}`).searchParams;
  await estimate(projects, { network: 'relaxed', billingMode: 'tokens' });
  assert.equal(query().get('network'), 'relaxed');
  assert.equal(query().get('billingMode'), 'tokens');
  projects._currentNetworkType = 'fast';
  await estimate(projects);
  assert.equal(
    query().get('network'),
    'fast',
    'an unpinned estimate quotes the connection network'
  );
  await projects.estimateAudioCost({
    tokenType: 'spark',
    model: 'audio-model',
    duration: 30,
    steps: 8,
    numberOfMedia: 1
  });
  assert.equal(
    client.socket.paths.at(-1),
    '/api/v1/job-audio/estimate/spark/audio-model/30/8/1?network=fast'
  );
  const script = '漢字𠀀AΩ， 🚀\r\n[chuckles]';
  assert.equal(Array.from(script).length, 20);
  assert.equal(countSeedTtsCharacters(script), 23);
  assert.equal(countSeedTtsCharacters(' A '), 3);
  assert.equal(countSeedTtsCharacters(''), 0);
  const speechQuote = {
    tokenType: 'spark',
    model: 'seed-tts-3-0',
    duration: 1,
    steps: 1,
    numberOfMedia: 2
  };
  await projects.estimateAudioCost({ ...speechQuote, characters: countSeedTtsCharacters(script) });
  assert.equal(query().get('characters'), '23', 'quote one script for each requested take');
  assert.equal(query().has('activateVoice'), false);
  await projects.estimateAudioCost({ ...speechQuote, numberOfMedia: 1, characters: 23, activateVoice: true });
  assert.equal(query().get('activateVoice'), 'true', 'opt in to the first paid synthesis');
  assert.equal(query().get('network'), 'fast');
  await projects.estimateAudioCost({
    ...speechQuote,
    characters: countSeedTtsCharacters('漢'.repeat(10_000))
  });
  assert.equal(query().get('characters'), '20000', '10,000 Han characters use 20,000 units');
  for (const characters of [undefined, 0, -1, 0.5, NaN, Infinity]) {
    await projects.estimateAudioCost({ ...speechQuote, characters });
    assert.equal(query().has('characters'), false);
  }
  const shareSocket = client.socket.get.bind(client.socket);
  client.socket.get = async (path) => ({
    ...(await shareSocket(path)),
    dailyFairUse: { pct: 0.4 }
  });
  assert.equal((await estimate(projects)).dailyFairUsePct, 0.4);
  client.socket.get = shareSocket;
  assert.equal((await estimate(projects)).dailyFairUsePct, undefined);

  // SAM 3 video selection: only the options that change the price ride the query,
  // and a prompt without them requests exactly the legacy quote.
  const samEstimate = (sam3VideoPrompt) => {
    const params = {
      model: 'sam3_video_segment_fp16',
      width: 1920,
      height: 1080,
      frames: 121,
      fps: 24,
      steps: undefined
    };
    return estimate(
      projects,
      sam3VideoPrompt === undefined ? params : { ...params, sam3VideoPrompt }
    );
  };
  const samPath = '/api/v1/job-video/estimate/spark/sam3_video_segment_fp16/1920/1080/121/24';
  projects._currentNetworkType = undefined;
  await samEstimate();
  assert.equal(
    client.socket.paths.at(-1),
    samPath,
    'a SAM 3 video quote without a prompt is unchanged'
  );
  for (const legacy of [
    { text: 'horn' },
    {
      points: [{ x: 0.5, y: 0.5, label: 'positive' }],
      boxes: [{ x0: 0.1, y0: 0.1, x1: 0.9, y1: 0.9 }],
      frameIndex: 7
    },
    {
      mask: {
        polygons: [
          [
            [0.1, 0.1],
            [0.9, 0.1],
            [0.5, 0.9]
          ]
        ]
      }
    },
    {
      frames: [
        { frameIndex: 0, text: 'horn' },
        { frameIndex: 120, text: 'horn' }
      ]
    }
  ]) {
    await samEstimate(legacy);
    assert.equal(
      client.socket.paths.at(-1),
      samPath,
      `${JSON.stringify(legacy)} adds nothing to the quote request`
    );
  }
  const twoObjects = {
    objects: [{ text: 'monitor' }, { points: [{ x: 0.4, y: 0.3, label: 'positive' }] }],
    combine: 'union'
  };
  const sent = JSON.stringify(twoObjects);
  await samEstimate(twoObjects);
  assert.equal(client.socket.paths.at(-1), `${samPath}?sam3ObjectCount=2`);
  assert.equal(JSON.stringify(twoObjects), sent, 'the caller prompt is not modified');
  await samEstimate({ text: 'horn', memory: 'anchor' });
  assert.equal(client.socket.paths.at(-1), `${samPath}?sam3Memory=anchor`);
  await samEstimate({ text: 'horn', memory: 'chunk' });
  assert.equal(client.socket.paths.at(-1), `${samPath}?sam3Memory=chunk`);
  await samEstimate({
    ...twoObjects,
    objects: [...twoObjects.objects, { text: 'desk' }],
    memory: 'anchor'
  });
  assert.equal(client.socket.paths.at(-1), `${samPath}?sam3ObjectCount=3&sam3Memory=anchor`);
  // An invalid count is sent as it is, so the quote refuses it as admission refuses the job.
  await samEstimate({ objects: [{ text: 'monitor' }], combine: 'union' });
  assert.equal(client.socket.paths.at(-1), `${samPath}?sam3ObjectCount=1`);
  await samEstimate({ ...twoObjects, memory: 'anchor' });
  assert.equal(client.socket.paths.at(-1), `${samPath}?sam3ObjectCount=2&sam3Memory=anchor`);
  projects._currentNetworkType = 'fast';
  await samEstimate({ ...twoObjects, memory: 'anchor' });
  assert.equal(
    client.socket.paths.at(-1),
    `${samPath}?sam3ObjectCount=2&sam3Memory=anchor&network=fast`
  );

  console.log('Video estimate request checks passed');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
