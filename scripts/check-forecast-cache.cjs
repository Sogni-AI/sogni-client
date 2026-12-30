/**
 * Regression checks for MiniMax H3 ForecastCache in sogni-client.
 * Runs against compiled output so it verifies both runtime and published API shapes.
 */

'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const ProjectsApi = require('../dist/Projects/index.js').default;
const createJobRequestMessage = require('../dist/Projects/createJobRequestMessage.js').default;
const { mapVideoTier } = require('../dist/Projects/types/ModelOptions.js');
const { isMinimaxH3ForecastCacheModel } = require('../dist/index.js');

class SocketStub extends EventEmitter {
  constructor() {
    super();
    this.paths = [];
  }

  async get(path) {
    this.paths.push(path);
    return {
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

function makeModelOptions(steps = 20) {
  return {
    type: 'video',
    width: { min: 480, max: 1344, step: 32, default: 1344 },
    height: { min: 480, max: 1344, step: 32, default: 768 },
    steps: { min: steps, max: steps, step: 1, default: steps },
    guidance: { min: 1, max: 1, step: 1, default: 1 },
    fps: { allowed: [24], default: 24 },
    sampler: { allowed: ['res_multistep'], default: 'res_multistep' },
    scheduler: { allowed: ['simple'], default: 'simple' }
  };
}

async function main() {
  // 1. Model capability helper
  const supported = [
    'minimax-h3-fl2va-fp8_t2v',
    'minimax-h3-fl2va-fp8_i2v',
    'minimax-h3-fl2va-fp8_flf2v',
    'minimax-h3-ref2va-fp8_r2v',
    'minimax-h3-ref2va-fp8_r2v_2stage',
    'minimax-h3-ref2va-fp8_v2v_controlnet'
  ];
  const unsupported = [
    'minimax-h3-fl2va-fp8_t2v_balanced',
    'minimax-h3-fl2va-fp8_t2v_turbo',
    'minimax-h3-fastvideo-int8_t2v_turbo',
    'minimax-h3-prism-int8_r2v',
    'minimax-h3-prism-int8_r2v_2stage',
    'minimax-h3-singularity-v3-int8_r2v',
    'minimax-h3-singularity-v3-int8_r2v_2stage',
    'minimax-h3-fastvideo-omni-int8_r2v_turbo',
    'ltx25-22b-int8_t2v_distilled'
  ];
  for (const id of supported) {
    assert.equal(isMinimaxH3ForecastCacheModel(id), true, `expected ${id} to support forecastCache`);
  }
  for (const id of unsupported) {
    assert.equal(isMinimaxH3ForecastCacheModel(id), false, `expected ${id} NOT to support forecastCache`);
  }

  // 2. createJobRequestMessage forwarding & backward compatibility
  const baseVideoParams = {
    type: 'video',
    modelId: 'minimax-h3-fl2va-fp8_t2v',
    positivePrompt: 'A red fox walking through snow',
    width: 1344,
    height: 768,
    duration: 6,
    fps: 24,
    steps: 20,
    numberOfMedia: 1
  };
  const omittedMsg = createJobRequestMessage('proj-1', baseVideoParams, makeModelOptions(20));
  assert.equal(
    'forecastCache' in omittedMsg.keyFrames[0],
    false,
    'omitted forecastCache must not be written onto keyFrame'
  );

  const conservativeMsg = createJobRequestMessage(
    'proj-2',
    { ...baseVideoParams, forecastCache: 'conservative' },
    makeModelOptions(20)
  );
  assert.equal(conservativeMsg.keyFrames[0].forecastCache, 'conservative');

  const standardMsg = createJobRequestMessage(
    'proj-3',
    { ...baseVideoParams, forecastCache: 'standard' },
    makeModelOptions(20)
  );
  assert.equal(standardMsg.keyFrames[0].forecastCache, 'standard');

  const offUnsupportedMsg = createJobRequestMessage(
    'proj-4',
    { ...baseVideoParams, modelId: 'minimax-h3-fl2va-fp8_t2v_balanced', steps: 8, forecastCache: 'off' },
    makeModelOptions(8)
  );
  assert.equal(offUnsupportedMsg.keyFrames[0].forecastCache, 'off');

  assert.throws(
    () =>
      createJobRequestMessage(
        'proj-5',
        { ...baseVideoParams, modelId: 'minimax-h3-fl2va-fp8_t2v_balanced', steps: 8, forecastCache: 'conservative' },
        makeModelOptions(8)
      ),
    /only supported on MiniMax H3 Standard/
  );
  assert.throws(
    () =>
      createJobRequestMessage(
        'proj-6',
        { ...baseVideoParams, forecastCache: 'medium' },
        makeModelOptions(20)
      ),
    /forecastCache must be 'off', 'conservative', or 'standard'/
  );

  // 3. estimateVideoCost query param forwarding & validation
  const client = new ClientStub();
  const projects = new ProjectsApi({ client, eip712: {} });
  const baseEstimate = {
    tokenType: 'spark',
    model: 'minimax-h3-fl2va-fp8_t2v',
    width: 1344,
    height: 768,
    duration: 6,
    fps: 24,
    steps: 20,
    numberOfMedia: 1
  };
  await projects.estimateVideoCost(baseEstimate);
  assert.equal(
    new URL(`https://socket.test${client.socket.paths.at(-1)}`).searchParams.has('forecastCache'),
    false,
    'omitted forecastCache must not appear in estimate query'
  );

  await projects.estimateVideoCost({ ...baseEstimate, forecastCache: 'conservative' });
  assert.equal(
    new URL(`https://socket.test${client.socket.paths.at(-1)}`).searchParams.get('forecastCache'),
    'conservative'
  );

  await projects.estimateVideoCost({ ...baseEstimate, forecastCache: 'off' });
  assert.equal(
    new URL(`https://socket.test${client.socket.paths.at(-1)}`).searchParams.get('forecastCache'),
    'off'
  );

  await assert.rejects(
    () =>
      projects.estimateVideoCost({
        ...baseEstimate,
        model: 'minimax-h3-fl2va-fp8_t2v_turbo',
        steps: 4,
        forecastCache: 'standard'
      }),
    /only supported on MiniMax H3 Standard/
  );

  // 4. mapVideoTier forwards optional forecastCache metadata
  const forecastCacheMeta = {
    allowed: ['off', 'conservative', 'standard'],
    default: 'off',
    presets: {
      off: { costMultiplier: 1 },
      conservative: { costMultiplier: 0.88, reuseThreshold: 0.12, speedBoost: '~10-15% faster' },
      standard: { costMultiplier: 0.75, reuseThreshold: 0.2, speedBoost: '~20-35% faster' }
    }
  };
  const mapped = mapVideoTier({
    type: 'video',
    benchmark: { sec: 100, secCN: 0, secMaxPreviews: 0 },
    width: { min: 480, max: 1344, step: 32, default: 1344 },
    height: { min: 480, max: 1344, step: 32, default: 768 },
    steps: { min: 20, max: 20, default: 20 },
    comfySampler: { allowed: ['res_multistep'], default: 'res_multistep' },
    comfyScheduler: { allowed: ['simple'], default: 'simple' },
    forecastCache: forecastCacheMeta
  });
  assert.deepEqual(mapped.forecastCache, forecastCacheMeta);

  console.log('check-forecast-cache: OK');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
