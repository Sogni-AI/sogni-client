/**
 * Regression checks for LoRA count forwarding and surcharge metadata on image
 * and video cost estimates.
 */

'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const ProjectsApi = require('../dist/Projects/index.js').default;

class SocketStub extends EventEmitter {
  constructor() {
    super();
    this.paths = [];
    this.nextModelQuote = {};
  }

  async get(path) {
    this.paths.push(path);
    const modelQuote = this.nextModelQuote;
    this.nextModelQuote = {};
    return {
      quote: {
        model: {
          weight: '1',
          secPerStep: '0.5',
          secPerPreview: '0.2',
          secForCN: '0',
          ...modelQuote
        },
        job: {
          costInToken: '11',
          costInUSD: '0.011',
          costInSpark: '2.2',
          costInSogni: '11',
          costInRenderSec: '8.8'
        },
        project: {
          costInToken: '11',
          costInUSD: '0.011',
          costInSpark: '2.2',
          costInSogni: '11',
          costInRenderSec: '8.8'
        }
      }
    };
  }
}

class ClientStub extends EventEmitter {
  constructor() {
    super();
    this.socket = new SocketStub();
    this.rest = {
      async get() {
        return { data: {} };
      }
    };
    this.logger = { info() {}, warn() {}, error() {}, debug() {} };
  }
}

async function main() {
  const client = new ClientStub();
  const projects = new ProjectsApi({ client, eip712: {} });
  projects.getModelOptions = async () => ({ type: 'image' });

  // 1. Omitting LoRAs preserves exact legacy image estimate URL and omits LoRA metadata.
  const baseImage = await projects.estimateCost({
    network: 'fast',
    tokenType: 'spark',
    model: 'flux1-schnell-fp8',
    imageCount: 1,
    stepCount: 4,
    previewCount: 0,
    width: 1024,
    height: 1024
  });
  assert.equal(
    client.socket.paths.at(-1),
    '/api/v2/job/estimate/spark/fast/flux1-schnell-fp8/1/4/0/0/0/1024/1024'
  );
  assert.equal('loraCount' in baseImage, false);
  assert.equal('loraCostMultiplier' in baseImage, false);
  assert.equal('loraSurchargePct' in baseImage, false);

  // 2. Explicit loraCount on image estimate forwards ?loraCount=N and surfaces server metadata.
  client.socket.nextModelQuote = {
    loraCount: 2,
    loraCostMultiplier: '1.12',
    loraSurchargePct: 12
  };
  const pricedImage = await projects.estimateCost({
    network: 'fast',
    tokenType: 'spark',
    model: 'flux1-schnell-fp8',
    imageCount: 1,
    stepCount: 4,
    previewCount: 0,
    width: 1024,
    height: 1024,
    loraCount: 2
  });
  assert.equal(
    new URL(`https://socket.test${client.socket.paths.at(-1)}`).searchParams.get('loraCount'),
    '2'
  );
  assert.equal(pricedImage.loraCount, 2);
  assert.equal(pricedImage.loraCostMultiplier, '1.12');
  assert.equal(pricedImage.loraSurchargePct, 12);

  // 3. Deriving loraCount from loras + loraStrengths skips strength-0 entries.
  await projects.estimateCost({
    network: 'fast',
    tokenType: 'spark',
    model: 'flux1-schnell-fp8',
    imageCount: 1,
    stepCount: 4,
    previewCount: 0,
    width: 1024,
    height: 1024,
    loras: ['style-a', 'disabled-b', 'style-c'],
    loraStrengths: [0.8, 0, 1.0]
  });
  assert.equal(
    new URL(`https://socket.test${client.socket.paths.at(-1)}`).searchParams.get('loraCount'),
    '2'
  );

  // 4. All strength-0 LoRAs or loraCount: 0 omit ?loraCount entirely.
  await projects.estimateCost({
    network: 'fast',
    tokenType: 'spark',
    model: 'flux1-schnell-fp8',
    imageCount: 1,
    stepCount: 4,
    previewCount: 0,
    width: 1024,
    height: 1024,
    loras: ['disabled-only'],
    loraStrengths: [0]
  });
  assert.equal(
    new URL(`https://socket.test${client.socket.paths.at(-1)}`).searchParams.has('loraCount'),
    false
  );

  // 5. Video estimate forwards ?loraCount=N and surfaces server surcharge metadata.
  client.socket.nextModelQuote = {
    loraCount: 3,
    loraCostMultiplier: '1.28',
    loraSurchargePct: 28
  };
  const pricedVideo = await projects.estimateVideoCost({
    tokenType: 'spark',
    model: 'minimax-h3-fastvideo-int8_t2v_turbo',
    width: 1344,
    height: 768,
    duration: 6,
    fps: 24,
    steps: 4,
    numberOfMedia: 1,
    loras: ['motion-a', 'off-b', 'style-c', 'personal-d'],
    loraStrengths: [0.9, 0, 0.7, 1]
  });
  assert.equal(
    new URL(`https://socket.test${client.socket.paths.at(-1)}`).searchParams.get('loraCount'),
    '3'
  );
  assert.equal(pricedVideo.loraCount, 3);
  assert.equal(pricedVideo.loraCostMultiplier, '1.28');
  assert.equal(pricedVideo.loraSurchargePct, 28);

  // 6. Video estimate with loraCount: 0 omits ?loraCount.
  await projects.estimateVideoCost({
    tokenType: 'spark',
    model: 'minimax-h3-fastvideo-int8_t2v_turbo',
    width: 1344,
    height: 768,
    duration: 6,
    fps: 24,
    steps: 4,
    numberOfMedia: 1,
    loraCount: 0
  });
  assert.equal(
    new URL(`https://socket.test${client.socket.paths.at(-1)}`).searchParams.has('loraCount'),
    false
  );

  console.log('check-lora-estimates: all assertions passed');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
