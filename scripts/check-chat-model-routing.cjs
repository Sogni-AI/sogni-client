const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { EventEmitter } = require('node:events');
const hostedAliasParityVector = require('./fixtures/hosted-tool-alias-parity.generated.json');
const {
  MUSIC_MODEL_IDS,
  PREFERRED_MODEL_IDS,
  assertHostedToolArguments,
  asBooleanValue,
  asFiniteNumber,
  asStringArray,
  clampVariationCount,
  filterVideoModelsByWorkflow,
  getHostedVariationCount,
  getVideoDefaults,
  getVideoWorkflowType,
  isEditImageModel,
  isNonEmptyString,
  normalizeTimeSignature,
  normalizeVideoControlMode,
  resolveHostedToolModelSelector,
  selectBackboneModel,
  serializeUnknownError,
  validateHostedToolArguments
} = require('../dist/Chat/modelRouting.js');
const { parseCreativeWorkflowSseChunk } = require('../dist/CreativeWorkflows/index.js');
const createJobRequestMessage = require('../dist/Projects/createJobRequestMessage.js').default;
const {
  calculateVideoFrames,
  getVideoAssetRequirements,
  isHappyhorseModel,
  isHappywanModel,
  isPixverseModel,
  isExternalApiVideoModel,
  isLtx2Model,
  isMinimaxH3BalancedModel,
  isMinimaxH3FastH3ReferenceModel,
  isMinimaxH3Model,
  isMinimaxH3ReferenceModel,
  isMinimaxH3TurboModel,
  isSeedance25Model,
  isSeedance26Model,
  isSeedanceModel,
  isVideoModel,
  isWanModel,
  MINIMAX_H3_I2V_ASSETS,
  MINIMAX_H3_R2V_ASSETS,
  VIDEO_WORKFLOW_ASSETS
} = require('../dist/Projects/utils/index.js');
const {
  getMaxContextImages,
  isComfyModel,
  isKrea2EditModel,
  isKreaGeneralEditModel,
  isKreaIdentityEditModel,
  validateCustomImageSize
} = require('../dist/lib/validation.js');
const { SogniTools } = require('../dist/Chat/tools.js');
const ChatToolsApi = require('../dist/Chat/ChatTools.js').default;

function stableValue(value) {
  if (Array.isArray(value)) return value.map(stableValue);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, entryValue]) => entryValue !== undefined)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, entryValue]) => [key, stableValue(entryValue)])
  );
}

function sha256(value) {
  return createHash('sha256')
    .update(JSON.stringify(stableValue(value)))
    .digest('hex');
}

// Hosted creative-tool surface parity: `SogniTools.all` is the full canonical
// surface mirrored from @sogni/creative-agent.
const sdkHostedToolsByName = new Map(SogniTools.all.map((tool) => [tool.function.name, tool]));

for (const expectedHostedName of new Set(
  hostedAliasParityVector.tools.map((vector) => vector.hostedToolName)
)) {
  assert.ok(
    sdkHostedToolsByName.has(expectedHostedName),
    `SDK is missing canonical hosted creative tool: ${expectedHostedName}`
  );
}

for (const vector of hostedAliasParityVector.tools) {
  const tool = sdkHostedToolsByName.get(vector.hostedToolName);
  assert.ok(tool, `Missing generated SDK hosted tool: ${vector.hostedToolName}`);
  assert.equal(vector.sdkToolName, vector.hostedToolName);

  const parameters = tool.function.parameters || {};
  const properties = parameters.properties || {};
  assert.equal(
    vector.hostedSchemaSha256,
    sha256({ name: tool.function.name, parameters }),
    `${vector.hostedToolName} schema fingerprint must match hosted alias parity vector`
  );
  assert.deepEqual(vector.hostedRequired, parameters.required || []);
  assert.deepEqual(vector.hostedPropertyNames, Object.keys(properties));

  for (const target of [...vector.argumentAliasTargets, ...vector.mediaAliasTargets]) {
    assert.ok(
      Object.prototype.hasOwnProperty.call(properties, target),
      `${vector.creativeToolName} alias target ${target} must exist on ${vector.hostedToolName}`
    );
  }
}

const models = [
  { id: 'z_image_turbo_bf16', media: 'image', workerCount: 12 },
  { id: 'qwen_image_edit_2511_fp8_lightning', media: 'image', workerCount: 8 },
  { id: PREFERRED_MODEL_IDS.image.krea2IdentityEdit, media: 'image', workerCount: 7 },
  { id: PREFERRED_MODEL_IDS.image.darkBeastKrea2IdentityEdit, media: 'image', workerCount: 6 },
  { id: PREFERRED_MODEL_IDS.video.t2v, media: 'video', workerCount: 1 },
  { id: 'wan_v2.2-14b-fp8_t2v_lightx2v', media: 'video', workerCount: 20 },
  { id: PREFERRED_MODEL_IDS.video.i2v, media: 'video', workerCount: 4 },
  { id: PREFERRED_MODEL_IDS.video.ia2v, media: 'video', workerCount: 3 },
  { id: PREFERRED_MODEL_IDS.video.s2v, media: 'video', workerCount: 9 },
  { id: PREFERRED_MODEL_IDS.video.animateMove, media: 'video', workerCount: 6 },
  { id: PREFERRED_MODEL_IDS.video.v2v, media: 'video', workerCount: 2 },
  { id: PREFERRED_MODEL_IDS.video.seedanceT2v, media: 'video', workerCount: 999 },
  { id: PREFERRED_MODEL_IDS.video.seedanceI2v, media: 'video', workerCount: 999 },
  { id: PREFERRED_MODEL_IDS.video.seedanceIa2v, media: 'video', workerCount: 999 },
  { id: PREFERRED_MODEL_IDS.video.seedanceMiniT2v, media: 'video', workerCount: 999 },
  { id: PREFERRED_MODEL_IDS.video.seedanceMiniI2v, media: 'video', workerCount: 999 },
  { id: PREFERRED_MODEL_IDS.video.seedanceV2v, media: 'video', workerCount: 999 },
  { id: PREFERRED_MODEL_IDS.video.happyhorseT2v, media: 'video', workerCount: 999 },
  { id: PREFERRED_MODEL_IDS.video.happyhorseI2v, media: 'video', workerCount: 999 },
  { id: PREFERRED_MODEL_IDS.video.happyhorseR2v, media: 'video', workerCount: 999 },
  { id: PREFERRED_MODEL_IDS.audio.aceStepXlTurbo, media: 'audio', workerCount: 1 },
  { id: PREFERRED_MODEL_IDS.audio.aceStepXlSft, media: 'audio', workerCount: 10 },
  { id: PREFERRED_MODEL_IDS.audio.aceStepTurbo, media: 'audio', workerCount: 1 },
  { id: PREFERRED_MODEL_IDS.audio.aceStepSft, media: 'audio', workerCount: 20 },
  { id: PREFERRED_MODEL_IDS.audio.minimaxMusic3, media: 'audio', workerCount: 1 },
  { id: PREFERRED_MODEL_IDS.audio.qwen3TtsCustomVoice, media: 'audio', workerCount: 50 }
];

assert.equal(resolveHostedToolModelSelector('generate_image', { model: 'moss-image' }),
  'moss_image_sft_int8_convrot');
assert.equal(resolveHostedToolModelSelector('generate_image', { model: 'moss-image-sft' }),
  'moss_image_sft_int8_convrot');
assert.equal(isEditImageModel('moss_image_sft_int8_convrot'), false);
assert.equal(isComfyModel('moss_image_sft_int8_convrot'), true);
assert.equal(getMaxContextImages('moss_image_sft_int8_convrot'), 0);
for (const dimension of [512, 1024, 2048]) {
  assert.equal(validateCustomImageSize(dimension, {
    modelId: 'moss_image_sft_int8_convrot', propertyName: 'Width'
  }), dimension);
}
for (const dimension of [496, 2064]) {
  assert.throws(() => validateCustomImageSize(dimension, {
    modelId: 'moss_image_sft_int8_convrot', propertyName: 'Height'
  }));
}
const mossParams = {
  type: 'image', modelId: 'moss_image_sft_int8_convrot', numberOfMedia: 1,
  positivePrompt: '{"caption":"A sign with exact text 山海"}',
  negativePrompt: '', width: 1024, height: 1024, sizePreset: 'custom',
  steps: 50, guidance: 3, sampler: 'euler', scheduler: 'sgm_uniform',
  disableNSFWFilter: true
};
const mossOptions = {
  type: 'image', steps: { min: 50, max: 100, step: 1, default: 50 },
  guidance: { min: 3, max: 6, step: 0.1, default: 3 },
  sampler: { allowed: ['euler'], default: 'euler' },
  scheduler: { allowed: ['sgm_uniform'], default: 'sgm_uniform' }
};
const mossRequest = createJobRequestMessage('moss-wire', mossParams, mossOptions);
assert.equal(mossRequest.keyFrames[0].mossRopeScaleX, undefined);
assert.equal(
  createJobRequestMessage(
    'moss-neutral',
    {
      ...mossParams,
      mossRopeScaleX: 1,
      mossRopeScaleY: 1
    },
    mossOptions
  ).keyFrames[0].mossRopeScaleX,
  undefined
);
const scaledMoss = createJobRequestMessage(
  'moss-scaled',
  {
    ...mossParams,
    mossRopeScaleX: 0.5,
    mossRopeScaleY: 0
  },
  mossOptions
).keyFrames[0];
assert.equal(scaledMoss.mossRopeScaleX, 0.5);
assert.equal(scaledMoss.mossRopeScaleY, 0);
// Seamless tiling: omitted/false stays absent on the wire; true or {x, y} sets seamlessTileX/Y
assert.equal(mossRequest.keyFrames[0].seamlessTileX, undefined);
assert.equal(mossRequest.keyFrames[0].seamlessTileY, undefined);
assert.equal(
  createJobRequestMessage('moss-tile-off', { ...mossParams, seamlessTiling: false }, mossOptions)
    .keyFrames[0].seamlessTileX,
  undefined
);
const tiledBoth = createJobRequestMessage(
  'moss-tile-both',
  { ...mossParams, seamlessTiling: true },
  mossOptions
).keyFrames[0];
assert.equal(tiledBoth.seamlessTileX, true);
assert.equal(tiledBoth.seamlessTileY, true);
const tiledXOnly = createJobRequestMessage(
  'moss-tile-x',
  { ...mossParams, seamlessTiling: { x: true } },
  mossOptions
).keyFrames[0];
assert.equal(tiledXOnly.seamlessTileX, true);
assert.equal(tiledXOnly.seamlessTileY, undefined);
assert.throws(
  () =>
    createJobRequestMessage(
      'moss-tile-bad',
      { ...mossParams, seamlessTiling: { z: true } },
      mossOptions
    ),
  /unexpected: z/
);
for (const unsupportedModelId of [
  'moss_image_sft_int8_convrot_steppe_2x',
  'chroma-v.46-flash_fp8',
  'chroma-v48-detail-svd_fp8',
  'chroma1-hd_fp8_scaled',
]) {
  assert.throws(
    () =>
      createJobRequestMessage(
        `unsupported-tile-${unsupportedModelId}`,
        { ...mossParams, modelId: unsupportedModelId, seamlessTiling: true },
        mossOptions
      ),
    /not supported by model/
  );
}
for (const value of [-1, 101, NaN, Infinity, '0.5', null]) {
  assert.throws(
    () =>
      createJobRequestMessage(
        'moss-invalid',
        {
          ...mossParams,
          mossRopeScaleX: value
        },
        mossOptions
      ),
    /must be a finite number between 0 and 100/
  );
}
const mossFastId = 'moss_image_sft_dmd8_int8_convrot';
assert.equal(resolveHostedToolModelSelector('generate_image', { model: 'moss-image-8step' }), mossFastId);
assert.equal(isEditImageModel(mossFastId), false);
assert.equal(getMaxContextImages(mossFastId), 0);
const mossFastParams = { ...mossParams, modelId: mossFastId, steps: 8, guidance: 1,
  loras: ['personal-owned-adapter'], loraStrengths: [0.7] };
const mossFastOptions = { ...mossOptions, steps: { min: 8, max: 8, default: 8 }, guidance: { min: 1, max: 1, default: 1 } };
const mossFastRequest = createJobRequestMessage('moss-fast-wire', mossFastParams, mossFastOptions);
assert.equal(mossFastRequest.keyFrames[0].steps, 8);
assert.equal(mossFastRequest.keyFrames[0].guidanceScale, 1);
assert.deepEqual(mossFastRequest.keyFrames[0].loras, ['personal-owned-adapter']);
assert.deepEqual(mossFastRequest.keyFrames[0].loraStrengths, [0.7]);
assert.throws(() => createJobRequestMessage('moss-fast-no-ref', { ...mossFastParams, contextImages: ['not-uploaded'] }, mossFastOptions), /does not accept guide or reference images/);
assert.equal(mossRequest.disableSafety, true);
assert.equal(mossRequest.keyFrames[0].positivePrompt, mossParams.positivePrompt);
assert.equal(mossRequest.keyFrames[0].steps, 50);
assert.equal(mossRequest.keyFrames[0].comfySampler, 'euler');
assert.equal(mossRequest.keyFrames[0].comfyScheduler, 'sgm_uniform');
for (const forbidden of [{ startingImage: 'not-uploaded' }, { contextImages: ['not-uploaded'] }]) {
  assert.throws(() => createJobRequestMessage('moss-no-refs', {
    ...mossParams, ...forbidden
  }, mossOptions), /does not accept guide or reference images/);
}

assert.equal(clampVariationCount(99), 16);
assert.equal(clampVariationCount(0), 1);
assert.equal(clampVariationCount(3.6), 4);
assert.equal(clampVariationCount(undefined, 5), 5);

assert.deepEqual(
  selectBackboneModel(models, {
    mediaType: 'video',
    requestedModel: 'wan_v2.2-14b-fp8_t2v_lightx2v',
    workflows: ['t2v'],
    preferredModelIds: [PREFERRED_MODEL_IDS.video.t2v]
  }),
  {
    modelId: 'wan_v2.2-14b-fp8_t2v_lightx2v',
    model: { id: 'wan_v2.2-14b-fp8_t2v_lightx2v', media: 'video', workerCount: 20 },
    selectedBy: 'requestedModel'
  }
);

assert.equal(
  selectBackboneModel(models, {
    mediaType: 'video',
    requestedModel: PREFERRED_MODEL_IDS.video.i2v,
    workflows: ['t2v'],
    preferredModelIds: [PREFERRED_MODEL_IDS.video.t2v]
  }).modelId,
  PREFERRED_MODEL_IDS.video.t2v
);

assert.equal(
  selectBackboneModel(models, {
    mediaType: 'video',
    workflows: ['ia2v', 's2v'],
    preferredModelIds: [PREFERRED_MODEL_IDS.video.ia2v, PREFERRED_MODEL_IDS.video.s2v]
  }).modelId,
  PREFERRED_MODEL_IDS.video.ia2v
);

assert.equal(
  selectBackboneModel(models, {
    mediaType: 'video',
    workflows: ['animate-move'],
    preferredModelIds: [PREFERRED_MODEL_IDS.video.animateMove]
  }).modelId,
  PREFERRED_MODEL_IDS.video.animateMove
);

// MiniMax Music 3 is the default music model, whatever the worker counts.
assert.equal(MUSIC_MODEL_IDS[0], PREFERRED_MODEL_IDS.audio.minimaxMusic3);
assert.equal(
  MUSIC_MODEL_IDS.some((id) => id.startsWith('qwen3_tts_')),
  false,
  'speech models are never music candidates'
);
const musicSelection = (pool) =>
  selectBackboneModel(pool, {
    mediaType: 'audio',
    filter: (id) => MUSIC_MODEL_IDS.includes(id),
    preferredModelIds: MUSIC_MODEL_IDS
  }).modelId;
assert.equal(musicSelection(models), PREFERRED_MODEL_IDS.audio.minimaxMusic3);
assert.equal(
  musicSelection(models.filter((model) => model.id !== PREFERRED_MODEL_IDS.audio.minimaxMusic3)),
  PREFERRED_MODEL_IDS.audio.aceStepXlTurbo
);
assert.throws(
  () =>
    musicSelection([
      { id: PREFERRED_MODEL_IDS.audio.qwen3TtsCustomVoice, media: 'audio', workerCount: 50 }
    ]),
  /No compatible audio models currently available/
);

assert.equal(
  selectBackboneModel(models, {
    mediaType: 'image',
    filter: isEditImageModel
  }).modelId,
  'qwen_image_edit_2511_fp8_lightning'
);

assert.throws(
  () => selectBackboneModel(models, { mediaType: 'video', workflows: ['a2v'] }),
  /No compatible video models available for workflows: a2v/
);

assert.deepEqual(getVideoDefaults(PREFERRED_MODEL_IDS.video.t2v), {
  width: 1920,
  height: 1088,
  fps: 24
});
assert.deepEqual(getVideoDefaults(PREFERRED_MODEL_IDS.video.s2v), {
  width: 832,
  height: 480,
  fps: 16
});
assert.deepEqual(getVideoDefaults(PREFERRED_MODEL_IDS.video.seedanceT2v), {
  width: 1920,
  height: 1080,
  fps: 24
});
assert.deepEqual(getVideoDefaults(PREFERRED_MODEL_IDS.video.seedanceMiniT2v), {
  width: 1280,
  height: 720,
  fps: 24
});
// The retired seedance-2-0-fast id can still arrive from models/list; it keeps the 720p cap.
assert.deepEqual(getVideoDefaults('seedance-2-0-fast'), {
  width: 1280,
  height: 720,
  fps: 24
});
// Seedance 2.5 supports 1080p and defaults to that shape.
assert.deepEqual(getVideoDefaults(PREFERRED_MODEL_IDS.video.seedance25T2v), {
  width: 1920,
  height: 1080,
  fps: 24
});
assert.deepEqual(getVideoDefaults(PREFERRED_MODEL_IDS.video.happyhorseT2v), {
  width: 1920,
  height: 1080,
  fps: 24
});
assert.deepEqual(getVideoDefaults(PREFERRED_MODEL_IDS.video.happyhorseI2v), {
  width: 1920,
  height: 1080,
  fps: 24
});
assert.deepEqual(getVideoDefaults(PREFERRED_MODEL_IDS.video.happyhorseR2v), {
  width: 1920,
  height: 1080,
  fps: 24
});
assert.deepEqual(getVideoDefaults(PREFERRED_MODEL_IDS.video.wan3), {
  width: 1920,
  height: 1080,
  fps: 30
});
assert.deepEqual(getVideoDefaults(PREFERRED_MODEL_IDS.video.happywan), {
  width: 1920,
  height: 1080,
  fps: 24
});
assert.deepEqual(getVideoDefaults(PREFERRED_MODEL_IDS.video.happywanPrime), {
  width: 1920,
  height: 1080,
  fps: 24
});
assert.deepEqual(getVideoDefaults(PREFERRED_MODEL_IDS.video.happywanUncensored), {
  width: 1920,
  height: 1080,
  fps: 24
});
assert.deepEqual(getVideoDefaults(PREFERRED_MODEL_IDS.video.happywanPrimeUncensored), {
  width: 1920,
  height: 1080,
  fps: 24
});
for (const modelId of ['happywan', 'happywan-prime', 'happywan-uncensored', 'happywan-prime-uncensored']) {
  assert.equal(isHappywanModel(modelId), true);
  assert.equal(isVideoModel(modelId), true);
  assert.equal(getVideoWorkflowType(modelId), 't2v');
}
for (const alias of ['happywan', 'happy-wan', 'happywan-1.0', 'happywan-video', 'happywan-standard']) {
  assert.equal(resolveHostedToolModelSelector('generate_video', { videoModel: alias }), 'happywan');
  assert.equal(resolveHostedToolModelSelector('animate_photo', { videoModel: alias }), 'happywan');
  assert.equal(resolveHostedToolModelSelector('sound_to_video', { videoModel: alias }), 'happywan');
  assert.equal(resolveHostedToolModelSelector('video_to_video', { videoModel: alias }), 'happywan');
}
for (const alias of ['happywan-prime', 'happy-wan-prime', 'happywan-fast', 'happywan-1.0-prime']) {
  assert.equal(resolveHostedToolModelSelector('generate_video', { videoModel: alias }), 'happywan-prime');
  assert.equal(resolveHostedToolModelSelector('animate_photo', { videoModel: alias }), 'happywan-prime');
  assert.equal(resolveHostedToolModelSelector('sound_to_video', { videoModel: alias }), 'happywan-prime');
  assert.equal(resolveHostedToolModelSelector('video_to_video', { videoModel: alias }), 'happywan-prime');
}
for (const alias of [
  'happywan-uncensored',
  'happy-wan-uncensored',
  'happywan-1.0-uncensored',
  'happywan-spicy',
  'happywan-video-uncensored',
  'happywan-standard-uncensored'
]) {
  assert.equal(resolveHostedToolModelSelector('generate_video', { videoModel: alias }), 'happywan-uncensored');
  assert.equal(resolveHostedToolModelSelector('animate_photo', { videoModel: alias }), 'happywan-uncensored');
  assert.equal(resolveHostedToolModelSelector('sound_to_video', { videoModel: alias }), 'happywan-uncensored');
  assert.equal(resolveHostedToolModelSelector('video_to_video', { videoModel: alias }), 'happywan-uncensored');
}
for (const alias of [
  'happywan-prime-uncensored',
  'happy-wan-prime-uncensored',
  'happywan-fast-uncensored',
  'happywan-turbo-uncensored',
  'happywan-1.0-prime-uncensored',
  'happywan-prime-spicy'
]) {
  assert.equal(resolveHostedToolModelSelector('generate_video', { videoModel: alias }), 'happywan-prime-uncensored');
  assert.equal(resolveHostedToolModelSelector('animate_photo', { videoModel: alias }), 'happywan-prime-uncensored');
  assert.equal(resolveHostedToolModelSelector('sound_to_video', { videoModel: alias }), 'happywan-prime-uncensored');
  assert.equal(resolveHostedToolModelSelector('video_to_video', { videoModel: alias }), 'happywan-prime-uncensored');
}
{
  const happywanPool = [
    { id: 'happywan', media: 'video' },
    { id: 'happywan-prime', media: 'video' },
    { id: 'happywan-uncensored', media: 'video' },
    { id: 'happywan-prime-uncensored', media: 'video' }
  ];
  for (const wf of ['t2v', 'i2v', 'flf2v', 'r2v', 'a2v', 'ia2v', 'v2v']) {
    assert.deepEqual(filterVideoModelsByWorkflow(happywanPool, [wf]), [
      'happywan',
      'happywan-prime',
      'happywan-uncensored',
      'happywan-prime-uncensored'
    ]);
  }
}

assert.equal(PREFERRED_MODEL_IDS.video.pixverseV7, 'pixverse-v7');
// PixVerse V7 has no edit or extend task, so those tools must not offer it.
assert.deepEqual(
  SogniTools.all
    .filter((tool) => tool.function.parameters?.properties?.videoModel?.enum?.includes('pixverse-v7'))
    .map((tool) => tool.function.name)
    .sort(),
  ['animate_photo', 'generate_video', 'sound_to_video', 'video_to_video']
);
assert.deepEqual(getVideoDefaults(PREFERRED_MODEL_IDS.video.pixverseV7), {
  width: 1280,
  height: 720,
  fps: 24
});
assert.equal(isPixverseModel('pixverse-v7'), true);
assert.equal(isPixverseModel('pixverse-v7-pro'), true);
assert.equal(isPixverseModel('happywan'), false);
assert.equal(isVideoModel('pixverse-v7'), true);
assert.equal(isExternalApiVideoModel('pixverse-v7'), true);
assert.equal(getVideoWorkflowType('pixverse-v7'), 't2v');
for (const alias of ['pixverse', 'pixverse-v7', 'pixverse-7', 'pixverse7', 'pixversev7', 'pixverse-video']) {
  assert.equal(resolveHostedToolModelSelector('generate_video', { videoModel: alias }), 'pixverse-v7');
  assert.equal(
    resolveHostedToolModelSelector('generate_video', { videoModel: alias, referenceImageIndices: [0] }),
    'pixverse-v7'
  );
  assert.equal(resolveHostedToolModelSelector('animate_photo', { videoModel: alias }), 'pixverse-v7');
  assert.equal(resolveHostedToolModelSelector('sound_to_video', { videoModel: alias }), 'pixverse-v7');
  assert.equal(resolveHostedToolModelSelector('video_to_video', { videoModel: alias }), 'pixverse-v7');
}
{
  const pixversePool = [{ id: 'pixverse-v7', media: 'video', workerCount: 999 }];
  for (const wf of ['t2v', 'i2v', 'r2v', 'a2v', 'ia2v', 'v2v']) {
    assert.deepEqual(filterVideoModelsByWorkflow(pixversePool, [wf]), ['pixverse-v7']);
  }
  assert.deepEqual(filterVideoModelsByWorkflow(pixversePool, ['flf2v']), []);
  // Existing default video models must remain unchanged when PixVerse is in the pool.
  const withPixverse = [...models, ...pixversePool];
  assert.equal(
    selectBackboneModel(withPixverse, {
      mediaType: 'video',
      workflows: ['t2v'],
      preferredModelIds: [PREFERRED_MODEL_IDS.video.t2v]
    }).modelId,
    PREFERRED_MODEL_IDS.video.t2v
  );
  assert.equal(
    selectBackboneModel(withPixverse, {
      mediaType: 'video',
      requestedModel: 'pixverse-v7',
      workflows: ['t2v'],
      preferredModelIds: [PREFERRED_MODEL_IDS.video.t2v]
    }).modelId,
    'pixverse-v7'
  );
}

for (const [unknown, predicate] of [
  ['ltx26-22b-int8_t2v_distilled', isLtx2Model],
  ['wan_v3.0-14b-fp8_t2v_lightx2v', isWanModel],
  ['seedance-3-0', isSeedanceModel],
  ['happyhorse-2.0-t2v', isHappyhorseModel],
  ['minimax-h3-v4-t2v', isMinimaxH3Model]
]) {
  assert.equal(predicate(unknown), false, `${unknown} must not inherit a current family contract`);
  assert.equal(isVideoModel(unknown), false, `${unknown} must not be classified as a registered video model`);
  assert.equal(getVideoWorkflowType(unknown), null, `${unknown} must not inherit a workflow`);
}
assert.deepEqual(getVideoDefaults('minimax-h3-v4-t2v'), {
  width: 848,
  height: 480,
  fps: 16
});

// HappyHorse encodes the workflow in the model id (hyphenated suffixes).
assert.equal(getVideoWorkflowType(PREFERRED_MODEL_IDS.video.happyhorseT2v), 't2v');
assert.equal(getVideoWorkflowType(PREFERRED_MODEL_IDS.video.happyhorseI2v), 'i2v');
assert.equal(getVideoWorkflowType(PREFERRED_MODEL_IDS.video.happyhorseR2v), 'r2v');

const minimaxH3ModelIds = {
  t2v: 'minimax-h3-fl2va-fp8_t2v',
  i2v: 'minimax-h3-fl2va-fp8_i2v',
  flf2v: 'minimax-h3-fl2va-fp8_flf2v',
  // Separate Ref2VA checkpoint. The 'ref2va' segment must not be mistaken for a
  // workflow suffix, exactly like the 'fl2va' segment on the other three.
  r2v: 'minimax-h3-ref2va-fp8_r2v'
};
const minimaxH3TurboModelIds = {
  t2v: 'minimax-h3-fl2va-fp8_t2v_turbo',
  i2v: 'minimax-h3-fl2va-fp8_i2v_turbo',
  flf2v: 'minimax-h3-fl2va-fp8_flf2v_turbo',
  r2v: 'minimax-h3-ref2va-fp8_r2v_turbo'
};
const minimaxH3FastVideoModelIds = {
  t2v: 'minimax-h3-fastvideo-int8_t2v_turbo',
  i2v: 'minimax-h3-fastvideo-int8_i2v_turbo',
  flf2v: 'minimax-h3-fastvideo-int8_flf2v_turbo'
};
const minimaxH3TwoStageModelIds = {
  t2v: 'minimax-h3-fastvideo-int8_t2v_turbo_2stage',
  i2v: 'minimax-h3-fastvideo-int8_i2v_turbo_2stage',
  flf2v: 'minimax-h3-fastvideo-int8_flf2v_turbo_2stage'
};
// MiniMax H3 FastH3 audio guide: [base id, two-stage id] per workflow.
const minimaxH3AudioGuideModelIds = {
  ia2v: ['minimax-h3-fastvideo-int8_ia2v_turbo', 'minimax-h3-fastvideo-int8_ia2v_turbo_2stage'],
  flfa2v: [
    'minimax-h3-fastvideo-int8_flfa2v_turbo',
    'minimax-h3-fastvideo-int8_flfa2v_turbo_2stage'
  ],
  a2v: ['minimax-h3-fastvideo-int8_a2v_turbo', 'minimax-h3-fastvideo-int8_a2v_turbo_2stage']
};
const minimaxH3FastVideoIa2vModelId = minimaxH3AudioGuideModelIds.ia2v[0];
const minimaxH3BalancedModelIds = {
  t2v: 'minimax-h3-fl2va-fp8_t2v_balanced',
  i2v: 'minimax-h3-fl2va-fp8_i2v_balanced',
  flf2v: 'minimax-h3-fl2va-fp8_flf2v_balanced',
  r2v: 'minimax-h3-ref2va-fp8_r2v_balanced'
};
const generateVideoModelSchema =
  sdkHostedToolsByName.get('generate_video').function.parameters.properties.videoModel;
const animatePhotoModelSchema =
  sdkHostedToolsByName.get('animate_photo').function.parameters.properties.videoModel;
const generateVideoLoraSchema =
  sdkHostedToolsByName.get('generate_video').function.parameters.properties.loras;
const animatePhotoLoraSchema =
  sdkHostedToolsByName.get('animate_photo').function.parameters.properties.loras;
for (const selector of ['minimax-h3-turbo', 'minimax-h3-t2v-turbo', 'minimax-h3-r2v-turbo']) {
  assert.ok(generateVideoModelSchema.enum.includes(selector));
}
for (const selector of ['minimax-h3-fasth3-turbo', 'minimax-h3-fasth3-t2v-turbo']) {
  assert.ok(generateVideoModelSchema.enum.includes(selector));
}
for (const selector of ['minimax-h3-i2v-turbo', 'minimax-h3-flf2v-turbo']) {
  assert.ok(animatePhotoModelSchema.enum.includes(selector));
}
for (const selector of [
  'minimax-h3-fasth3-i2v-turbo',
  'minimax-h3-fasth3-flf2v-turbo'
]) {
  assert.ok(animatePhotoModelSchema.enum.includes(selector));
}
for (const selector of ['minimax-h3-fasth3-turbo-2stage', 'minimax-h3-fasth3-t2v-turbo-2stage']) {
  assert.ok(generateVideoModelSchema.enum.includes(selector));
  assert.ok(generateVideoLoraSchema.description.includes(`"${selector}"`));
}
for (const selector of [
  'minimax-h3-fasth3-i2v-turbo-2stage',
  'minimax-h3-fasth3-flf2v-turbo-2stage'
]) {
  assert.ok(animatePhotoModelSchema.enum.includes(selector));
  assert.ok(animatePhotoLoraSchema.description.includes(`"${selector}"`));
}
// Two-stage output is a model id: no hosted tool offers the retired outputScale argument.
for (const toolName of ['generate_video', 'animate_photo']) {
  const properties = sdkHostedToolsByName.get(toolName).function.parameters.properties;
  assert.equal('outputScale' in properties, false, `${toolName} must not offer outputScale`);
}
for (const schema of [generateVideoModelSchema, animatePhotoModelSchema]) {
  assert.match(schema.description, /FastH3 Two-Stage/);
  // targetResolution names the delivered class: 544, 768 and 384 px canvases.
  assert.match(schema.description, /960x544 delivers 1920x1088/);
  assert.match(schema.description, /1344x768 delivers 2688x1536/);
  assert.match(schema.description, /672x384 delivers 1344x768/);
}
assert.doesNotMatch(generateVideoModelSchema.description, /FastH3 has no R2V mode/);
assert.doesNotMatch(animatePhotoModelSchema.description, /FastH3 has no R2V mode/);
assert.match(generateVideoModelSchema.description, /FastVideo VSA four-step FastH3/);
assert.match(generateVideoModelSchema.description, /Existing "minimax-h3-turbo" selectors remain LightX2V Turbo/);
for (const selector of [
  'minimax-h3-balanced',
  'minimax-h3-t2v-balanced',
  'minimax-h3-r2v-balanced'
]) {
  assert.ok(generateVideoModelSchema.enum.includes(selector));
}
for (const selector of ['minimax-h3-i2v-balanced', 'minimax-h3-flf2v-balanced']) {
  assert.ok(animatePhotoModelSchema.enum.includes(selector));
}
assert.match(generateVideoModelSchema.description, /LightX2V 8-step 768p accelerator/);
assert.match(
  generateVideoModelSchema.description,
  /https:\/\/huggingface\.co\/lightx2v\/Minimax-h3-Turbo\/tree\//
);
assert.match(generateVideoModelSchema.description, /Larry v4 step-600 EMA/);
assert.match(
  generateVideoModelSchema.description,
  /https:\/\/huggingface\.co\/larryvrh\/MiniMax-H3-Turbo-Lora\/tree\//
);
assert.match(generateVideoLoraSchema.description, /"minimax-h3-r2v-balanced"/);
assert.match(animatePhotoLoraSchema.description, /"minimax-h3-flf2v-balanced"/);
assert.deepEqual(
  validateHostedToolArguments(SogniTools.all, 'generate_video', {
    prompt: 'A synchronized cinematic scene.',
    videoModel: 'minimax-h3-balanced'
  }),
  { ok: true, errors: [] }
);
assert.match(
  generateVideoModelSchema.description,
  /at least one visual reference(?: \(image or video\))? is required/i
);
assert.doesNotMatch(
  generateVideoModelSchema.description,
  /At least one reference image is required/
);
assert.ok(Object.values(minimaxH3ModelIds).every(isMinimaxH3Model));
assert.ok(Object.values(minimaxH3TurboModelIds).every(isMinimaxH3TurboModel));
assert.ok(Object.values(minimaxH3FastVideoModelIds).every(isMinimaxH3Model));
assert.ok(Object.values(minimaxH3FastVideoModelIds).every(isMinimaxH3TurboModel));
assert.ok(Object.values(minimaxH3TwoStageModelIds).every(isMinimaxH3Model));
assert.ok(Object.values(minimaxH3TwoStageModelIds).every(isVideoModel));
assert.ok(Object.values(minimaxH3TwoStageModelIds).every(isMinimaxH3TurboModel));
assert.equal(isMinimaxH3TurboModel('minimax-h3-fl2va-fp8_t2v_turbo_2stage'), false);
assert.equal(isMinimaxH3TurboModel('minimax-h3-fastvideo-int8_r2v_turbo_2stage'), false);
// Two-stage reference-to-video: the Standard or Balanced R2V request on its own
// id, delivered at 2x. Never Turbo; Balanced keeps its tier; both are r2v.
const minimaxH3TwoStageR2vModelIds = {
  standard: 'minimax-h3-ref2va-fp8_r2v_2stage',
  balanced: 'minimax-h3-ref2va-fp8_r2v_balanced_2stage'
};
assert.ok(Object.values(minimaxH3TwoStageR2vModelIds).every(isMinimaxH3Model));
assert.ok(Object.values(minimaxH3TwoStageR2vModelIds).every(isVideoModel));
assert.ok(Object.values(minimaxH3TwoStageR2vModelIds).every((id) => !isMinimaxH3TurboModel(id)));
assert.equal(isMinimaxH3BalancedModel(minimaxH3TwoStageR2vModelIds.standard), false);
assert.equal(isMinimaxH3BalancedModel(minimaxH3TwoStageR2vModelIds.balanced), true);
assert.ok(Object.values(minimaxH3TwoStageR2vModelIds).every((id) => getVideoWorkflowType(id) === 'r2v'));
for (const id of Object.values(minimaxH3TwoStageR2vModelIds)) {
  assert.deepEqual(getVideoDefaults(id), { width: 1344, height: 768, fps: 24 });
}
assert.equal(PREFERRED_MODEL_IDS.video.minimaxH3TwoStageR2v, minimaxH3TwoStageR2vModelIds.standard);
assert.equal(PREFERRED_MODEL_IDS.video.minimaxH3BalancedTwoStageR2v, minimaxH3TwoStageR2vModelIds.balanced);
for (const [selector, expected] of [
  ['minimax-h3-r2v-2stage', minimaxH3TwoStageR2vModelIds.standard],
  ['minimax-h3-r2v-balanced-2stage', minimaxH3TwoStageR2vModelIds.balanced]
]) {
  assert.ok(generateVideoModelSchema.enum.includes(selector), `${selector} is a hosted generate_video selector`);
  assert.equal(resolveHostedToolModelSelector('generate_video', { videoModel: selector }), expected);
  assert.equal(
    resolveHostedToolModelSelector('generate_video', { videoModel: selector, referenceImageIndices: [0] }),
    expected
  );
}
assert.match(generateVideoLoraSchema.description, /"minimax-h3-r2v-2stage"/);
assert.match(generateVideoLoraSchema.description, /"minimax-h3-r2v-balanced-2stage"/);
// FastH3 Reference (FastVideo's FastH3 Omni): the FastH3 tier's own r2v
// checkpoint and its two-stage id. The ids end in _turbo but run 8 steps, so
// neither is a 4-step Turbo id nor a Balanced one.
const minimaxH3FastH3R2vModelIds = {
  oneStage: 'minimax-h3-fastvideo-omni-int8_r2v_turbo',
  twoStage: 'minimax-h3-fastvideo-omni-int8_r2v_turbo_2stage'
};
for (const id of Object.values(minimaxH3FastH3R2vModelIds)) {
  assert.equal(isVideoModel(id), true, id);
  assert.equal(isMinimaxH3Model(id), true, id);
  assert.equal(isMinimaxH3ReferenceModel(id), true, id);
  assert.equal(isMinimaxH3FastH3ReferenceModel(id), true, id);
  assert.equal(isMinimaxH3TurboModel(id), false, id);
  assert.equal(isMinimaxH3BalancedModel(id), false, id);
  assert.equal(getVideoWorkflowType(id), 'r2v', id);
  assert.deepEqual(getVideoAssetRequirements(id), MINIMAX_H3_R2V_ASSETS, id);
  assert.deepEqual(getVideoDefaults(id), { width: 1344, height: 768, fps: 24 }, id);
}
assert.equal(isMinimaxH3FastH3ReferenceModel('minimax-h3-fastvideo-int8_i2v_turbo'), false);
assert.equal(isMinimaxH3FastH3ReferenceModel('minimax-h3-ref2va-fp8_r2v_turbo'), false);
assert.equal(PREFERRED_MODEL_IDS.video.minimaxH3FastH3TurboR2v, minimaxH3FastH3R2vModelIds.oneStage);
assert.equal(PREFERRED_MODEL_IDS.video.minimaxH3FastH3TwoStageR2v, minimaxH3FastH3R2vModelIds.twoStage);
for (const [selector, expected] of [
  ['minimax-h3-fasth3-r2v-turbo', minimaxH3FastH3R2vModelIds.oneStage],
  ['minimax-h3-fasth3-r2v-turbo-2stage', minimaxH3FastH3R2vModelIds.twoStage]
]) {
  assert.ok(generateVideoModelSchema.enum.includes(selector), `${selector} is a hosted generate_video selector`);
  assert.match(generateVideoLoraSchema.description, new RegExp(`"${selector}"`));
  assert.equal(resolveHostedToolModelSelector('generate_video', { videoModel: selector }), expected);
  assert.equal(
    resolveHostedToolModelSelector('generate_video', { videoModel: selector, referenceImageIndices: [0] }),
    expected
  );
}
assert.match(generateVideoModelSchema.description, /MiniMax H3 FastH3 Reference/);
assert.ok(Object.values(minimaxH3BalancedModelIds).every(isMinimaxH3Model));
assert.ok(Object.values(minimaxH3BalancedModelIds).every(isMinimaxH3BalancedModel));
assert.equal(isMinimaxH3TurboModel(minimaxH3ModelIds.t2v), false);
assert.equal(isMinimaxH3BalancedModel(minimaxH3ModelIds.t2v), false);
assert.equal(isMinimaxH3BalancedModel(minimaxH3TurboModelIds.t2v), false);
assert.equal(getVideoWorkflowType(minimaxH3ModelIds.t2v), 't2v');
assert.equal(getVideoWorkflowType(minimaxH3ModelIds.i2v), 'i2v');
assert.equal(getVideoWorkflowType(minimaxH3ModelIds.flf2v), 'flf2v');
assert.equal(getVideoWorkflowType(minimaxH3ModelIds.r2v), 'r2v');
assert.equal(getVideoWorkflowType(minimaxH3TurboModelIds.t2v), 't2v');
assert.equal(getVideoWorkflowType(minimaxH3TurboModelIds.i2v), 'i2v');
assert.equal(getVideoWorkflowType(minimaxH3TurboModelIds.flf2v), 'flf2v');
assert.equal(getVideoWorkflowType(minimaxH3TurboModelIds.r2v), 'r2v');
assert.equal(getVideoWorkflowType(minimaxH3FastVideoModelIds.t2v), 't2v');
assert.equal(getVideoWorkflowType(minimaxH3FastVideoModelIds.i2v), 'i2v');
assert.equal(getVideoWorkflowType(minimaxH3FastVideoModelIds.flf2v), 'flf2v');
assert.equal(getVideoWorkflowType(minimaxH3TwoStageModelIds.t2v), 't2v');
assert.equal(getVideoWorkflowType(minimaxH3TwoStageModelIds.i2v), 'i2v');
assert.equal(getVideoWorkflowType(minimaxH3TwoStageModelIds.flf2v), 'flf2v');
assert.equal(getVideoWorkflowType(minimaxH3BalancedModelIds.t2v), 't2v');
assert.equal(getVideoWorkflowType(minimaxH3BalancedModelIds.i2v), 'i2v');
assert.equal(getVideoWorkflowType(minimaxH3BalancedModelIds.flf2v), 'flf2v');
assert.equal(getVideoWorkflowType(minimaxH3BalancedModelIds.r2v), 'r2v');
assert.deepEqual(getVideoDefaults(minimaxH3ModelIds.r2v), {
  width: 1344,
  height: 768,
  fps: 24
});
assert.equal(PREFERRED_MODEL_IDS.video.minimaxH3T2v, minimaxH3ModelIds.t2v);
assert.equal(PREFERRED_MODEL_IDS.video.minimaxH3I2v, minimaxH3ModelIds.i2v);
assert.equal(PREFERRED_MODEL_IDS.video.minimaxH3Flf2v, minimaxH3ModelIds.flf2v);
assert.equal(PREFERRED_MODEL_IDS.video.minimaxH3TurboT2v, minimaxH3TurboModelIds.t2v);
assert.equal(PREFERRED_MODEL_IDS.video.minimaxH3TurboI2v, minimaxH3TurboModelIds.i2v);
assert.equal(PREFERRED_MODEL_IDS.video.minimaxH3TurboFlf2v, minimaxH3TurboModelIds.flf2v);
assert.equal(PREFERRED_MODEL_IDS.video.minimaxH3TurboR2v, minimaxH3TurboModelIds.r2v);
assert.equal(PREFERRED_MODEL_IDS.video.minimaxH3FastH3TurboT2v, minimaxH3FastVideoModelIds.t2v);
assert.equal(PREFERRED_MODEL_IDS.video.minimaxH3FastH3TurboI2v, minimaxH3FastVideoModelIds.i2v);
assert.equal(PREFERRED_MODEL_IDS.video.minimaxH3FastH3TurboFlf2v, minimaxH3FastVideoModelIds.flf2v);
assert.equal(PREFERRED_MODEL_IDS.video.minimaxH3FastH3TwoStageT2v, minimaxH3TwoStageModelIds.t2v);
assert.equal(PREFERRED_MODEL_IDS.video.minimaxH3FastH3TwoStageI2v, minimaxH3TwoStageModelIds.i2v);
assert.equal(
  PREFERRED_MODEL_IDS.video.minimaxH3FastH3TwoStageFlf2v,
  minimaxH3TwoStageModelIds.flf2v
);
for (const [workflow, key] of [
  ['ia2v', 'Ia2v'],
  ['flfa2v', 'Flfa2v'],
  ['a2v', 'A2v']
]) {
  const [baseId, twoStageId] = minimaxH3AudioGuideModelIds[workflow];
  assert.equal(PREFERRED_MODEL_IDS.video[`minimaxH3FastH3Turbo${key}`], baseId);
  assert.equal(PREFERRED_MODEL_IDS.video[`minimaxH3FastH3TwoStage${key}`], twoStageId);
  for (const modelId of [baseId, twoStageId]) {
    assert.equal(isVideoModel(modelId), true, modelId);
    assert.equal(isMinimaxH3Model(modelId), true, modelId);
    assert.equal(isMinimaxH3TurboModel(modelId), true, modelId);
    assert.equal(isMinimaxH3BalancedModel(modelId), false, modelId);
    assert.equal(getVideoWorkflowType(modelId), workflow, modelId);
    assert.deepEqual(getVideoAssetRequirements(modelId), VIDEO_WORKFLOW_ASSETS[workflow]);
    assert.deepEqual(getVideoDefaults(modelId), { width: 1344, height: 768, fps: 24 });
  }
  // Only the FastH3 checkpoint has audio-guide graphs; the FL2VA spelling is not a model.
  const fl2vaSpelling = baseId.replace('fastvideo-int8', 'fl2va-fp8');
  assert.equal(isMinimaxH3Model(fl2vaSpelling), false);
  assert.equal(isMinimaxH3TurboModel(fl2vaSpelling), false);
}
assert.deepEqual(VIDEO_WORKFLOW_ASSETS.flfa2v, {
  referenceImage: 'required',
  referenceImageEnd: 'required',
  referenceAudio: 'required',
  referenceAudioIdentity: 'forbidden',
  referenceVideo: 'forbidden',
  referenceMask: 'forbidden'
});
{
  const pool = [
    ...Object.values(minimaxH3AudioGuideModelIds).flat(),
    ...Object.values(minimaxH3FastVideoModelIds),
    ...Object.values(minimaxH3TwoStageModelIds),
    PREFERRED_MODEL_IDS.video.ia2v,
    PREFERRED_MODEL_IDS.video.a2v
  ].map((id) => ({ id, media: 'video' }));
  assert.deepEqual(filterVideoModelsByWorkflow(pool, ['ia2v']), [
    ...minimaxH3AudioGuideModelIds.ia2v,
    PREFERRED_MODEL_IDS.video.ia2v
  ]);
  assert.deepEqual(filterVideoModelsByWorkflow(pool, ['flfa2v']), minimaxH3AudioGuideModelIds.flfa2v);
  assert.deepEqual(filterVideoModelsByWorkflow(pool, ['a2v']), [
    ...minimaxH3AudioGuideModelIds.a2v,
    PREFERRED_MODEL_IDS.video.a2v
  ]);
  assert.deepEqual(filterVideoModelsByWorkflow(pool, ['flf2v']), [
    minimaxH3FastVideoModelIds.flf2v,
    minimaxH3TwoStageModelIds.flf2v
  ]);
}
assert.equal(PREFERRED_MODEL_IDS.video.minimaxH3BalancedT2v, minimaxH3BalancedModelIds.t2v);
assert.equal(PREFERRED_MODEL_IDS.video.minimaxH3BalancedI2v, minimaxH3BalancedModelIds.i2v);
assert.equal(PREFERRED_MODEL_IDS.video.minimaxH3BalancedFlf2v, minimaxH3BalancedModelIds.flf2v);
assert.equal(PREFERRED_MODEL_IDS.video.minimaxH3BalancedR2v, minimaxH3BalancedModelIds.r2v);
assert.equal(calculateVideoFrames(minimaxH3ModelIds.t2v, 5, 24, 125), 141);
assert.equal(calculateVideoFrames(minimaxH3ModelIds.t2v, 5, 24, undefined, 125), 124);
assert.throws(
  () => calculateVideoFrames(minimaxH3ModelIds.t2v, 5, 24, 125, 130),
  /No valid MiniMax H3 frame count exists/
);
assert.equal(
  resolveHostedToolModelSelector('generate_video', { videoModel: 'minimax-h3-t2v' }),
  minimaxH3ModelIds.t2v
);
assert.equal(
  resolveHostedToolModelSelector('generate_video', { videoModel: 'minimax-h3-turbo' }),
  minimaxH3TurboModelIds.t2v
);
assert.equal(
  resolveHostedToolModelSelector('generate_video', { videoModel: 'minimax-h3-fasth3-turbo' }),
  minimaxH3FastVideoModelIds.t2v
);
assert.equal(
  resolveHostedToolModelSelector('generate_video', {
    videoModel: 'minimax-h3-fasth3-turbo',
    referenceImageIndices: [0]
  }),
  minimaxH3FastVideoModelIds.i2v
);
assert.equal(
  resolveHostedToolModelSelector('generate_video', {
    videoModel: 'minimax-h3-turbo',
    referenceImageIndices: [0]
  }),
  minimaxH3TurboModelIds.i2v
);
for (const selector of ['minimax-h3-fasth3-turbo-2stage', 'minimax-h3-fasth3-t2v-turbo-2stage']) {
  assert.equal(
    resolveHostedToolModelSelector('generate_video', { videoModel: selector }),
    minimaxH3TwoStageModelIds.t2v
  );
}
assert.equal(
  resolveHostedToolModelSelector('generate_video', {
    videoModel: 'minimax-h3-fasth3-turbo-2stage',
    referenceImageIndices: [0]
  }),
  minimaxH3TwoStageModelIds.i2v
);
for (const [selector, modelId] of [
  ['minimax-h3-fasth3-turbo-2stage', minimaxH3TwoStageModelIds.i2v],
  ['minimax-h3-fasth3-i2v-turbo-2stage', minimaxH3TwoStageModelIds.i2v],
  ['minimax-h3-fasth3-flf2v-turbo-2stage', minimaxH3TwoStageModelIds.flf2v]
]) {
  assert.equal(resolveHostedToolModelSelector('animate_photo', { videoModel: selector }), modelId);
}
assert.deepEqual(
  validateHostedToolArguments(SogniTools.all, 'generate_video', {
    prompt: 'A synchronized cinematic scene.',
    videoModel: 'minimax-h3-fasth3-t2v-turbo-2stage'
  }),
  { ok: true, errors: [] }
);
assert.equal(
  resolveHostedToolModelSelector('generate_video', { videoModel: 'minimax-h3-r2v-turbo' }),
  minimaxH3TurboModelIds.r2v
);
assert.equal(
  resolveHostedToolModelSelector('generate_video', { videoModel: 'minimax-h3-balanced' }),
  minimaxH3BalancedModelIds.t2v
);
assert.equal(
  resolveHostedToolModelSelector('generate_video', {
    videoModel: 'minimax-h3-balanced',
    referenceImageIndices: [0]
  }),
  minimaxH3BalancedModelIds.i2v
);
assert.equal(
  resolveHostedToolModelSelector('generate_video', { videoModel: 'minimax-h3-r2v-balanced' }),
  minimaxH3BalancedModelIds.r2v
);
assert.deepEqual(getVideoDefaults(minimaxH3BalancedModelIds.r2v), {
  width: 1344,
  height: 768,
  fps: 24
});
assert.deepEqual(getVideoDefaults(minimaxH3TurboModelIds.r2v), {
  width: 960,
  height: 544,
  fps: 24
});
assert.equal(
  resolveHostedToolModelSelector('animate_photo', {
    videoModel: 'minimax-h3-flf2v-turbo'
  }),
  minimaxH3TurboModelIds.flf2v
);
assert.equal(
  resolveHostedToolModelSelector('animate_photo', {
    videoModel: 'minimax-h3-fasth3-flf2v-turbo'
  }),
  minimaxH3FastVideoModelIds.flf2v
);
assert.equal(
  resolveHostedToolModelSelector('animate_photo', {
    videoModel: 'minimax-h3-flf2v-balanced'
  }),
  minimaxH3BalancedModelIds.flf2v
);
assert.deepEqual(getVideoDefaults(minimaxH3ModelIds.t2v), { width: 1344, height: 768, fps: 24 });
assert.equal(calculateVideoFrames(minimaxH3ModelIds.t2v, 5, 60), 124);
assert.equal(calculateVideoFrames(minimaxH3ModelIds.t2v, 8, 60), 192);
assert.equal(calculateVideoFrames(minimaxH3ModelIds.t2v, 10, 60), 243);
assert.equal(calculateVideoFrames(minimaxH3ModelIds.t2v, 15, 60), 362);
assert.deepEqual(VIDEO_WORKFLOW_ASSETS.flf2v, {
  referenceImage: 'required',
  referenceImageEnd: 'required',
  referenceAudio: 'forbidden',
  referenceAudioIdentity: 'forbidden',
  referenceVideo: 'forbidden',
  referenceMask: 'forbidden'
});
assert.deepEqual(MINIMAX_H3_I2V_ASSETS, {
  referenceImage: 'optional',
  referenceImageEnd: 'optional',
  referenceAudio: 'forbidden',
  referenceAudioIdentity: 'forbidden',
  referenceVideo: 'forbidden',
  referenceMask: 'forbidden'
});
assert.deepEqual(getVideoAssetRequirements(minimaxH3ModelIds.i2v), MINIMAX_H3_I2V_ASSETS);
assert.deepEqual(getVideoAssetRequirements(minimaxH3TurboModelIds.i2v), MINIMAX_H3_I2V_ASSETS);
assert.deepEqual(getVideoAssetRequirements(minimaxH3BalancedModelIds.i2v), MINIMAX_H3_I2V_ASSETS);

// r2v is shared by two model families with different asset rules, so the
// requirements must be resolved per model id, not per workflow type.
assert.deepEqual(getVideoAssetRequirements(PREFERRED_MODEL_IDS.video.happyhorseR2v), {
  referenceImage: 'optional',
  referenceImageEnd: 'forbidden',
  referenceAudio: 'forbidden',
  referenceAudioIdentity: 'forbidden',
  referenceVideo: 'forbidden',
  referenceMask: 'forbidden'
});
// MiniMax H3 r2v has no frame anchors: referenceImage is only an alias for
// reference 1 (hence 'optional' - contextImages or referenceImageUrls can
// supply it), there is no closing frame, and reference video/audio are ordinary
// references rather than drivers.
assert.deepEqual(getVideoAssetRequirements(minimaxH3ModelIds.r2v), {
  referenceImage: 'optional',
  referenceImageEnd: 'forbidden',
  referenceAudio: 'optional',
  referenceAudioIdentity: 'forbidden',
  referenceVideo: 'optional',
  referenceMask: 'forbidden'
});
assert.deepEqual(getVideoAssetRequirements(minimaxH3ModelIds.r2v), MINIMAX_H3_R2V_ASSETS);
assert.deepEqual(getVideoAssetRequirements(minimaxH3ModelIds.flf2v), VIDEO_WORKFLOW_ASSETS.flf2v);
assert.equal(getVideoAssetRequirements('not-a-video-model'), null);

const minimaxH3Options = {
  type: 'video',
  steps: { min: 20, max: 20, step: 1, default: 20 },
  guidance: { min: 1, max: 1, step: 1, default: 1 },
  fps: { allowed: [24], default: 24 },
  sampler: { allowed: ['res_multistep'], default: 'res_multistep' },
  scheduler: { allowed: ['simple'], default: 'simple' }
};
const minimaxH3Params = {
  type: 'video',
  modelId: minimaxH3ModelIds.t2v,
  numberOfMedia: 1,
  positivePrompt: 'A continuous cinematic shot with synchronized location sound.',
  duration: 10,
  width: 1344,
  height: 768,
  steps: 20,
  guidance: 1,
  sampler: 'res_multistep',
  scheduler: 'simple'
};
const minimaxH3Request = createJobRequestMessage(
  'h3-test',
  { ...minimaxH3Params, generateAudio: false },
  minimaxH3Options
);
assert.equal(minimaxH3Request.keyFrames[0].fps, 24);
assert.equal(minimaxH3Request.keyFrames[0].frames, 243);
assert.equal(minimaxH3Request.keyFrames[0].width, 1344);
assert.equal(minimaxH3Request.keyFrames[0].height, 768);
assert.equal('negativePrompt' in minimaxH3Request.keyFrames[0], false);
assert.equal(minimaxH3Request.keyFrames[0].generateAudio, false);
const minimaxH3TurboOptions = {
  ...minimaxH3Options,
  steps: { min: 4, max: 4, step: 1, default: 4 },
  sampler: { allowed: [], default: 'er_sde' }
};
const minimaxH3TurboRequest = createJobRequestMessage(
  'h3-turbo-test',
  {
    ...minimaxH3Params,
    modelId: minimaxH3TurboModelIds.t2v,
    steps: 4,
    sampler: undefined
  },
  minimaxH3TurboOptions
);
assert.equal(minimaxH3TurboRequest.keyFrames[0].steps, 4);
assert.equal(minimaxH3TurboRequest.keyFrames[0].comfySampler, null);
const minimaxH3FastVideoRequest = createJobRequestMessage(
  'h3-fastvideo-test',
  {
    ...minimaxH3Params,
    modelId: minimaxH3FastVideoModelIds.t2v,
    steps: 4,
    sampler: undefined
  },
  minimaxH3TurboOptions
);
assert.equal(minimaxH3FastVideoRequest.keyFrames[0].steps, 4);
assert.equal(minimaxH3FastVideoRequest.keyFrames[0].comfySampler, null);
const minimaxH3BalancedOptions = {
  ...minimaxH3Options,
  steps: { min: 8, max: 8, step: 1, default: 8 },
  sampler: { allowed: ['euler'], default: 'euler' }
};
const minimaxH3BalancedRequest = createJobRequestMessage(
  'h3-balanced-test',
  {
    ...minimaxH3Params,
    modelId: minimaxH3BalancedModelIds.t2v,
    steps: 8,
    sampler: 'euler'
  },
  minimaxH3BalancedOptions
);
assert.equal(minimaxH3BalancedRequest.keyFrames[0].steps, 8);
assert.equal(minimaxH3BalancedRequest.keyFrames[0].comfySampler, 'euler');

for (const [label, modelId, steps, options] of [
  ['standard', minimaxH3ModelIds.i2v, 20, minimaxH3Options],
  ['balanced', minimaxH3BalancedModelIds.i2v, 8, minimaxH3BalancedOptions],
  ['turbo', minimaxH3TurboModelIds.i2v, 4, minimaxH3TurboOptions]
]) {
  const sampler = options.sampler.allowed.includes(options.sampler.default)
    ? options.sampler.default
    : undefined;
  const baseParams = { ...minimaxH3Params, modelId, steps, sampler };
  const firstOnly = createJobRequestMessage(
    `h3-${label}-i2v-first`,
    { ...baseParams, referenceImage: true },
    options
  );
  assert.equal(firstOnly.keyFrames[0].hasReferenceImage, true);
  assert.equal('hasReferenceImageEnd' in firstOnly.keyFrames[0], false);

  const endOnly = createJobRequestMessage(
    `h3-${label}-i2v-end`,
    { ...baseParams, referenceImageEnd: true },
    options
  );
  assert.equal('hasReferenceImage' in endOnly.keyFrames[0], false);
  assert.equal(endOnly.keyFrames[0].hasReferenceImageEnd, true);

  const both = createJobRequestMessage(
    `h3-${label}-i2v-both`,
    { ...baseParams, referenceImage: true, referenceImageEnd: true },
    options
  );
  assert.equal(both.keyFrames[0].hasReferenceImage, true);
  assert.equal(both.keyFrames[0].hasReferenceImageEnd, true);

  assert.throws(
    () => createJobRequestMessage(`h3-${label}-i2v-no-frame`, baseParams, options),
    /i2v workflow requires at least one of referenceImage or referenceImageEnd/
  );
}
assert.throws(
  () =>
    createJobRequestMessage(
      'h3-turbo-bad-steps',
      { ...minimaxH3Params, modelId: minimaxH3TurboModelIds.t2v, steps: 20 },
      minimaxH3TurboOptions
    ),
  /MiniMax H3 Turbo steps are fixed at 4/
);
assert.throws(
  () =>
    createJobRequestMessage(
      'h3-balanced-bad-steps',
      { ...minimaxH3Params, modelId: minimaxH3BalancedModelIds.t2v, steps: 20 },
      minimaxH3BalancedOptions
    ),
  /MiniMax H3 Balanced steps are fixed at 8/
);
// The numbered context-image slots belong to r2v alone: an FL2VA request must
// carry no hasContextImage flags at all, not even false ones.
assert.deepEqual(
  Object.keys(minimaxH3Request.keyFrames[0]).filter((key) => key.startsWith('hasContextImage')),
  []
);
assert.throws(
  () => createJobRequestMessage('h3-bad-fps', { ...minimaxH3Params, fps: 25 }, minimaxH3Options),
  /MiniMax H3 fps is fixed at 24/
);
assert.throws(
  () =>
    createJobRequestMessage(
      'h3-bad-negative',
      { ...minimaxH3Params, negativePrompt: 'blurry' },
      minimaxH3Options
    ),
  /MiniMax H3 has no negative-prompt input/
);
assert.throws(
  () =>
    createJobRequestMessage(
      'h3-missing-end',
      {
        ...minimaxH3Params,
        modelId: minimaxH3ModelIds.flf2v,
        referenceImage: true
      },
      minimaxH3Options
    ),
  /flf2v workflow requires referenceImageEnd/
);
assert.throws(
  () =>
    createJobRequestMessage(
      'h3-missing-start',
      {
        ...minimaxH3Params,
        modelId: minimaxH3ModelIds.flf2v,
        referenceImageEnd: true
      },
      minimaxH3Options
    ),
  /flf2v workflow requires referenceImage/
);
const minimaxH3R2vParams = { ...minimaxH3Params, modelId: minimaxH3ModelIds.r2v };
const minimaxH3R2vTurboParams = {
  ...minimaxH3Params,
  modelId: minimaxH3TurboModelIds.r2v,
  steps: 4,
  width: 960,
  height: 544
};
const minimaxH3R2vBalancedParams = {
  ...minimaxH3Params,
  modelId: minimaxH3BalancedModelIds.r2v,
  steps: 8,
  sampler: 'euler'
};
assert.throws(
  () => createJobRequestMessage('h3-r2v-no-reference', minimaxH3R2vParams, minimaxH3Options),
  /MiniMax H3 r2v needs at least one uploaded visual reference/
);
// A video is a complete visual reference set; audio alone is not.
const minimaxH3R2vVideoOnly = createJobRequestMessage(
  'h3-r2v-video-only',
  { ...minimaxH3R2vParams, referenceVideo: true, referenceVideoDurations: [3] },
  minimaxH3Options
);
assert.equal(minimaxH3R2vVideoOnly.keyFrames[0].hasReferenceVideo1, true);
assert.equal(minimaxH3R2vVideoOnly.keyFrames[0].referenceVideo1DurationSeconds, 3);
const minimaxH3R2vBalancedVideoOnly = createJobRequestMessage(
  'h3-r2v-balanced-video-only',
  {
    ...minimaxH3R2vBalancedParams,
    referenceVideo: true,
    referenceVideoDurations: [3]
  },
  minimaxH3BalancedOptions
);
assert.equal(minimaxH3R2vBalancedVideoOnly.keyFrames[0].modelID, minimaxH3BalancedModelIds.r2v);
assert.equal(minimaxH3R2vBalancedVideoOnly.keyFrames[0].steps, 8);
assert.equal(minimaxH3R2vBalancedVideoOnly.keyFrames[0].comfySampler, 'euler');
assert.equal(minimaxH3R2vBalancedVideoOnly.keyFrames[0].hasReferenceVideo1, true);
assert.equal(minimaxH3R2vBalancedVideoOnly.keyFrames[0].referenceVideo1DurationSeconds, 3);
const minimaxH3R2vTurboRequest = createJobRequestMessage(
  'h3-r2v-turbo',
  { ...minimaxH3R2vTurboParams, referenceImage: true },
  minimaxH3Options
);
assert.equal(minimaxH3R2vTurboRequest.keyFrames[0].modelID, minimaxH3TurboModelIds.r2v);
assert.equal(minimaxH3R2vTurboRequest.keyFrames[0].steps, 4);
assert.equal(minimaxH3R2vTurboRequest.keyFrames[0].width, 960);
assert.equal(minimaxH3R2vTurboRequest.keyFrames[0].height, 544);
assert.throws(
  () =>
    createJobRequestMessage(
      'h3-r2v-audio-only',
      { ...minimaxH3R2vParams, referenceAudio: true },
      minimaxH3Options
    ),
  /MiniMax H3 r2v needs at least one uploaded visual reference/
);

// referenceImage is reference 1 and contextImages carries 2..9, so the flags
// have to land on distinct upload slots. Slot 1 stays free for referenceImage.
const minimaxH3R2vRequest = createJobRequestMessage(
  'h3-r2v',
  { ...minimaxH3R2vParams, referenceImage: true, contextImages: [true, true] },
  minimaxH3Options
);
assert.equal(minimaxH3R2vRequest.keyFrames[0].hasReferenceImage, true);
assert.equal(minimaxH3R2vRequest.keyFrames[0].hasContextImage1, undefined);
assert.equal(minimaxH3R2vRequest.keyFrames[0].hasContextImage2, true);
assert.equal(minimaxH3R2vRequest.keyFrames[0].hasContextImage3, true);
assert.equal(minimaxH3R2vRequest.keyFrames[0].hasContextImage4, undefined);

// Without referenceImage the same list starts at slot 1, so <Picture 1> is
// still the first entry the caller passed.
const minimaxH3R2vContextOnly = createJobRequestMessage(
  'h3-r2v-context-only',
  { ...minimaxH3R2vParams, contextImages: [true, true] },
  minimaxH3Options
);
assert.equal(minimaxH3R2vContextOnly.keyFrames[0].hasReferenceImage, undefined);
assert.equal(minimaxH3R2vContextOnly.keyFrames[0].hasContextImage1, true);
assert.equal(minimaxH3R2vContextOnly.keyFrames[0].hasContextImage2, true);
assert.equal(minimaxH3R2vContextOnly.keyFrames[0].hasContextImage3, undefined);

// Nine references fit; the tenth does not, counted across both upload fields.
const minimaxH3R2vFull = createJobRequestMessage(
  'h3-r2v-full',
  { ...minimaxH3R2vParams, referenceImage: true, contextImages: Array(8).fill(true) },
  minimaxH3Options
);
assert.equal(minimaxH3R2vFull.keyFrames[0].hasContextImage9, true);
assert.equal(minimaxH3R2vFull.keyFrames[0].hasContextImage10, undefined);
assert.throws(
  () =>
    createJobRequestMessage(
      'h3-r2v-too-many',
      { ...minimaxH3R2vParams, referenceImage: true, contextImages: Array(9).fill(true) },
      minimaxH3Options
    ),
  /at most 9 uploaded reference images \(got 10\)/
);
assert.throws(
  () =>
    createJobRequestMessage(
      'h3-r2v-sparse',
      { ...minimaxH3R2vParams, contextImages: [true, undefined, true] },
      minimaxH3Options
    ),
  /contextImages must not contain empty entries/
);

// r2v runs on a Sogni worker, so every reference is an upload and receives a
// simple numbered slot.
const minimaxH3R2vUploaded = createJobRequestMessage(
  'h3-r2v-uploaded',
  {
    ...minimaxH3R2vParams,
    referenceImage: true,
    contextImages: [true],
    referenceVideo: true,
    referenceVideos: [true],
    referenceVideoDurations: [3, 4],
    referenceAudio: true,
    referenceAudios: [true]
  },
  minimaxH3Options
);
assert.equal(minimaxH3R2vUploaded.keyFrames[0].hasContextImage2, true);
assert.equal(minimaxH3R2vUploaded.keyFrames[0].hasReferenceVideo1, true);
assert.equal(minimaxH3R2vUploaded.keyFrames[0].hasReferenceVideo2, true);
assert.equal(minimaxH3R2vUploaded.keyFrames[0].referenceVideo1DurationSeconds, 3);
assert.equal(minimaxH3R2vUploaded.keyFrames[0].referenceVideo2DurationSeconds, 4);
assert.equal(minimaxH3R2vUploaded.keyFrames[0].hasReferenceVideo, undefined);
assert.equal(minimaxH3R2vUploaded.keyFrames[0].hasReferenceAudio1, true);
assert.equal(minimaxH3R2vUploaded.keyFrames[0].hasReferenceAudio2, true);
assert.equal(minimaxH3R2vUploaded.keyFrames[0].hasReferenceAudio, undefined);

for (const value of [true, false, undefined]) {
  const request = createJobRequestMessage(
    'aligned-r2v',
    {
      ...minimaxH3R2vParams,
      referenceVideo: true,
      alignReferenceVideoAudio: value
    },
    minimaxH3Options
  );
  assert.equal(request.keyFrames[0].alignReferenceVideoAudio, value || undefined);
}
assert.throws(
  () =>
    createJobRequestMessage(
      'non-boolean-aligned-video',
      {
        ...minimaxH3R2vParams,
        referenceVideo: true,
        alignReferenceVideoAudio: 'yes'
      },
      minimaxH3Options
    ),
  /alignReferenceVideoAudio must be a boolean/
);
assert.throws(
  () =>
    createJobRequestMessage(
      'missing-aligned-video',
      {
        ...minimaxH3R2vParams,
        referenceImage: true,
        alignReferenceVideoAudio: true
      },
      minimaxH3Options
    ),
  /alignReferenceVideoAudio requires an uploaded MiniMax H3 r2v reference video/
);

// Eight images plus three uploaded slots of each media kind is 8+3+3,
// under every per-kind ceiling but over the 12-file total.
assert.throws(
  () =>
    createJobRequestMessage(
      'h3-r2v-total',
      {
        ...minimaxH3R2vParams,
        referenceImage: true,
        contextImages: Array(7).fill(true),
        referenceVideo: true,
        referenceVideos: [true, true],
        referenceVideoDurations: [3, 3, 3],
        referenceAudio: true,
        referenceAudios: [true, true]
      },
      minimaxH3Options
    ),
  /at most 12 reference files in total \(got 14: 8 image, 3 video, 3 audio\)/
);
assert.throws(
  () =>
    createJobRequestMessage(
      'h3-r2v-too-many-videos',
      {
        ...minimaxH3R2vParams,
        referenceImage: true,
        referenceVideo: true,
        referenceVideos: [true, true, true],
        referenceVideoDurations: [3, 3, 3, 3]
      },
      minimaxH3Options
    ),
  /at most 3 uploaded reference videos \(got 4\)/
);
const minimaxH3R2vWithoutDurationHint = createJobRequestMessage(
  'h3-r2v-missing-duration',
  { ...minimaxH3R2vParams, referenceVideo: true },
  minimaxH3Options
);
assert.equal(minimaxH3R2vWithoutDurationHint.keyFrames[0].hasReferenceVideo1, true);
assert.equal(minimaxH3R2vWithoutDurationHint.keyFrames[0].referenceVideo1DurationSeconds, undefined);
assert.throws(
  () =>
    createJobRequestMessage(
      'h3-r2v-video-duration-total',
      {
        ...minimaxH3R2vParams,
        referenceVideo: true,
        referenceVideos: [true],
        referenceVideoDurations: [8, 8]
      },
      minimaxH3Options
    ),
  /reference videos may total at most 15 seconds/
);

for (const field of ['referenceImageUrls', 'referenceVideoUrls', 'referenceAudioUrls']) {
  assert.throws(
    () =>
      createJobRequestMessage(
        `h3-r2v-${field}`,
        { ...minimaxH3R2vParams, referenceImage: true, [field]: ['https://example.com/ref'] },
        minimaxH3Options
      ),
    new RegExp(`MiniMax H3 r2v does not accept ${field}`)
  );
}

// r2v has no frame anchors, and referenceAudioIdentity shares referenceAudio's
// stored object, so both are rejected rather than uploaded and ignored.
for (const [asset, pattern] of [
  ['referenceImageEnd', /r2v workflow does not support referenceImageEnd/],
  ['referenceAudioIdentity', /r2v workflow does not support referenceAudioIdentity/]
]) {
  assert.throws(
    () =>
      createJobRequestMessage(
        `h3-r2v-${asset}`,
        { ...minimaxH3R2vParams, referenceImage: true, [asset]: true },
        minimaxH3Options
      ),
    pattern
  );
}

// The URL arrays stay closed to every other native video model.
assert.throws(
  () =>
    createJobRequestMessage(
      'h3-t2v-urls',
      { ...minimaxH3Params, referenceImageUrls: ['https://example.com/a.jpg'] },
      minimaxH3Options
    ),
  /supported only by Seedance, Wan 3, HappyWan, and PixVerse models/
);

// contextImages is the r2v transport and nothing else's.
for (const modelId of [
  minimaxH3ModelIds.t2v,
  minimaxH3ModelIds.i2v,
  PREFERRED_MODEL_IDS.video.happyhorseR2v
]) {
  assert.throws(
    () =>
      createJobRequestMessage(
        'h3-context-images-wrong-model',
        { ...minimaxH3Params, modelId, referenceImage: true, contextImages: [true] },
        minimaxH3Options
      ),
    /contextImages is supported only by the MiniMax H3 r2v workflow/
  );
}

// Seedance 2.5 is the first Seedance generation that is flf2v- and r2v-capable.
// It is deliberately NOT in the `models` fixture above: adding it there would
// make the r2v workflow ambiguous between two vendor models, and which vendor
// model should win an unqualified r2v request is a product decision, not a
// routing detail. Assert its workflow set directly instead.
assert.deepEqual(
  filterVideoModelsByWorkflow(
    [{ id: PREFERRED_MODEL_IDS.video.seedance25T2v, media: 'video' }],
    ['flf2v']
  ),
  [PREFERRED_MODEL_IDS.video.seedance25T2v]
);
assert.deepEqual(
  filterVideoModelsByWorkflow(
    [{ id: PREFERRED_MODEL_IDS.video.seedance25T2v, media: 'video' }],
    ['r2v']
  ),
  [PREFERRED_MODEL_IDS.video.seedance25T2v]
);
// Seedance 2.0 stays flf2v/r2v-incapable.
assert.deepEqual(
  filterVideoModelsByWorkflow(
    [{ id: PREFERRED_MODEL_IDS.video.seedanceT2v, media: 'video' }],
    ['flf2v', 'r2v']
  ),
  []
);
assert.deepEqual(
  filterVideoModelsByWorkflow(
    [{ id: PREFERRED_MODEL_IDS.video.wan3, media: 'video' }],
    ['v2v']
  ),
  []
);
assert.deepEqual(
  filterVideoModelsByWorkflow(
    [{ id: PREFERRED_MODEL_IDS.video.wan3, media: 'video' }],
    ['r2v']
  ),
  [PREFERRED_MODEL_IDS.video.wan3]
);

// HappyHorse r2v is the only model in the fixture compatible with the r2v
// workflow, so a workflow-only selection must resolve to it.
assert.equal(
  selectBackboneModel(models, {
    mediaType: 'video',
    requestedModel: PREFERRED_MODEL_IDS.video.happyhorseR2v,
    workflows: ['r2v'],
    preferredModelIds: [PREFERRED_MODEL_IDS.video.happyhorseR2v]
  }).modelId,
  PREFERRED_MODEL_IDS.video.happyhorseR2v
);
assert.equal(
  selectBackboneModel(models, {
    mediaType: 'video',
    workflows: ['r2v']
  }).modelId,
  PREFERRED_MODEL_IDS.video.happyhorseR2v
);

assert.equal(serializeUnknownError(new Error('plain failure')), 'plain failure');
assert.equal(
  serializeUnknownError({ message: 'message field wins', code: 400 }),
  'message field wins'
);
assert.equal(serializeUnknownError({ error: { message: 'nested failure' } }), 'nested failure');
assert.equal(serializeUnknownError({ reason: 'reason fallback' }), 'reason fallback');
assert.equal(
  serializeUnknownError({ code: 4024, originalCode: 'INSUFFICIENT_CREDITS' }),
  '{"code":4024,"originalCode":"INSUFFICIENT_CREDITS"}'
);
const circular = { code: 'circular' };
circular.self = circular;
assert.equal(serializeUnknownError(circular), '{"code":"circular","self":"[Circular]"}');

assert.equal(isNonEmptyString('  x  '), true);
assert.equal(isNonEmptyString('   '), false);
assert.deepEqual(asStringArray(['a', '', ' b ', 3]), ['a', ' b ']);
assert.equal(asFiniteNumber(12.5), 12.5);
assert.equal(asFiniteNumber(Number.NaN), undefined);
assert.equal(asBooleanValue(false), false);
assert.equal(asBooleanValue('false'), undefined);
assert.equal(normalizeTimeSignature('7/8'), '7/8');
assert.equal(normalizeTimeSignature(3.8), '4');
assert.equal(normalizeVideoControlMode('depth'), 'depth');
assert.equal(normalizeVideoControlMode('outpaint'), 'outpaint');
assert.equal(normalizeVideoControlMode('inpaint'), 'inpaint');
assert.equal(normalizeVideoControlMode('seedance-v2v'), 'seedance-v2v');
assert.equal(normalizeVideoControlMode('unknown'), 'animate-move');
assert.equal(getHostedVariationCount({ numberOfVariations: 20 }), 16);
assert.equal(getHostedVariationCount({}, 4.2), 4);
assert.equal(
  validateCustomImageSize(3840, { modelId: 'gpt-image-2', propertyName: 'Width' }),
  3840
);
assert.equal(
  validateCustomImageSize(2048, {
    modelId: PREFERRED_MODEL_IDS.image.krea2IdentityEdit,
    propertyName: 'Width'
  }),
  2048
);
assert.equal(
  validateCustomImageSize(512, {
    modelId: PREFERRED_MODEL_IDS.image.krea2IdentityEdit,
    propertyName: 'Width'
  }),
  512
);
assert.equal(
  validateCustomImageSize(15360, {
    modelId: PREFERRED_MODEL_IDS.image.rtxVsr,
    propertyName: 'Width'
  }),
  15360
);
assert.throws(
  () =>
    validateCustomImageSize(15361, {
      modelId: PREFERRED_MODEL_IDS.image.rtxVsr,
      propertyName: 'Width'
    }),
  /Width must be less or equal 15360/
);
assert.throws(
  () =>
    validateCustomImageSize(511, {
      modelId: PREFERRED_MODEL_IDS.image.rtxVsr,
      propertyName: 'Width'
    }),
  /Width must greater or equal 512/
);
assert.throws(
  () => validateCustomImageSize(3841, { modelId: 'gpt-image-2', propertyName: 'Width' }),
  /Width must be less or equal 3840/
);
assert.throws(
  () =>
    validateCustomImageSize(2049, {
      modelId: PREFERRED_MODEL_IDS.image.darkBeastKrea2IdentityEdit,
      propertyName: 'Width'
    }),
  /Width must be less or equal 2048/
);
assert.throws(
  () => validateCustomImageSize(2560, { modelId: 'flux2_dev_fp8', propertyName: 'Width' }),
  /Width must be less or equal 2048/
);
assert.throws(
  () =>
    validateCustomImageSize(511, {
      modelId: PREFERRED_MODEL_IDS.image.krea2IdentityEdit,
      propertyName: 'Width'
    }),
  /Width must greater or equal 512/
);
assert.equal(getMaxContextImages(PREFERRED_MODEL_IDS.image.krea2IdentityEdit), 2);
assert.equal(getMaxContextImages(PREFERRED_MODEL_IDS.image.darkBeastKrea2IdentityEdit), 2);
assert.equal(isComfyModel('dark_beast_krea2_fp8'), true);
assert.equal(isComfyModel(PREFERRED_MODEL_IDS.image.darkBeastKrea2IdentityEdit), true);
assert.equal(isComfyModel(PREFERRED_MODEL_IDS.image.rtxVsr), true);
assert.equal(isComfyModel('flux2_dev_fp8'), false);
assert.throws(
  () =>
    validateCustomImageSize(2560, {
      modelId: 'coreml-albedobaseXL_v31Large',
      propertyName: 'Width'
    }),
  /Width must be less or equal 2048/
);
assert.equal(
  resolveHostedToolModelSelector('generate_image', { model: 'GPT-2' }),
  PREFERRED_MODEL_IDS.image.gptImage2
);
assert.equal(
  resolveHostedToolModelSelector('generate_image', { model: 'OpenAI' }),
  PREFERRED_MODEL_IDS.image.gptImage2
);
assert.equal(
  resolveHostedToolModelSelector('edit_image', { model: 'GPT-2' }),
  PREFERRED_MODEL_IDS.image.gptImage2
);
assert.equal(
  resolveHostedToolModelSelector('edit_image', { model: 'OpenAI image' }),
  PREFERRED_MODEL_IDS.image.gptImage2
);
assert.equal(
  resolveHostedToolModelSelector('edit_image', { model: 'krea identity edit' }),
  PREFERRED_MODEL_IDS.image.krea2IdentityEdit
);
assert.equal(
  resolveHostedToolModelSelector('edit_image', { model: 'krea-2-identity-edit-lora-v1-2' }),
  PREFERRED_MODEL_IDS.image.krea2IdentityEdit
);
assert.equal(
  resolveHostedToolModelSelector('edit_image', { model: 'dark beast krea2 identity edit' }),
  PREFERRED_MODEL_IDS.image.darkBeastKrea2IdentityEdit
);
assert.equal(isEditImageModel(PREFERRED_MODEL_IDS.image.krea2IdentityEdit), true);
assert.equal(isEditImageModel(PREFERRED_MODEL_IDS.image.darkBeastKrea2IdentityEdit), true);
assert.equal(PREFERRED_MODEL_IDS.image.krea2IdentityEdit, 'krea2_identity_edit_v1_2');
assert.equal(
  PREFERRED_MODEL_IDS.image.darkBeastKrea2IdentityEdit,
  'dark_beast_krea2_identity_edit_v1_2'
);
assert.equal(PREFERRED_MODEL_IDS.image.krea2IdentityEditV2, 'krea2_identity_edit_v2');
assert.equal(PREFERRED_MODEL_IDS.image.krea2GeneralEditV2, 'krea2_general_edit_v2');
assert.equal(
  PREFERRED_MODEL_IDS.image.darkBeastKrea2IdentityEditV2,
  'dark_beast_krea2_identity_edit_v2'
);
assert.equal(
  PREFERRED_MODEL_IDS.image.darkBeastKrea2GeneralEditV2,
  'dark_beast_krea2_general_edit_v2'
);
for (const modelId of [
  PREFERRED_MODEL_IDS.image.krea2IdentityEditV2,
  PREFERRED_MODEL_IDS.image.krea2GeneralEditV2,
  PREFERRED_MODEL_IDS.image.darkBeastKrea2IdentityEditV2,
  PREFERRED_MODEL_IDS.image.darkBeastKrea2GeneralEditV2
]) {
  assert.equal(isComfyModel(modelId), true, modelId);
  assert.equal(isEditImageModel(modelId), true, modelId);
  assert.equal(isKrea2EditModel(modelId), true, modelId);
  assert.equal(getMaxContextImages(modelId), 2, modelId);
  assert.equal(validateCustomImageSize(512, { modelId, propertyName: 'Width' }), 512, modelId);
  assert.equal(validateCustomImageSize(2048, { modelId, propertyName: 'Width' }), 2048, modelId);
  assert.throws(
    () => validateCustomImageSize(511, { modelId, propertyName: 'Width' }),
    /Width must greater or equal 512/
  );
  assert.throws(
    () => validateCustomImageSize(2049, { modelId, propertyName: 'Width' }),
    /Width must be less or equal 2048/
  );
}
for (const idModel of [
  PREFERRED_MODEL_IDS.image.krea2IdentityEdit,
  PREFERRED_MODEL_IDS.image.darkBeastKrea2IdentityEdit,
  PREFERRED_MODEL_IDS.image.krea2IdentityEditV2,
  PREFERRED_MODEL_IDS.image.darkBeastKrea2IdentityEditV2
]) {
  assert.equal(isKreaIdentityEditModel(idModel), true, idModel);
  assert.equal(isKreaGeneralEditModel(idModel), false, idModel);
}
for (const genModel of [
  PREFERRED_MODEL_IDS.image.krea2GeneralEditV2,
  PREFERRED_MODEL_IDS.image.darkBeastKrea2GeneralEditV2
]) {
  assert.equal(isKreaIdentityEditModel(genModel), false, genModel);
  assert.equal(isKreaGeneralEditModel(genModel), true, genModel);
}
for (const [alias, expected] of [
  ['krea-identity-edit', PREFERRED_MODEL_IDS.image.krea2IdentityEdit],
  ['krea2-identity-edit', PREFERRED_MODEL_IDS.image.krea2IdentityEdit],
  ['dark-beast-krea2-identity-edit', PREFERRED_MODEL_IDS.image.darkBeastKrea2IdentityEdit],
  ['krea-identity-edit-v2', PREFERRED_MODEL_IDS.image.krea2IdentityEditV2],
  ['krea 2 identity edit v2', PREFERRED_MODEL_IDS.image.krea2IdentityEditV2],
  ['krea-general-edit-v2', PREFERRED_MODEL_IDS.image.krea2GeneralEditV2],
  ['krea 2 general edit v2', PREFERRED_MODEL_IDS.image.krea2GeneralEditV2],
  ['krea-general-edit', PREFERRED_MODEL_IDS.image.krea2GeneralEditV2],
  ['dark-beast-krea2-identity-edit-v2', PREFERRED_MODEL_IDS.image.darkBeastKrea2IdentityEditV2],
  ['dark-beast-krea-identity-edit-v2', PREFERRED_MODEL_IDS.image.darkBeastKrea2IdentityEditV2],
  ['dark beast krea2 identity edit v2', PREFERRED_MODEL_IDS.image.darkBeastKrea2IdentityEditV2],
  ['dark beast krea identity edit v2', PREFERRED_MODEL_IDS.image.darkBeastKrea2IdentityEditV2],
  ['dark-beast-krea2-general-edit-v2', PREFERRED_MODEL_IDS.image.darkBeastKrea2GeneralEditV2],
  ['dark-beast-krea-general-edit-v2', PREFERRED_MODEL_IDS.image.darkBeastKrea2GeneralEditV2],
  ['dark beast krea2 general edit', PREFERRED_MODEL_IDS.image.darkBeastKrea2GeneralEditV2],
  ['dark beast krea general edit v2', PREFERRED_MODEL_IDS.image.darkBeastKrea2GeneralEditV2]
]) {
  assert.equal(resolveHostedToolModelSelector('edit_image', { model: alias }), expected, alias);
}
assert.equal(isEditImageModel('qwen_image_edit_2511_fp8'), true);
assert.equal(isEditImageModel('qwen_image_edit_2511_fp8_lightning'), true);
// FLUX 3 Image Klein: one Comfy model for generate_image and edit_image, 1-10 references, 256-4096px.
assert.equal(PREFERRED_MODEL_IDS.image.flux3ImageKlein, 'flux3_image_klein_sd_int8_convrot');
assert.equal(isComfyModel(PREFERRED_MODEL_IDS.image.flux3ImageKlein), true);
assert.equal(isEditImageModel(PREFERRED_MODEL_IDS.image.flux3ImageKlein), true);
assert.equal(getMaxContextImages(PREFERRED_MODEL_IDS.image.flux3ImageKlein), 10);
for (const toolName of ['generate_image', 'edit_image']) {
  for (const model of ['flux-3-klein', 'flux3-klein', 'FLUX 3 Image Klein']) {
    assert.equal(
      resolveHostedToolModelSelector(toolName, { model }),
      PREFERRED_MODEL_IDS.image.flux3ImageKlein
    );
  }
}
assert.equal(
  validateCustomImageSize(4096, {
    modelId: PREFERRED_MODEL_IDS.image.flux3ImageKlein,
    propertyName: 'Width'
  }),
  4096
);
assert.equal(
  validateCustomImageSize(256, {
    modelId: PREFERRED_MODEL_IDS.image.flux3ImageKlein,
    propertyName: 'Height'
  }),
  256
);
assert.throws(
  () =>
    validateCustomImageSize(4097, {
      modelId: PREFERRED_MODEL_IDS.image.flux3ImageKlein,
      propertyName: 'Width'
    }),
  /Width must be less or equal 4096/
);
assert.throws(
  () =>
    validateCustomImageSize(255, {
      modelId: PREFERRED_MODEL_IDS.image.flux3ImageKlein,
      propertyName: 'Width'
    }),
  /Width must greater or equal 256/
);
// Seedream 5.0 Pro Uncensored: one external API model for generate_image and
// edit_image, 1-10 references; only chosen when a call names it
// (scripts/check-seedream-5-pro-uncensored.cjs covers selection and the wire).
assert.equal(PREFERRED_MODEL_IDS.image.seedream5ProUncensored, 'seedream-5-0-pro-uncensored');
assert.equal(isEditImageModel(PREFERRED_MODEL_IDS.image.seedream5ProUncensored), true);
assert.equal(isComfyModel(PREFERRED_MODEL_IDS.image.seedream5ProUncensored), false);
assert.equal(getMaxContextImages(PREFERRED_MODEL_IDS.image.seedream5ProUncensored), 10);
for (const toolName of ['generate_image', 'edit_image']) {
  for (const model of ['seedream-5-0-pro-uncensored', 'Seedream 5.0 Pro Uncensored', 'Seedream 5 Pro Spicy']) {
    assert.equal(
      resolveHostedToolModelSelector(toolName, { model }),
      PREFERRED_MODEL_IDS.image.seedream5ProUncensored
    );
  }
}
assert.equal(
  validateCustomImageSize(3024, {
    modelId: PREFERRED_MODEL_IDS.image.seedream5ProUncensored,
    propertyName: 'Width'
  }),
  3024
);
assert.equal(getMaxContextImages('qwen_image_2512_fp8'), 3);
assert.equal(getMaxContextImages('qwen_image_edit_2511_fp8'), 3);
assert.equal(getMaxContextImages('flux1-dev-kontext_fp8_scaled'), 2);
assert.equal(isEditImageModel('flux1-dev-kontext_fp8_scaled'), false);
assert.equal(isEditImageModel('flux2_dev_fp8'), false);
assert.equal(isEditImageModel('qwen_image_edit_2512_fp8'), false);
assert.equal(isEditImageModel('flux2-dev-kontext_fp8_scaled'), false);
assert.equal(isEditImageModel('flux2_dev_fp8'), false);
assert.equal(
  resolveHostedToolModelSelector('generate_image', { model: 'future_live_model' }),
  'future_live_model'
);
assert.equal(
  resolveHostedToolModelSelector('generate_video', { videoModel: 'ltx25' }),
  PREFERRED_MODEL_IDS.video.ltx25T2vDistilled
);
assert.equal(
  resolveHostedToolModelSelector('generate_video', {
    videoModel: 'ltx25',
    referenceImageIndices: [-1]
  }),
  PREFERRED_MODEL_IDS.video.ltx25I2vDistilled
);
assert.equal(
  resolveHostedToolModelSelector('generate_video', { videoModel: 'ltx23' }),
  PREFERRED_MODEL_IDS.video.t2v
);
assert.equal(
  resolveHostedToolModelSelector('generate_video', { videoModel: 'minimax-h3-t2v' }),
  PREFERRED_MODEL_IDS.video.minimaxH3T2v
);
assert.equal(
  resolveHostedToolModelSelector('animate_photo', { videoModel: 'minimax-h3-i2v' }),
  PREFERRED_MODEL_IDS.video.minimaxH3I2v
);
assert.equal(
  resolveHostedToolModelSelector('animate_photo', { videoModel: 'minimax-h3-flf2v' }),
  PREFERRED_MODEL_IDS.video.minimaxH3Flf2v
);
assert.equal(
  resolveHostedToolModelSelector('generate_video', {
    videoModel: 'ltx23',
    referenceImageIndices: [-1]
  }),
  PREFERRED_MODEL_IDS.video.i2v
);
assert.equal(
  resolveHostedToolModelSelector('generate_video', { videoModel: 'seedance2' }),
  PREFERRED_MODEL_IDS.video.seedanceT2v
);
assert.equal(
  resolveHostedToolModelSelector('generate_video', { videoModel: 'seedance2-mini' }),
  PREFERRED_MODEL_IDS.video.seedanceMiniT2v
);
// legacy alias: Seedance 2.0 Fast was retired 2026-08; Mini replaced it
assert.equal(
  resolveHostedToolModelSelector('generate_video', { videoModel: 'seedance2-fast' }),
  PREFERRED_MODEL_IDS.video.seedanceMiniT2v
);
assert.equal(
  resolveHostedToolModelSelector('sound_to_video', { videoModel: 'seedance2-fast' }),
  resolveHostedToolModelSelector('sound_to_video', { videoModel: 'seedance2-mini' })
);
assert.equal(
  resolveHostedToolModelSelector('generate_video', { videoModel: 'seedance2-5' }),
  PREFERRED_MODEL_IDS.video.seedance25T2v
);
assert.equal(
  resolveHostedToolModelSelector('generate_video', {
    videoModel: 'seedance2',
    referenceImageIndices: [-1]
  }),
  PREFERRED_MODEL_IDS.video.seedanceI2v
);
assert.equal(
  resolveHostedToolModelSelector('generate_video', {
    videoModel: 'seedance2-mini',
    referenceImageIndices: [-1]
  }),
  PREFERRED_MODEL_IDS.video.seedanceMiniI2v
);
assert.equal(
  resolveHostedToolModelSelector('generate_video', {
    videoModel: 'seedance2-fast',
    referenceImageIndices: [-1]
  }),
  PREFERRED_MODEL_IDS.video.seedanceMiniI2v
);
assert.equal(
  resolveHostedToolModelSelector('generate_video', {
    videoModel: 'seedance2-5',
    referenceImageIndices: [-1]
  }),
  PREFERRED_MODEL_IDS.video.seedance25I2v
);
for (const tool of ['generate_video', 'animate_photo']) {
  for (const videoModel of ['HappyHorse', 'happyhorse1.1', 'happyhorse-1.1-t2v', 'happyhorse-1.1-i2v', 'happyhorse-1.1-r2v']) {
    assert.throws(() => resolveHostedToolModelSelector(tool, { videoModel }), /retired/);
  }
}
assert.equal(
  resolveHostedToolModelSelector('generate_video', { videoModel: 'wan3' }),
  PREFERRED_MODEL_IDS.video.wan3
);
assert.equal(
  resolveHostedToolModelSelector('generate_video', {
    videoModel: 'wan3.0',
    referenceImageIndices: [-1]
  }),
  PREFERRED_MODEL_IDS.video.wan3
);
assert.equal(
  resolveHostedToolModelSelector('video_to_video', { videoModel: 'wan3-video' }),
  undefined
);
assert.equal(
  resolveHostedToolModelSelector('sound_to_video', { videoModel: 'wan3' }),
  PREFERRED_MODEL_IDS.video.wan3
);
assert.equal(
  resolveHostedToolModelSelector('video_to_video', { videoModel: 'ltx25-v2v' }),
  PREFERRED_MODEL_IDS.video.ltx25V2vDistilled
);
assert.equal(
  resolveHostedToolModelSelector('video_to_video', { videoModel: 'ltx23-v2v' }),
  PREFERRED_MODEL_IDS.video.v2v
);
assert.equal(
  resolveHostedToolModelSelector('video_to_video', { videoModel: 'seedance2' }),
  PREFERRED_MODEL_IDS.video.seedanceV2v
);
assert.equal(
  resolveHostedToolModelSelector('video_to_video', { videoModel: 'seedance2-5' }),
  PREFERRED_MODEL_IDS.video.seedance25V2v
);
assert.equal(
  resolveHostedToolModelSelector('sound_to_video', { videoModel: 'ltx25-ia2v' }),
  PREFERRED_MODEL_IDS.video.ltx25Ia2vDistilled
);
assert.equal(
  resolveHostedToolModelSelector('sound_to_video', { videoModel: 'ltx25-a2v' }),
  PREFERRED_MODEL_IDS.video.ltx25A2vDistilled
);
assert.equal(
  resolveHostedToolModelSelector('sound_to_video', { videoModel: 'wan-s2v' }),
  PREFERRED_MODEL_IDS.video.s2v
);
assert.equal(
  resolveHostedToolModelSelector('sound_to_video', { videoModel: 'seedance2' }),
  PREFERRED_MODEL_IDS.video.seedanceIa2v
);
assert.equal(
  resolveHostedToolModelSelector('sound_to_video', { videoModel: 'seedance2-mini' }),
  PREFERRED_MODEL_IDS.video.seedanceIa2v
);
assert.equal(
  resolveHostedToolModelSelector('sound_to_video', { videoModel: 'seedance2-5' }),
  PREFERRED_MODEL_IDS.video.seedance25Ia2v
);
// Seedance 2.5 Uncensored resolves to its own model id on every Seedance 2.5
// path and never to seedance-2-5 (that is a different vendor account).
for (const [toolName, args, preferredKey] of [
  ['generate_video', {}, 'seedance25UncensoredT2v'],
  ['generate_video', { referenceImageIndices: [-1] }, 'seedance25UncensoredI2v'],
  ['video_to_video', {}, 'seedance25UncensoredV2v'],
  ['sound_to_video', {}, 'seedance25UncensoredIa2v']
]) {
  assert.equal(PREFERRED_MODEL_IDS.video[preferredKey], 'seedance-2-5-uncensored');
  for (const videoModel of ['seedance2-5-uncensored', 'seedance-2-5-uncensored']) {
    assert.equal(
      resolveHostedToolModelSelector(toolName, { ...args, videoModel }),
      'seedance-2-5-uncensored',
      `${toolName} must resolve ${videoModel} to seedance-2-5-uncensored`
    );
  }
}
assert.deepEqual(getVideoDefaults('seedance-2-5-flash'), { width: 1280, height: 720, fps: 24 });
assert.deepEqual(getVideoDefaults('seedance-2-5-flash-uncensored'), { width: 1280, height: 720, fps: 24 });
assert.deepEqual(getVideoDefaults('seedance-2-5-uncensored'), {
  width: 1920,
  height: 1080,
  fps: 24
});
for (const workflow of ['t2v', 'i2v', 'flf2v', 'r2v', 'ia2v', 'v2v']) {
  assert.deepEqual(
    filterVideoModelsByWorkflow([{ id: 'seedance-2-5-uncensored', media: 'video' }], [workflow]),
    ['seedance-2-5-uncensored'],
    `seedance-2-5-uncensored must support the Seedance 2.5 ${workflow} workflow`
  );
}
// The hosted tools list the selector directly after seedance2-5, and
// animate_photo keeps excluding every Seedance selector.
for (const toolName of ['generate_video', 'sound_to_video', 'video_to_video']) {
  const videoModelEnum =
    sdkHostedToolsByName.get(toolName).function.parameters.properties.videoModel.enum;
  const start = videoModelEnum.indexOf('seedance2-5');
  assert.deepEqual(videoModelEnum.slice(start, start + 4), [
    'seedance2-5', 'seedance2-5-flash', 'seedance2-5-flash-uncensored', 'seedance2-5-uncensored'
  ]);
}
assert.ok(
  !sdkHostedToolsByName
    .get('animate_photo')
    .function.parameters.properties.videoModel.enum.includes('seedance2-5-uncensored')
);
// Explicit-id registry: near-miss ids, including the old pre-rename
// seedance-2-5-spicy id, are not Seedance 2.5 Uncensored.
for (const nearMiss of [
  'seedance2-5-uncensored',
  'seedance-2-5-uncensored-v2',
  'seedance-2-5-spicy',
  'seedance2-5-spicy'
]) {
  assert.equal(isSeedanceModel(nearMiss), false, `${nearMiss} must not be a Seedance model`);
  assert.equal(isVideoModel(nearMiss), false, `${nearMiss} must not be a video model`);
}
// Seedance 2.6 family (Standard, Uncensored, Flash, Flash Uncensored): each
// resolves to its own canonical model id across every hosted video tool,
// defaults to 720p (1280x720 at 24fps), and supports all 2.5/2.6 workflows.
for (const toolName of ['generate_video', 'sound_to_video', 'video_to_video']) {
  const selectors = sdkHostedToolsByName.get(toolName).function.parameters.properties.videoModel.enum;
  const start = selectors.indexOf('seedance2-6');
  assert.deepEqual(selectors.slice(start, start + 4), [
    'seedance2-6', 'seedance2-6-flash', 'seedance2-6-flash-uncensored', 'seedance2-6-uncensored'
  ]);
}
for (const [selector, canonicalId, keys] of [
  [
    'seedance2-6',
    'seedance-2-6',
    ['seedance26T2v', 'seedance26I2v', 'seedance26V2v', 'seedance26Ia2v']
  ],
  [
    'seedance2-6-uncensored',
    'seedance-2-6-uncensored',
    [
      'seedance26UncensoredT2v',
      'seedance26UncensoredI2v',
      'seedance26UncensoredV2v',
      'seedance26UncensoredIa2v'
    ]
  ],
  [
    'seedance2-6-flash',
    'seedance-2-6-flash',
    ['seedance26FlashT2v', 'seedance26FlashI2v', 'seedance26FlashV2v', 'seedance26FlashIa2v']
  ],
  [
    'seedance2-6-flash-uncensored',
    'seedance-2-6-flash-uncensored',
    [
      'seedance26FlashUncensoredT2v',
      'seedance26FlashUncensoredI2v',
      'seedance26FlashUncensoredV2v',
      'seedance26FlashUncensoredIa2v'
    ]
  ]
]) {
  const routes = [
    ['generate_video', {}, keys[0]],
    ['generate_video', { referenceImageIndices: [-1] }, keys[1]],
    ['video_to_video', {}, keys[2]],
    ['sound_to_video', {}, keys[3]]
  ];
  for (const [toolName, args, preferredKey] of routes) {
    assert.equal(PREFERRED_MODEL_IDS.video[preferredKey], canonicalId);
    for (const videoModel of [selector, canonicalId]) {
      assert.equal(
        resolveHostedToolModelSelector(toolName, { ...args, videoModel }),
        canonicalId,
        `${toolName} must resolve ${videoModel} to ${canonicalId}`
      );
    }
  }
  assert.equal(isSeedanceModel(canonicalId), true);
  assert.equal(isSeedance26Model(canonicalId), true);
  assert.equal(isSeedance25Model(canonicalId), false);
  assert.equal(isVideoModel(canonicalId), true);
  assert.deepEqual(getVideoDefaults(canonicalId), { width: 1280, height: 720, fps: 24 });
  for (const workflow of ['t2v', 'i2v', 'flf2v', 'r2v', 'ia2v', 'v2v']) {
    assert.deepEqual(
      filterVideoModelsByWorkflow([{ id: canonicalId, media: 'video' }], [workflow]),
      [canonicalId],
      `${canonicalId} must support the Seedance 2.6 ${workflow} workflow`
    );
  }
}
for (const nearMiss of ['seedance2-6', 'seedance-2-6-ultra', 'seedance-2-6-spicy']) {
  assert.equal(isSeedanceModel(nearMiss), false, `${nearMiss} must not be a Seedance model`);
  assert.equal(isSeedance26Model(nearMiss), false, `${nearMiss} must not be a Seedance 2.6 model`);
  assert.equal(isVideoModel(nearMiss), false, `${nearMiss} must not be a video model`);
}
// Seedance 2.0 Mini Uncensored resolves to its own model id on every Seedance
// Mini path, including sound and video-to-video, and never to seedance-2-0-mini
// or seedance-2-0 (those run on a different vendor account).
for (const [toolName, args, preferredKey] of [
  ['generate_video', {}, 'seedanceMiniUncensoredT2v'],
  ['generate_video', { referenceImageIndices: [-1] }, 'seedanceMiniUncensoredI2v'],
  ['video_to_video', {}, 'seedanceMiniUncensoredV2v'],
  ['sound_to_video', {}, 'seedanceMiniUncensoredIa2v']
]) {
  assert.equal(PREFERRED_MODEL_IDS.video[preferredKey], 'seedance-2-0-mini-uncensored');
  for (const videoModel of ['seedance2-mini-uncensored', 'seedance-2-0-mini-uncensored']) {
    assert.equal(
      resolveHostedToolModelSelector(toolName, { ...args, videoModel }),
      'seedance-2-0-mini-uncensored',
      `${toolName} must resolve ${videoModel} to seedance-2-0-mini-uncensored`
    );
  }
}
// It is Seedance 2.0 Mini under its own id: 720p default, Mini's workflows.
assert.equal(isSeedanceModel('seedance-2-0-mini-uncensored'), true);
assert.equal(isVideoModel('seedance-2-0-mini-uncensored'), true);
assert.deepEqual(getVideoDefaults('seedance-2-0-mini-uncensored'), {
  width: 1280,
  height: 720,
  fps: 24
});
for (const [workflow, supported] of [
  ['t2v', true],
  ['i2v', true],
  ['ia2v', true],
  ['v2v', true],
  ['flf2v', false],
  ['r2v', false]
]) {
  for (const modelId of ['seedance-2-0-mini', 'seedance-2-0-mini-uncensored']) {
    assert.deepEqual(
      filterVideoModelsByWorkflow([{ id: modelId, media: 'video' }], [workflow]),
      supported ? [modelId] : [],
      `${modelId} must ${supported ? '' : 'not '}support the Seedance Mini ${workflow} workflow`
    );
  }
}
// The hosted tools list the selector directly after seedance2-mini, and
// animate_photo keeps excluding every Seedance selector.
for (const toolName of ['generate_video', 'sound_to_video', 'video_to_video']) {
  const videoModelEnum =
    sdkHostedToolsByName.get(toolName).function.parameters.properties.videoModel.enum;
  assert.equal(
    videoModelEnum[videoModelEnum.indexOf('seedance2-mini') + 1],
    'seedance2-mini-uncensored',
    `${toolName} must list seedance2-mini-uncensored after seedance2-mini`
  );
}
assert.ok(
  !sdkHostedToolsByName
    .get('animate_photo')
    .function.parameters.properties.videoModel.enum.includes('seedance2-mini-uncensored')
);
// Explicit-id registry: near-miss ids are not Seedance 2.0 Mini Uncensored.
for (const nearMiss of [
  'seedance2-mini-uncensored',
  'seedance-2-0-mini-uncensored-v2',
  'seedance-2-0-uncensored',
  'seedance-2-0-mini-spicy'
]) {
  assert.equal(isSeedanceModel(nearMiss), false, `${nearMiss} must not be a Seedance model`);
  assert.equal(isVideoModel(nearMiss), false, `${nearMiss} must not be a video model`);
}
// The FastH3 audio-guide selectors are audio-bearing only: the image tools
// cannot supply their required referenceAudio. Two-stage selectors mirror the
// other FastH3 two-stage selectors (`minimax-h3-fasth3-<workflow>-turbo-2stage`).
for (const [workflow, [baseId, twoStageId]] of Object.entries(minimaxH3AudioGuideModelIds)) {
  for (const [selector, modelId] of [
    [`minimax-h3-fasth3-${workflow}-turbo`, baseId],
    [`minimax-h3-fasth3-${workflow}-turbo-2stage`, twoStageId]
  ]) {
    assert.equal(resolveHostedToolModelSelector('sound_to_video', { videoModel: selector }), modelId);
    for (const toolName of ['animate_photo', 'generate_video', 'video_to_video']) {
      const resolved = resolveHostedToolModelSelector(toolName, {
        videoModel: selector,
        referenceImageIndices: [0]
      });
      assert.notEqual(resolved, modelId, `${toolName} must not map ${selector} to a model`);
    }
  }
}
assert.equal(
  resolveHostedToolModelSelector('generate_music', {
    model: PREFERRED_MODEL_IDS.audio.aceStepXlTurbo
  }),
  PREFERRED_MODEL_IDS.audio.aceStepXlTurbo
);
assert.deepEqual(
  validateHostedToolArguments(SogniTools.all, 'generate_music', {
    prompt: 'lo-fi beat',
    model: PREFERRED_MODEL_IDS.audio.aceStepXlTurbo
  }),
  { ok: true, errors: [] }
);
assert.deepEqual(
  validateHostedToolArguments(SogniTools.all, 'generate_music', {
    prompt: 'lo-fi beat',
    model: 'turbo'
  }),
  {
    ok: false,
    errors: [
      'Argument "model" must be one of "minimax_music3", "ace_step_1.5_xl_turbo", "ace_step_1.5_xl_sft", "ace_step_1.5_turbo", "ace_step_1.5_sft"'
    ]
  }
);
assert.equal(resolveHostedToolModelSelector('generate_image', {}), undefined);

// Generic validator surface checks — bound to canonical hosted creative-tool
// schemas mirrored from @sogni/creative-agent. Schema-specific validation
// behavior is covered by the canonical fixture parity check above; here we
// only verify that the validator itself accepts well-formed args and rejects
// non-object input across the surface.
assert.deepEqual(
  validateHostedToolArguments(SogniTools.all, 'generate_image', {
    prompt: 'cat'
  }),
  { ok: true, errors: [] }
);
assert.deepEqual(
  validateHostedToolArguments(SogniTools.all, 'generate_image', {
    prompt: 'cat',
    model: 'future_live_model'
  }),
  { ok: true, errors: [] }
);
assert.deepEqual(validateHostedToolArguments(SogniTools.all, 'generate_image', null), {
  ok: false,
  errors: ['Tool arguments must be a JSON object']
});
assert.throws(
  () => assertHostedToolArguments(SogniTools.all, 'generate_image', null),
  /Invalid generate_image arguments: Tool arguments must be a JSON object/
);

assert.deepEqual(
  parseCreativeWorkflowSseChunk(
    'id: 7\nevent: workflow_status\ndata: {"workflowId":"wf_1","status":"completed"}\n\n'
  ),
  [
    {
      id: '7',
      event: 'workflow_status',
      data: { workflowId: 'wf_1', status: 'completed' },
      raw: 'id: 7\nevent: workflow_status\ndata: {"workflowId":"wf_1","status":"completed"}'
    }
  ]
);

async function checkCanonicalDirectVideoExecution() {
  const tinyPng =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  let capturedParams;
  const projects = {
    waitForModels: async () => [
      { id: PREFERRED_MODEL_IDS.video.i2v, media: 'video', workerCount: 1 },
      { id: PREFERRED_MODEL_IDS.video.happyhorseR2v, media: 'video', workerCount: 1 }
    ],
    create: async (params) => {
      capturedParams = params;
      const project = new EventEmitter();
      project.id = 'project_direct_video_test';
      project.jobs = [];
      project.finished = false;
      project.waitForCompletion = async () => ['https://cdn.sogni.ai/direct-video-test.mp4'];
      project.cancel = async () => {};
      return project;
    }
  };
  const api = new ChatToolsApi(projects);
  const toolCall = {
    id: 'call_direct_video_test',
    type: 'function',
    function: {
      name: 'generate_video',
      arguments: JSON.stringify({
        prompt: 'Animate this still frame.',
        videoModel: 'ltx23',
        referenceImageIndices: [-1],
        numberOfVariations: 3
      })
    }
  };

  const missingContext = await api.execute(toolCall);
  assert.equal(missingContext.success, false);
  assert.match(missingContext.error, /ToolExecutionOptions\.mediaContext/);
  assert.equal(capturedParams, undefined);

  const result = await api.execute(toolCall, {
    mediaContext: { uploadedImages: [tinyPng] }
  });
  assert.equal(result.success, true);
  assert.equal(capturedParams.modelId, PREFERRED_MODEL_IDS.video.i2v);
  assert.equal(capturedParams.numberOfMedia, 3);
  assert.ok(capturedParams.referenceImage instanceof Blob);

  const happyhorseCall = {
    ...toolCall,
    id: 'call_direct_happyhorse_test',
    function: {
      name: 'generate_video',
      arguments: JSON.stringify({
        prompt: 'Use both images as character references.',
        videoModel: 'happyhorse-1.1-r2v',
        referenceImageIndices: [-1, -2]
      })
    }
  };
  const happyhorseResult = await api.execute(happyhorseCall, {
    mediaContext: {
      uploadedImages: [
        'https://cdn.sogni.ai/reference-a.png',
        'https://cdn.sogni.ai/reference-b.png'
      ]
    }
  });
  assert.equal(happyhorseResult.success, false);
  assert.match(JSON.stringify(happyhorseResult), /retired|videoModel/);

  const invalidH3Call = {
    ...toolCall,
    id: 'call_direct_h3_reference_test',
    function: {
      name: 'generate_video',
      arguments: JSON.stringify({
        prompt: 'Animate this image.',
        videoModel: 'minimax-h3-t2v',
        referenceImageIndices: [-1]
      })
    }
  };
  const invalidH3Result = await api.execute(invalidH3Call, {
    mediaContext: { uploadedImages: [tinyPng] }
  });
  assert.equal(invalidH3Result.success, false);
  assert.match(invalidH3Result.error, /minimax-h3-t2v does not accept reference images/);

  const invalidH3TurboCall = {
    ...invalidH3Call,
    id: 'call_direct_h3_turbo_reference_test',
    function: {
      ...invalidH3Call.function,
      arguments: JSON.stringify({
        prompt: 'Animate this image.',
        videoModel: 'minimax-h3-t2v-turbo',
        referenceImageIndices: [-1]
      })
    }
  };
  const invalidH3TurboResult = await api.execute(invalidH3TurboCall, {
    mediaContext: { uploadedImages: [tinyPng] }
  });
  assert.equal(invalidH3TurboResult.success, false);
  assert.match(invalidH3TurboResult.error, /minimax-h3-t2v-turbo does not accept reference images/);

  // sound_to_video: LTX stays preferred; when selection lands on a MiniMax H3
  // FastH3 audio-guide id the request is shaped for the H3 grid instead of
  // failing, and the supplied images pick the mode (flfa2v / ia2v / a2v).
  const tinyWav = `data:audio/wav;base64,${Buffer.from('RIFF\x24\x00\x00\x00WAVEfmt ', 'latin1').toString('base64')}`;
  const soundProjects = (available) => ({
    waitForModels: async () => available,
    create: projects.create
  });
  const soundCall = (args, images = { reference_image_url: tinyPng }) => ({
    id: 'call_direct_sound_to_video_test',
    type: 'function',
    function: {
      name: 'sound_to_video',
      arguments: JSON.stringify({
        prompt: 'The portrait sings the song.',
        reference_audio_url: tinyWav,
        ...images,
        ...args
      })
    }
  });
  const video = (id, workerCount) => ({ id, media: 'video', workerCount });
  const h3Audio = Object.fromEntries(
    Object.entries(minimaxH3AudioGuideModelIds).map(([workflow, [baseId, twoStageId]]) => [
      workflow,
      [video(baseId, 50), video(twoStageId, 40)]
    ])
  );
  const allH3Audio = Object.values(h3Audio).flat();
  const ltxIa2v = video(PREFERRED_MODEL_IDS.video.ia2v, 1);
  const ltxA2v = video(PREFERRED_MODEL_IDS.video.a2v, 1);
  const imagesFor = {
    ia2v: { reference_image_url: tinyPng },
    flfa2v: { reference_image_url: tinyPng, reference_image_end_url: tinyPng },
    a2v: {}
  };

  capturedParams = undefined;
  const ltxSound = await new ChatToolsApi(soundProjects([...allH3Audio, ltxIa2v])).execute(
    soundCall({ duration: 8, audio_start: 3 })
  );
  assert.equal(ltxSound.success, true, ltxSound.error);
  assert.equal(capturedParams.modelId, PREFERRED_MODEL_IDS.video.ia2v, 'LTX ia2v stays preferred');
  assert.equal(capturedParams.duration, 8);
  assert.equal(capturedParams.audioDuration, 8);
  assert.equal(capturedParams.audioStart, 3);
  assert.equal('frames' in capturedParams, false);

  capturedParams = undefined;
  const ltxAudioOnly = await new ChatToolsApi(soundProjects([...allH3Audio, ltxA2v])).execute(
    soundCall({ duration: 8 }, imagesFor.a2v)
  );
  assert.equal(ltxAudioOnly.success, true, ltxAudioOnly.error);
  assert.equal(capturedParams.modelId, PREFERRED_MODEL_IDS.video.a2v, 'LTX a2v stays preferred');
  assert.equal('referenceImage' in capturedParams, false);

  const h3ProjectOptions = {
    type: 'video',
    sampler: { allowed: [], default: null },
    scheduler: { allowed: [], default: null }
  };
  for (const workflow of ['ia2v', 'flfa2v', 'a2v']) {
    // Only H3 audio-guide ids are available, so the images alone pick the mode.
    const h3Api = new ChatToolsApi(soundProjects(allH3Audio));
    for (const [args, frames, audioStart] of [
      [{}, 124, undefined],
      [{ duration: 10, audioStart: 2.5 }, 243, 2.5],
      [{ duration: 6, audio_start: 1 }, 158, 1],
      [{ duration: 12, generateAudio: true }, 294, undefined]
    ]) {
      capturedParams = undefined;
      const result = await h3Api.execute(soundCall(args, imagesFor[workflow]));
      assert.equal(result.success, true, `${workflow}: ${result.error}`);
      assert.equal(capturedParams.modelId, minimaxH3AudioGuideModelIds[workflow][0], workflow);
      assert.equal(capturedParams.frames, frames, `${workflow} ${JSON.stringify(args)}`);
      assert.equal(capturedParams.fps, 24);
      assert.equal(capturedParams.width, 1344);
      assert.equal(capturedParams.height, 768);
      assert.equal(capturedParams.audioStart, audioStart);
      for (const absent of [
        'duration',
        'audioDuration',
        'loras',
        'loraStrengths',
        'outputScale',
        'generateAudio'
      ]) {
        assert.equal(absent in capturedParams, false, `H3 ${workflow} tool request must not send ${absent}`);
      }
      assert.ok(capturedParams.referenceAudio instanceof Blob);
      assert.equal(capturedParams.referenceImage instanceof Blob, workflow !== 'a2v');
      assert.equal(capturedParams.referenceImageEnd instanceof Blob, workflow === 'flfa2v');
      // The SDK's own request validation accepts exactly what the tool built.
      const keyFrame = createJobRequestMessage(`h3-${workflow}-tool`, capturedParams, h3ProjectOptions)
        .keyFrames[0];
      assert.equal(keyFrame.frames, frames);
      assert.equal(keyFrame.hasReferenceAudio, true);
      assert.equal(keyFrame.hasReferenceImage === true, workflow !== 'a2v');
      assert.equal(keyFrame.hasReferenceImageEnd === true, workflow === 'flfa2v');
    }
    capturedParams = undefined;
    const h3Silent = await h3Api.execute(
      soundCall({ duration: 8, generateAudio: false }, imagesFor[workflow])
    );
    assert.equal(h3Silent.success, false);
    assert.match(h3Silent.error, /always carries the uploaded audio/);
    assert.equal(capturedParams, undefined);
  }

  // first + last frame is H3 FastH3 only: never another model, even with LTX up.
  capturedParams = undefined;
  const flfa2vWithLtx = await new ChatToolsApi(
    soundProjects([...h3Audio.flfa2v, ltxIa2v, ltxA2v, video(PREFERRED_MODEL_IDS.video.s2v, 99)])
  ).execute(soundCall({}, imagesFor.flfa2v));
  assert.equal(flfa2vWithLtx.success, true, flfa2vWithLtx.error);
  assert.equal(capturedParams.modelId, minimaxH3AudioGuideModelIds.flfa2v[0]);

  capturedParams = undefined;
  const noFlfa2v = await new ChatToolsApi(soundProjects([ltxIa2v, ltxA2v])).execute(
    soundCall({}, imagesFor.flfa2v)
  );
  assert.equal(noFlfa2v.success, false);
  assert.match(noFlfa2v.error, /No compatible video models available for workflows: flfa2v/);
  assert.equal(capturedParams, undefined);

  capturedParams = undefined;
  const endOnly = await new ChatToolsApi(soundProjects(allH3Audio)).execute(
    soundCall({}, { reference_image_end_url: tinyPng })
  );
  assert.equal(endOnly.success, false);
  assert.match(endOnly.error, /reference_image_end_url needs reference_image_url/);
  assert.equal(capturedParams, undefined);

  // An explicitly selected H3 audio mode must match the supplied images. The
  // published sound_to_video videoModel enum does not list these selectors yet,
  // so drive the handler past argument validation.
  const selectorApi = new ChatToolsApi(soundProjects([...allH3Audio, ltxIa2v, ltxA2v]));
  const runSound = (args, images) =>
    selectorApi.executeSoundToVideo(soundCall({}, images), {
      prompt: 'The portrait sings the song.',
      reference_audio_url: tinyWav,
      ...images,
      ...args
    });
  for (const [workflow, [baseId, twoStageId]] of Object.entries(minimaxH3AudioGuideModelIds)) {
    for (const [selector, modelId] of [
      [`minimax-h3-fasth3-${workflow}-turbo`, baseId],
      [`minimax-h3-fasth3-${workflow}-turbo-2stage`, twoStageId]
    ]) {
      capturedParams = undefined;
      const result = await runSound({ videoModel: selector }, imagesFor[workflow]);
      assert.equal(result.success, true, `${selector}: ${result.error}`);
      assert.equal(capturedParams.modelId, modelId, `${selector} renders on ${modelId}, not LTX`);
      assert.ok(createJobRequestMessage(`h3-${selector}`, capturedParams, h3ProjectOptions));
      for (const other of ['ia2v', 'flfa2v', 'a2v'].filter((mode) => mode !== workflow)) {
        capturedParams = undefined;
        await assert.rejects(
          runSound({ videoModel: selector }, imagesFor[other]),
          new RegExp(`${modelId} \\(MiniMax H3 ${workflow}\\) needs`),
          `${selector} with ${other} images must be refused`
        );
        assert.equal(capturedParams, undefined);
      }
    }
  }
}

async function checkMusicExecution() {
  let capturedParams;
  const audio = (id, workerCount) => ({ id, media: 'audio', workerCount });
  const musicProjects = (available) => ({
    waitForModels: async () => available,
    create: async (params) => {
      capturedParams = params;
      const project = new EventEmitter();
      project.id = 'project_direct_music_test';
      project.jobs = [];
      project.finished = false;
      project.waitForCompletion = async () => ['https://cdn.sogni.ai/direct-music-test.mp3'];
      project.cancel = async () => {};
      return project;
    }
  });
  const pool = [
    audio(PREFERRED_MODEL_IDS.audio.aceStepXlTurbo, 30),
    audio(PREFERRED_MODEL_IDS.audio.minimaxMusic3, 1),
    audio(PREFERRED_MODEL_IDS.audio.qwen3TtsCustomVoice, 50)
  ];
  const musicCall = (args) => ({
    id: 'call_direct_music_test',
    type: 'function',
    function: {
      name: 'generate_music',
      arguments: JSON.stringify({ prompt: 'Warm lo-fi hip hop at 84 BPM in A minor', ...args })
    }
  });
  const aceArgs = { bpm: 84, keyscale: 'A minor', duration: 90 };

  // No model named: MiniMax Music 3, without the ACE-Step-only controls.
  const defaultResult = await new ChatToolsApi(musicProjects(pool)).execute(musicCall(aceArgs));
  assert.equal(defaultResult.success, true, defaultResult.error);
  assert.equal(capturedParams.modelId, PREFERRED_MODEL_IDS.audio.minimaxMusic3);
  assert.equal(capturedParams.duration, 90);
  for (const key of ['bpm', 'keyscale', 'timesignature', 'language', 'composerMode', 'creativity']) {
    assert.equal(key in capturedParams, false, `${key} is not sent with MiniMax Music 3`);
  }

  // ACE-Step named explicitly: still available, with its controls.
  capturedParams = undefined;
  const aceResult = await new ChatToolsApi(musicProjects(pool)).execute(
    musicCall({ ...aceArgs, model: PREFERRED_MODEL_IDS.audio.aceStepXlTurbo })
  );
  assert.equal(aceResult.success, true, aceResult.error);
  assert.equal(capturedParams.modelId, PREFERRED_MODEL_IDS.audio.aceStepXlTurbo);
  assert.equal(capturedParams.bpm, 84);
  assert.equal(capturedParams.keyscale, 'A minor');

  // No model named and longer than Music 3's 300 s ceiling: ACE-Step, which renders up to 600 s.
  capturedParams = undefined;
  const longResult = await new ChatToolsApi(musicProjects(pool)).execute(musicCall({ duration: 420 }));
  assert.equal(longResult.success, true, longResult.error);
  assert.equal(capturedParams.modelId, PREFERRED_MODEL_IDS.audio.aceStepXlTurbo);
  assert.equal(capturedParams.duration, 420);

  // Music 3 named for a 420 s track is sent as asked, so the server refuses it loudly.
  capturedParams = undefined;
  await new ChatToolsApi(musicProjects(pool)).execute(
    musicCall({ duration: 420, model: PREFERRED_MODEL_IDS.audio.minimaxMusic3 })
  );
  assert.equal(capturedParams.modelId, PREFERRED_MODEL_IDS.audio.minimaxMusic3);

  // The SDK tool schema states Music 3's range and the ACE-Step-only controls.
  const musicSchema = SogniTools.all.find((tool) => tool.function.name === 'generate_music').function
    .parameters.properties;
  assert.match(musicSchema.duration.description, /^Duration in seconds\. music3 \(the default model\): 10-300, default 60/);
  for (const key of ['bpm', 'keyscale', 'timesig']) {
    assert.match(musicSchema[key].description, /^ACE-Step \(turbo, sft\) only/);
  }
  assert.equal(musicSchema.model.enum[0], PREFERRED_MODEL_IDS.audio.minimaxMusic3);

  // Only a speech model online: a song request fails rather than reading the prompt aloud.
  capturedParams = undefined;
  const speechOnly = await new ChatToolsApi(
    musicProjects([audio(PREFERRED_MODEL_IDS.audio.qwen3TtsCustomVoice, 50)])
  ).execute(musicCall({}));
  assert.equal(speechOnly.success, false);
  assert.match(speechOnly.error, /No compatible audio models currently available/);
  assert.equal(capturedParams, undefined);
}

checkCanonicalDirectVideoExecution()
  .then(checkMusicExecution)
  .then(() => console.log('chat model routing parity checks passed'))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
