'use strict';

const assert = require('node:assert/strict');
const createJobRequestMessage = require('../dist/Projects/createJobRequestMessage.js').default;
const {
  isExternalApiVideoModel,
  isHappywanModel,
  isVideoModel,
  getVideoWorkflowType
} = require('../dist/Projects/utils/index.js');
const {
  animatePhotoTool,
  extendVideoTool,
  generateVideoTool,
  soundToVideoTool
} = require('../dist/Chat/tools.js');
const sdk = require('../dist/index.js');

const MODELS = ['happywan', 'happywan-prime'];
const VIDEO_OPTIONS = {
  type: 'video',
  width: { min: 432, max: 2206, step: 2, default: 1920 },
  height: { min: 432, max: 1920, step: 2, default: 1080 },
  sampler: { allowed: [], default: null },
  scheduler: { allowed: [], default: null }
};

function request(modelId, overrides = {}) {
  return createJobRequestMessage(
    '00000000-0000-4000-8000-000000000042',
    {
      type: 'video',
      modelId,
      positivePrompt: 'A slow tracking shot along a neon-lit street in rain.',
      numberOfMedia: 1,
      duration: 5,
      width: 1920,
      height: 1080,
      ...overrides
    },
    VIDEO_OPTIONS
  );
}

function urls(prefix, count, extension) {
  return Array.from(
    { length: count },
    (_, index) => `https://cdn.example.com/${prefix}-${index + 1}.${extension}`
  );
}

assert.equal(typeof sdk.isHappywanModel, 'function');

for (const modelId of MODELS) {
  assert.equal(isHappywanModel(modelId), true);
  assert.equal(sdk.isHappywanModel(modelId), true);
  assert.equal(isVideoModel(modelId), true);
  assert.equal(isExternalApiVideoModel(modelId), true);
  assert.equal(getVideoWorkflowType(modelId), 't2v');

  for (const tool of [generateVideoTool, animatePhotoTool, soundToVideoTool, extendVideoTool]) {
    assert.ok(
      tool.function.parameters.properties.videoModel.enum.includes(modelId),
      `${tool.function.name} does not expose ${modelId}`
    );
  }

  // Default T2V request: fixed 24fps, suppresses negativePrompt/steps/guidance/controlNet/detailer.
  const base = request(modelId, {
    negativePrompt: 'blurry',
    steps: 20,
    guidance: 7.5,
    controlNet: { name: 'depth', strength: 0.8 },
    detailerStrength: 0.6,
    watermark: true
  });
  assert.equal(base.supportsSeedanceImageConsent, undefined);
  assert.equal(base.outputFormat, 'mp4');
  assert.equal(base.keyFrames[0].fps, 24);
  assert.equal(base.keyFrames[0].frames, 121);
  assert.equal(base.keyFrames[0].negativePrompt, undefined);
  assert.equal(base.keyFrames[0].steps, undefined);
  assert.equal(base.keyFrames[0].guidanceScale, undefined);
  assert.equal(base.keyFrames[0].currentControlNetsJob, undefined);
  assert.equal(base.keyFrames[0].detailerStrength, undefined);
  assert.equal(base.keyFrames[0].watermark, undefined);

  // Duration boundaries: 2..45s at 24fps.
  assert.equal(request(modelId, { duration: 2 }).keyFrames[0].frames, 49);
  assert.equal(request(modelId, { duration: 45 }).keyFrames[0].frames, 1081);
  assert.throws(() => request(modelId, { duration: 1 }), /greater or equal 2/);
  assert.throws(() => request(modelId, { duration: 46 }), /less or equal 45/);
  assert.throws(() => request(modelId, { fps: 30 }), /fixed at 24 fps/);

  // 21:9 ultrawide dimensions (480p 992x432 and 1080p 2206x946) pass cleanly.
  const ultrawide480 = request(modelId, { width: 992, height: 432, ratio: '21:9' }).keyFrames[0];
  assert.equal(ultrawide480.width, 992);
  assert.equal(ultrawide480.height, 432);
  assert.equal(ultrawide480.ratio, '21:9');
  const ultrawide1080 = request(modelId, { width: 2206, height: 946, ratio: '21:9' }).keyFrames[0];
  assert.equal(ultrawide1080.width, 2206);
  assert.equal(ultrawide1080.height, 946);

  // Export options: MOV + returnLastFrame.
  const exported = request(modelId, { outputFormat: 'mov', returnLastFrame: true });
  assert.equal(exported.outputFormat, 'mov');
  assert.equal(exported.keyFrames[0].returnLastFrame, true);

  // First + last frame anchors.
  const flf = request(modelId, {
    referenceImage: new Blob(['first'], { type: 'image/png' }),
    referenceImageEnd: new Blob(['last'], { type: 'image/png' })
  });
  assert.equal(flf.keyFrames[0].hasReferenceImage, true);
  assert.equal(flf.keyFrames[0].hasReferenceImageEnd, true);

  // Maximum loose references: 50 images, 10 videos, 10 audios = 70 total.
  const maxRefs = request(modelId, {
    referenceImageUrls: urls('image', 50, 'jpg'),
    referenceVideoUrls: urls('video', 10, 'mp4'),
    referenceAudioUrls: urls('audio', 10, 'mp3'),
    referenceTaskType: 'reference'
  });
  assert.equal(maxRefs.keyFrames[0].referenceImageURLs.length, 50);
  assert.equal(maxRefs.keyFrames[0].referenceVideoURLs.length, 10);
  assert.equal(maxRefs.keyFrames[0].referenceAudioURLs.length, 10);
  assert.equal(maxRefs.keyFrames[0].referenceTaskType, 'reference');

  // Loose references without referenceTaskType are allowed (defaults to reference on backend).
  const looseImplicit = request(modelId, {
    referenceImageUrls: urls('image', 2, 'jpg')
  });
  assert.equal(looseImplicit.keyFrames[0].referenceTaskType, undefined);

  // Edit and extend with reference video.
  for (const taskType of ['edit', 'extend']) {
    const taskReq = request(modelId, {
      referenceVideoUrls: ['https://cdn.example.com/source.mp4'],
      referenceTaskType: taskType
    });
    assert.equal(taskReq.keyFrames[0].referenceTaskType, taskType);
  }

  // Error cases.
  assert.throws(
    () => request(modelId, { referenceTaskType: 'edit' }),
    /edit requires at least one reference video/
  );
  assert.throws(
    () => request(modelId, { referenceTaskType: 'extend' }),
    /extend requires at least one reference video/
  );
  assert.throws(
    () => request(modelId, { referenceTaskType: 'reference' }),
    /reference requires at least one loose/
  );
  assert.throws(
    () => request(modelId, { referenceTaskType: 'auto' }),
    /must be reference, edit, or extend/
  );
  assert.throws(
    () =>
      request(modelId, {
        referenceImage: new Blob(['first'], { type: 'image/png' }),
        referenceImageUrls: urls('image', 1, 'jpg')
      }),
    /cannot be combined with loose/
  );
  assert.throws(
    () =>
      request(modelId, {
        referenceImage: new Blob(['first'], { type: 'image/png' }),
        referenceTaskType: 'reference'
      }),
    /omit it for first\/last-frame/
  );
  assert.throws(
    () => request(modelId, { referenceImageUrls: urls('image', 51, 'jpg') }),
    /at most 50 reference images/
  );
  assert.throws(
    () => request(modelId, { referenceVideoUrls: urls('video', 11, 'mp4') }),
    /at most 10 reference videos/
  );
  assert.throws(
    () => request(modelId, { referenceAudioUrls: urls('audio', 11, 'mp3') }),
    /at most 10 reference audio clips/
  );
  assert.throws(
    () => request(modelId, { referenceFileUrl: 'https://cdn.example.com/brief.pdf' }),
    /does not support document or webpage references/
  );
  assert.throws(
    () => request(modelId, { referenceLinkUrl: 'https://example.com' }),
    /does not support document or webpage references/
  );
  assert.throws(
    () => request(modelId, { smartDuration: true }),
    /does not support smartDuration/
  );
  assert.throws(
    () => request(modelId, { seed: 2_147_483_648 }),
    /0 through 2147483647/
  );
  assert.throws(
    () => request(modelId, { seedanceTaskType: 'edit' }),
    /Use referenceTaskType instead of seedanceTaskType/
  );
}

// Non-HappyWan models reject referenceTaskType.
assert.throws(
  () =>
    createJobRequestMessage(
      '00000000-0000-4000-8000-000000000043',
      {
        type: 'video',
        modelId: 'wan3.0-video',
        positivePrompt: 'Test prompt',
        numberOfMedia: 1,
        duration: 5,
        width: 1920,
        height: 1080,
        referenceTaskType: 'edit',
        referenceVideoUrls: ['https://cdn.example.com/v.mp4']
      },
      VIDEO_OPTIONS
    ),
  /referenceTaskType is supported only by HappyWan/
);

console.log('HappyWan video transport checks passed');
