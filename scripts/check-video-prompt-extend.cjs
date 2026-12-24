'use strict';

const assert = require('node:assert/strict');
const createJobRequestMessage = require('../dist/Projects/createJobRequestMessage.js').default;

const VIDEO_OPTIONS = {
  type: 'video',
  width: { min: 432, max: 2206, step: 2, default: 854 },
  height: { min: 432, max: 1920, step: 2, default: 480 },
  sampler: { allowed: [], default: null },
  scheduler: { allowed: [], default: null }
};

const MODELS = [
  { modelId: 'wan3.0-video', vendorExtend: true, extra: { duration: 5 } },
  { modelId: 'wan3.0-spicy-video', vendorExtend: true, extra: { duration: 5 } },
  { modelId: 'happywan', vendorExtend: false, extra: { duration: 5 } },
  { modelId: 'happywan-prime', vendorExtend: false, extra: { duration: 5 } },
  { modelId: 'happywan-uncensored', vendorExtend: false, extra: { duration: 5 } },
  { modelId: 'happywan-prime-uncensored', vendorExtend: false, extra: { duration: 5 } },
  { modelId: 'pixverse-v7', vendorExtend: false, extra: { duration: 5 } },
  { modelId: 'seedance-2-5', vendorExtend: false, extra: { duration: 5 } },
  { modelId: 'seedance-2-5-uncensored', vendorExtend: false, extra: { duration: 5 } },
  { modelId: 'seedance-2-6', vendorExtend: false, extra: { duration: 5, width: 1280, height: 720 } },
  {
    modelId: 'seedance-2-6-uncensored',
    vendorExtend: false,
    extra: { duration: 5, width: 1280, height: 720 }
  },
  {
    modelId: 'seedance-2-6-flash',
    vendorExtend: false,
    extra: { duration: 5, width: 1280, height: 720 }
  },
  {
    modelId: 'seedance-2-6-flash-uncensored',
    vendorExtend: false,
    extra: { duration: 5, width: 1280, height: 720 }
  },
  { modelId: 'seedance-2-0', vendorExtend: false, extra: { duration: 5 } },
  { modelId: 'minimax-h3-fl2va-fp8_t2v', vendorExtend: false, extra: { frames: 124 } },
  { modelId: 'minimax-h3-fastvideo-int8_t2v_turbo', vendorExtend: false, extra: { frames: 124 } },
  { modelId: 'ltx25-22b-int8_t2v_distilled', vendorExtend: false, extra: { frames: 121 } },
  { modelId: 'ltx23-22b-fp8_t2v_distilled', vendorExtend: false, extra: { frames: 121 } },
  { modelId: 'wan_v2.2-14b-fp8_t2v_lightx2v', vendorExtend: false, extra: { frames: 81 } }
];

function build(modelId, extra, overrides = {}) {
  return createJobRequestMessage(
    '00000000-0000-4000-8000-000000000099',
    {
      type: 'video',
      network: 'fast',
      tokenType: 'spark',
      modelId,
      positivePrompt: 'A pink sloth waves hello at a sunny cafe table.',
      width: 832,
      height: 480,
      numberOfMedia: 1,
      ...extra,
      ...overrides
    },
    VIDEO_OPTIONS
  );
}

for (const { modelId, vendorExtend, extra } of MODELS) {
  // Backwards compatibility: omitting promptExtend does not inject a wire key.
  const omitted = build(modelId, extra);
  assert.equal(omitted.keyFrames[0].promptExtend, undefined, `${modelId}: omitted promptExtend`);
  assert.equal(
    omitted.keyFrames[0].promptExtendModel,
    undefined,
    `${modelId}: omitted promptExtendModel`
  );

  // Unified toggle: promptExtend true and false serialize cleanly on every video model.
  assert.equal(
    build(modelId, extra, { promptExtend: true }).keyFrames[0].promptExtend,
    true,
    `${modelId}: true`
  );
  assert.equal(
    build(modelId, extra, { promptExtend: false }).keyFrames[0].promptExtend,
    false,
    `${modelId}: false`
  );

  // Sogni Screenwriter selection works everywhere.
  const sogni = build(modelId, extra, { promptExtend: true, promptExtendModel: 'sogni' });
  assert.equal(sogni.keyFrames[0].promptExtend, true);
  assert.equal(sogni.keyFrames[0].promptExtendModel, 'sogni');

  // Vendor prompt expansion is surfaced only where the upstream provider supports it.
  if (vendorExtend) {
    const vendor = build(modelId, extra, { promptExtend: true, promptExtendModel: 'vendor' });
    assert.equal(vendor.keyFrames[0].promptExtend, true);
    assert.equal(vendor.keyFrames[0].promptExtendModel, 'vendor');
  } else {
    assert.throws(
      () => build(modelId, extra, { promptExtend: true, promptExtendModel: 'vendor' }),
      /promptExtendModel: "vendor" is not supported/,
      `${modelId} must reject promptExtendModel: "vendor"`
    );
  }

  // Invalid types fail cleanly.
  assert.throws(
    () => build(modelId, extra, { promptExtend: 'yes' }),
    /promptExtend must be a boolean/
  );
  assert.throws(
    () => build(modelId, extra, { promptExtendModel: '   ' }),
    /promptExtendModel must be a non-empty string/
  );
}

// Promptless video upscalers reject promptExtend: true and promptExtendModel, while tolerating omitted/false.
for (const upscaleModelId of [
  'relayvsr_x2_lightx2v_int8_convrot',
  'relayvsr_x4_int8_convrot',
  'flashvsr_v1.1_tiny_long_bf16'
]) {
  const upscaleParams = {
    type: 'video',
    network: 'fast',
    tokenType: 'spark',
    modelId: upscaleModelId,
    positivePrompt: '',
    referenceVideo: Buffer.from('mp4'),
    upscaleResolution: 1080,
    width: 1920,
    height: 1080,
    frames: 48,
    fps: 24,
    numberOfMedia: 1
  };
  assert.throws(
    () =>
      createJobRequestMessage(
        '00000000-0000-4000-8000-000000000099',
        { ...upscaleParams, promptExtend: true },
        VIDEO_OPTIONS
      ),
    /promptless and does not support promptExtend/,
    `${upscaleModelId} must reject promptExtend: true`
  );
  assert.throws(
    () =>
      createJobRequestMessage(
        '00000000-0000-4000-8000-000000000099',
        { ...upscaleParams, promptExtendModel: 'sogni' },
        VIDEO_OPTIONS
      ),
    /promptless and does not support promptExtend/,
    `${upscaleModelId} must reject promptExtendModel`
  );
}

console.log(`check-video-prompt-extend passed (${MODELS.length} video models + 2 upscalers verified).`);
