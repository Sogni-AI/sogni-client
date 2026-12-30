'use strict';
/**
 * MiniMax H3 Prism (`minimax-h3-prism-int8_r2v`) and Singularity V3
 * (`minimax-h3-singularity-v3-int8_r2v`): optional reference-to-video models
 * for mature themes, each with its recipe fixed on the worker. Runs against
 * compiled output.
 *
 * - both are MiniMax H3 video ids on the r2v workflow, with the same reference
 *   rules, keyframes and frame grid as Balanced R2V, including their two-stage ids;
 * - their steps are fixed at 8, and neither is a Balanced or Turbo id;
 * - the H3 example lists each under its own key and, like LTX-2.3 10Eros,
 *   refuses to run either without --disable-safe-content-filter and a prompt of
 *   the creator's own.
 */
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const createJobRequestMessage = require('../dist/Projects/createJobRequestMessage.js').default;
const sdk = require('../dist/index.js');
const {
  calculateVideoFrames,
  getVideoAssetRequirements,
  getVideoWorkflowType,
  isMinimaxH3BalancedModel,
  isMinimaxH3KeyframeModel,
  isMinimaxH3Model,
  isMinimaxH3PrismModel,
  isMinimaxH3ReferenceModel,
  isMinimaxH3SingularityV3Model,
  isMinimaxH3TurboModel,
  isVideoModel
} = require('../dist/Projects/utils/index.js');

const repoRoot = path.resolve(__dirname, '..');
const PRISM = 'minimax-h3-prism-int8_r2v';
const SINGULARITY_V3 = 'minimax-h3-singularity-v3-int8_r2v';
const BALANCED_R2V = 'minimax-h3-ref2va-fp8_r2v_balanced';

const VARIANTS = [
  {
    id: PRISM,
    twoStageId: `${PRISM}_2stage`,
    label: 'MiniMax H3 Prism',
    exampleKey: 'minimax-h3-r2v-prism',
    exampleName: 'MiniMax H3 Prism R2V',
    prefix: 'minimax-h3-prism',
    isVariant: isMinimaxH3PrismModel,
    isOtherVariant: isMinimaxH3SingularityV3Model
  },
  {
    id: SINGULARITY_V3,
    twoStageId: `${SINGULARITY_V3}_2stage`,
    label: 'MiniMax H3 Singularity V3',
    exampleKey: 'minimax-h3-r2v-singularity-v3',
    exampleName: 'MiniMax H3 Singularity V3 R2V',
    prefix: 'minimax-h3-singularity-v3',
    isVariant: isMinimaxH3SingularityV3Model,
    isOtherVariant: isMinimaxH3PrismModel
  }
];

// --- Classification ------------------------------------------------------------------------
for (const variant of VARIANTS) {
  assert.equal(isVideoModel(variant.id), true, variant.id);
  assert.equal(sdk.isVideoModel(variant.id), true, variant.id);
  assert.equal(isMinimaxH3Model(variant.id), true, variant.id);
  assert.equal(getVideoWorkflowType(variant.id), 'r2v', variant.id);
  assert.equal(isMinimaxH3ReferenceModel(variant.id), true, variant.id);
  assert.equal(
    isMinimaxH3KeyframeModel(variant.id),
    true,
    `${variant.label} keeps intermediate keyframes`
  );
  assert.equal(sdk.isMinimaxH3KeyframeModel(variant.id), true, variant.id);
  assert.equal(variant.isVariant(variant.id), true, variant.id);
  assert.equal(variant.isOtherVariant(variant.id), false, `${variant.id} is distinct`);
  assert.equal(
    isMinimaxH3BalancedModel(variant.id),
    false,
    `${variant.label} carries no Larry v4 adapter`
  );
  assert.equal(isMinimaxH3TurboModel(variant.id), false, variant.id);
  assert.equal(sdk.isMinimaxH3AudioGuideModel(variant.id), false, variant.id);
  for (const other of [
    BALANCED_R2V,
    'minimax-h3-ref2va-fp8_r2v',
    `${variant.twoStageId}_unknown`
  ]) {
    assert.equal(variant.isVariant(other), false, other);
  }
  assert.equal(isMinimaxH3Model(variant.twoStageId), true, variant.twoStageId);
  assert.equal(variant.isVariant(variant.twoStageId), true, variant.twoStageId);
  assert.equal(variant.isOtherVariant(variant.twoStageId), false, variant.twoStageId);
  assert.equal(isMinimaxH3KeyframeModel(variant.twoStageId), true, variant.twoStageId);
  assert.deepEqual(getVideoAssetRequirements(variant.id), getVideoAssetRequirements(BALANCED_R2V));
  assert.equal(
    calculateVideoFrames(variant.id, 6, 24),
    calculateVideoFrames(BALANCED_R2V, 6, 24)
  );
  assert.equal(calculateVideoFrames(variant.id, 15, 24), 362);
}

// --- Request validation --------------------------------------------------------------------
const options = {
  type: 'video',
  steps: { min: 8, max: 8, step: 1, default: 8 },
  guidance: { min: 1, max: 1, step: 1, default: 1 },
  fps: { allowed: [24], default: 24 },
  sampler: { allowed: ['euler'], default: 'euler' },
  scheduler: { allowed: [], default: null }
};
for (const variant of VARIANTS) {
  const base = {
    type: 'video',
    modelId: variant.id,
    positivePrompt: 'subject_definitions:\n<Subject 1> is the dancer in <Picture 1>.',
    numberOfMedia: 1,
    frames: 141,
    width: 1344,
    height: 768,
    steps: 8,
    guidance: 1,
    sampler: 'euler',
    referenceImage: true,
    disableNSFWFilter: true
  };
  const request = (changes = {}) =>
    createJobRequestMessage('h3-prism', { ...base, ...changes }, options).keyFrames[0];

  const plain = request();
  const enlarged = request({ modelId: variant.twoStageId });
  assert.deepEqual(
    enlarged,
    { ...plain, modelID: variant.twoStageId },
    `${variant.label}: the optional two-stage id sends the same fixed recipe and canvas`
  );
  assert.throws(
    () => request({ modelId: variant.twoStageId, steps: 4 }),
    { message: `${variant.label} steps are fixed at 8.` }
  );
  assert.equal(plain.frames, 141);
  assert.equal(plain.steps, 8);
  assert.equal(plain.hasReferenceImage, true);
  assert.equal(plain.comfyScheduler, null, 'no scheduler is sent: the worker fixes the schedule');
  assert.equal(request({ steps: undefined }).frames, 141, 'steps may be omitted');
  for (const steps of [4, 20]) {
    assert.throws(() => request({ steps }), {
      message: `${variant.label} steps are fixed at 8.`
    });
  }
  assert.throws(() => request({ guidance: 3 }), { message: 'MiniMax H3 guidance is fixed at 1.' });
  assert.throws(() => request({ frames: 130 }), /124 \+ n\*17/);

  // Up to 9 reference images (referenceImage plus 8 context images), as on Balanced R2V.
  const references = request({ contextImages: Array.from({ length: 8 }, () => true) });
  assert.equal(references.hasReferenceImage, true);
  assert.equal(Object.keys(references).filter((key) => key.startsWith('hasContextImage')).length, 8);
  assert.throws(() => request({ contextImages: Array.from({ length: 9 }, () => true) }));

  // Intermediate keyframes ride in their own slots.
  const pinned = request({ keyframes: [{ image: true, frameIndex: 72 }] });
  assert.equal(pinned.hasKeyframeImage1, true);
  assert.deepEqual(pinned.keyframeFrameIndices, [72]);

  // Catalog LoRAs are passed through as on the other r2v ids.
  const withLora = request({ loras: ['h3-realism-people-t2v-i2v-r2v'], loraStrengths: [0.8] });
  assert.deepEqual(withLora.loras, ['h3-realism-people-t2v-i2v-r2v']);
  assert.deepEqual(withLora.loraStrengths, [0.8]);
}

// --- Example catalog and script ------------------------------------------------------------
(async () => {
  const helpers = await import(
    `${pathToFileURL(path.join(repoRoot, 'examples', 'workflow-helpers.mjs')).href}?prism-test=${Date.now()}`
  );
  const script = path.join(repoRoot, 'examples', 'workflow_minimax_h3_video.mjs');
  const run = (args) =>
    spawnSync(process.execPath, [script, ...args], { cwd: repoRoot, encoding: 'utf8' });

  const help = run(['--help']);
  assert.equal(help.status, 0, help.stderr || help.stdout);
  assert.match(help.stdout, /needs\s+--disable-safe-content-filter/);

  for (const variant of VARIANTS) {
    const config = helpers.MODELS.h3[variant.exampleKey];
    assert.ok(config, `the H3 example catalog lists ${variant.label}`);
    assert.equal(config.id, variant.id);
    assert.equal(config.name, variant.exampleName);
    assert.equal(config.workflowType, 'r2v');
    assert.equal(config.defaultSteps, 8);
    assert.equal(config.minSteps, 8);
    assert.equal(config.maxSteps, 8);
    assert.deepEqual(config.allowedComfySamplers, ['euler']);
    assert.deepEqual(config.allowedComfySchedulers, []);
    assert.equal(config.defaultComfyScheduler, undefined);
    assert.equal(config.defaultWidth, 1344);
    assert.equal(config.defaultHeight, 768);
    assert.equal(config.requiresDisabledSafetyFilter, true);
    assert.equal(config.requiresVisualReference, true);
    assert.equal(config.maxReferenceImages, 9);
    assert.equal(
      Object.values(helpers.MODELS.h3).filter((model) => model.id.startsWith(variant.prefix))
        .length,
      1,
      `${variant.label} has one example key: no two-stage key`
    );

    assert.match(help.stdout, new RegExp(`--model ${variant.exampleKey}`));

    const filterOn = run(['--mode', 'r2v', '--model', variant.exampleKey, '--no-interactive']);
    assert.equal(filterOn.status, 1);
    assert.match(
      filterOn.stderr,
      new RegExp(
        `${variant.exampleName} is a sensitive-content model and requires the explicit --disable-safe-content-filter option\\.`
      )
    );

    const noPrompt = run([
      '--mode',
      'r2v',
      '--model',
      variant.exampleKey,
      '--ref-image',
      path.join(repoRoot, 'scripts', 'check-minimax-h3-prism.cjs'),
      '--disable-safe-content-filter',
      '--print-prompt',
      '--no-interactive'
    ]);
    assert.equal(noPrompt.status, 1, noPrompt.stdout);
    assert.match(
      noPrompt.stderr,
      new RegExp(`A prompt must be supplied with --prompt-file for ${variant.exampleName}`)
    );
  }

  console.log('MiniMax H3 Prism and Singularity V3 SDK checks passed.');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
