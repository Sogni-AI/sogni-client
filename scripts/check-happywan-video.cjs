'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const createJobRequestMessage = require('../dist/Projects/createJobRequestMessage.js').default;
const ProjectsApi = require('../dist/Projects/index.js').default;
const ChatToolsApi = require('../dist/Chat/ChatTools.js').default;
const {
  HAPPYWAN_ASSETS,
  getVideoAssetRequirements,
  isExternalApiVideoModel,
  isHappywanModel,
  isHappywanUncensoredModel,
  isVideoModel,
  getVideoWorkflowType
} = require('../dist/Projects/utils/index.js');
const {
  animatePhotoTool,
  extendVideoTool,
  generateVideoTool,
  replaceVideoSegmentTool,
  soundToVideoTool,
  videoToVideoTool
} = require('../dist/Chat/tools.js');
const sdk = require('../dist/index.js');

const MODELS = [
  'happywan',
  'happywan-prime',
  'happywan-uncensored',
  'happywan-prime-uncensored'
];
const UNCENSORED_MODELS = new Set(['happywan-uncensored', 'happywan-prime-uncensored']);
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
assert.equal(typeof sdk.isHappywanUncensoredModel, 'function');

for (const modelId of MODELS) {
  assert.equal(isHappywanModel(modelId), true);
  assert.equal(sdk.isHappywanModel(modelId), true);
  assert.equal(isHappywanUncensoredModel(modelId), UNCENSORED_MODELS.has(modelId));
  assert.equal(sdk.isHappywanUncensoredModel(modelId), UNCENSORED_MODELS.has(modelId));
  assert.equal(isVideoModel(modelId), true);
  assert.equal(isExternalApiVideoModel(modelId), true);
  assert.equal(getVideoWorkflowType(modelId), 't2v');
  assert.deepEqual(getVideoAssetRequirements(modelId), HAPPYWAN_ASSETS);
  assert.deepEqual(getVideoAssetRequirements(modelId), {
    referenceImage: 'optional',
    referenceImageEnd: 'optional',
    referenceAudio: 'optional',
    referenceAudioIdentity: 'forbidden',
    referenceVideo: 'optional',
    referenceMask: 'forbidden'
  });

  for (const tool of [
    generateVideoTool,
    animatePhotoTool,
    soundToVideoTool,
    videoToVideoTool,
    extendVideoTool,
    replaceVideoSegmentTool
  ]) {
    assert.ok(
      tool.function.parameters.properties.videoModel.enum.includes(modelId),
      `${tool.function.name} does not expose ${modelId}`
    );
  }

  // Default T2V request: fixed 24fps, suppresses negativePrompt/steps/guidance/controlNet/detailer/watermark
  // while forwarding unified promptExtend (for server-side Sogni Screenwriter opt-in/opt-out).
  // Uncensored variants also omit seed on the wire (while standard/prime preserve existing behavior).
  const base = request(modelId, {
    negativePrompt: 'blurry',
    steps: 20,
    guidance: 7.5,
    seed: 12345,
    controlNet: { name: 'depth', strength: 0.8 },
    detailerStrength: 0.6,
    promptExtend: false,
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
  assert.equal(base.keyFrames[0].promptExtend, false);
  assert.equal(base.keyFrames[0].watermark, undefined);
  // Omitting promptExtend leaves it undefined (backwards-compatible default).
  assert.equal(request(modelId).keyFrames[0].promptExtend, undefined);
  // Opt-in Sogni Screenwriter expansion works; vendor expansion is rejected cleanly.
  assert.equal(request(modelId, { promptExtend: true }).keyFrames[0].promptExtend, true);
  assert.equal(
    request(modelId, { promptExtend: true, promptExtendModel: 'sogni' }).keyFrames[0].promptExtendModel,
    'sogni'
  );
  assert.throws(
    () => request(modelId, { promptExtend: true, promptExtendModel: 'vendor' }),
    /promptExtendModel: "vendor" is not supported/
  );
  if (UNCENSORED_MODELS.has(modelId)) {
    assert.equal(base.keyFrames[0].seed, undefined);
    assert.equal('seed' in base.keyFrames[0], false);
  } else {
    assert.equal(base.keyFrames[0].seed, 12345);
  }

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

  // First + last frame anchors AND last-frame-only are supported.
  const flf = request(modelId, {
    referenceImage: new Blob(['first'], { type: 'image/png' }),
    referenceImageEnd: new Blob(['last'], { type: 'image/png' })
  });
  assert.equal(flf.keyFrames[0].hasReferenceImage, true);
  assert.equal(flf.keyFrames[0].hasReferenceImageEnd, true);

  const lastOnly = request(modelId, {
    referenceImageEnd: new Blob(['last'], { type: 'image/png' })
  });
  assert.equal(lastOnly.keyFrames[0].hasReferenceImage, undefined);
  assert.equal(lastOnly.keyFrames[0].hasReferenceImageEnd, true);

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

  // Edit still allows optional loose reference images and audio alongside the reference video.
  const editWithMedia = request(modelId, {
    referenceVideoUrls: ['https://cdn.example.com/source.mp4'],
    referenceImageUrls: ['https://cdn.example.com/style.jpg'],
    referenceAudioUrls: ['https://cdn.example.com/track.mp3'],
    referenceTaskType: 'edit'
  });
  assert.equal(editWithMedia.keyFrames[0].referenceTaskType, 'edit');
  assert.deepEqual(editWithMedia.keyFrames[0].referenceImageURLs, ['https://cdn.example.com/style.jpg']);
  assert.deepEqual(editWithMedia.keyFrames[0].referenceAudioURLs, ['https://cdn.example.com/track.mp3']);

  // Error cases.
  assert.throws(
    () =>
      request(modelId, {
        referenceVideoUrls: ['https://cdn.example.com/source.mp4'],
        referenceImageUrls: ['https://cdn.example.com/style.jpg'],
        referenceTaskType: 'extend'
      }),
    /HappyWan extend accepts reference videos only/
  );
  assert.throws(
    () =>
      request(modelId, {
        referenceVideoUrls: ['https://cdn.example.com/source.mp4'],
        referenceAudioUrls: ['https://cdn.example.com/track.mp3'],
        referenceTaskType: 'extend'
      }),
    /HappyWan extend accepts reference videos only/
  );
  assert.throws(
    () =>
      request(modelId, {
        referenceVideoUrls: ['https://cdn.example.com/source.mp4'],
        referenceAudio: new Blob(['audio'], { type: 'audio/mpeg' }),
        referenceTaskType: 'extend'
      }),
    /HappyWan extend accepts reference videos only/
  );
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

// Hosted schema checks for animate_photo & extend_video export options.
assert.deepEqual(animatePhotoTool.function.parameters.properties.outputFormat.enum, ['mp4', 'mov']);
assert.equal(animatePhotoTool.function.parameters.properties.returnLastFrame.type, 'boolean');
assert.deepEqual(extendVideoTool.function.parameters.properties.outputFormat.enum, ['mp4', 'mov']);
assert.equal(extendVideoTool.function.parameters.properties.returnLastFrame.type, 'boolean');
assert.equal(extendVideoTool.function.parameters.properties.generateAudio.type, 'boolean');
assert.equal(videoToVideoTool.function.parameters.properties.duration.maximum, 45);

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

async function checkEstimateAndChatTools() {
  // 1. estimateVideoCost forwards referenceTaskType & getVideoAssetConfig returns optional capabilities.
  const estimateRequests = [];
  const fakeSocket = {
    network: 'fast',
    async get(url) {
      estimateRequests.push(url);
      return {
        quote: {
          project: { costInToken: 100, costInUSD: 0.5, costInSpark: 100, costInSogni: 0 }
        }
      };
    }
  };
  const projectsApi = Object.create(ProjectsApi.prototype);
  projectsApi.client = { socket: fakeSocket };
  projectsApi._currentNetworkType = 'fast';
  projectsApi._supportedModels = { data: [] };

  await projectsApi.estimateVideoCost({
    tokenType: 'spark',
    model: 'happywan-prime',
    width: 1280,
    height: 720,
    duration: 5,
    fps: 24,
    numberOfMedia: 1,
    referenceVideoDurationSeconds: 5,
    referenceTaskType: 'edit'
  });
  assert.equal(estimateRequests.length, 1);
  assert.match(estimateRequests[0], /referenceTaskType=edit/);
  assert.match(estimateRequests[0], /referenceVideoDurationSeconds=5/);

  for (const modelId of MODELS) {
    const assetConfig = await projectsApi.getVideoAssetConfig(modelId);
    assert.equal(assetConfig.workflowType, 't2v');
    assert.deepEqual(assetConfig.assets, HAPPYWAN_ASSETS);
  }

  // 2. ChatToolsApi direct execution checks for HappyWan frame-anchor vs loose-ref isolation.
  let capturedParams;
  const mockProjects = {
    async waitForModels() {
      return [
        { id: 'happywan', media: 'video', workerCount: 10 },
        { id: 'happywan-prime', media: 'video', workerCount: 10 },
        { id: 'happywan-uncensored', media: 'video', workerCount: 10 },
        { id: 'happywan-prime-uncensored', media: 'video', workerCount: 10 }
      ];
    },
    async create(params) {
      capturedParams = params;
      const project = new EventEmitter();
      project.id = 'proj-happywan-test';
      project.jobs = [];
      project.finished = false;
      project.waitForCompletion = async () => ['https://cdn.sogni.ai/happywan.mp4'];
      project.cancel = async () => {};
      return project;
    }
  };
  const chatTools = new ChatToolsApi(mockProjects);
  const sampleVideoUri = `data:video/mp4;base64,${Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]).toString('base64')}`;
  const sampleAudioUri = `data:audio/mpeg;base64,${Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]).toString('base64')}`;
  const sampleImageUri = `data:image/png;base64,${Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]).toString('base64')}`;

  // video_to_video defaults referenceTaskType to 'edit' and routes HTTPS image into referenceImageUrls.
  capturedParams = undefined;
  const v2vOk = await chatTools.execute({
    id: 'call_hw_v2v',
    type: 'function',
    function: {
      name: 'video_to_video',
      arguments: JSON.stringify({
        prompt: 'Restyle Video 1 to match the palette of Image 1.',
        videoModel: 'happywan-prime',
        reference_video_url: sampleVideoUri,
        reference_image_url: 'https://cdn.example.com/style.png'
      })
    }
  });
  assert.equal(v2vOk.success, true, v2vOk.error);
  assert.equal(capturedParams.modelId, 'happywan-prime');
  assert.equal(capturedParams.referenceTaskType, 'edit');
  assert.equal(capturedParams.referenceImage, undefined);
  assert.deepEqual(capturedParams.referenceImageUrls, ['https://cdn.example.com/style.png']);

  // video_to_video refuses local inline image alongside referenceVideo for HappyWan.
  const v2vBad = await chatTools.execute({
    id: 'call_hw_v2v_bad',
    type: 'function',
    function: {
      name: 'video_to_video',
      arguments: JSON.stringify({
        prompt: 'Restyle Video 1.',
        videoModel: 'happywan',
        reference_video_url: sampleVideoUri,
        reference_image_url: sampleImageUri
      })
    }
  });
  assert.equal(v2vBad.success, false);
  assert.match(v2vBad.error, /pass an HTTPS image URL/);

  // sound_to_video forwards ratio and routes HTTPS image into referenceImageUrls (never referenceImage).
  capturedParams = undefined;
  const s2vOk = await chatTools.execute({
    id: 'call_hw_s2v',
    type: 'function',
    function: {
      name: 'sound_to_video',
      arguments: JSON.stringify({
        prompt: 'Animate Image 1 in sync with Audio 1.',
        videoModel: 'happywan',
        ratio: '21:9',
        reference_audio_url: sampleAudioUri,
        reference_image_url: 'https://cdn.example.com/still.png'
      })
    }
  });
  assert.equal(s2vOk.success, true, s2vOk.error);
  assert.equal(capturedParams.ratio, '21:9');
  assert.equal(capturedParams.referenceImage, undefined);
  assert.deepEqual(capturedParams.referenceImageUrls, ['https://cdn.example.com/still.png']);

  // sound_to_video refuses local inline image mixed with referenceAudio on HappyWan.
  const s2vBad = await chatTools.execute({
    id: 'call_hw_s2v_bad',
    type: 'function',
    function: {
      name: 'sound_to_video',
      arguments: JSON.stringify({
        prompt: 'Sync to Audio 1.',
        videoModel: 'happywan',
        reference_audio_url: sampleAudioUri,
        reference_image_url: sampleImageUri
      })
    }
  });
  assert.equal(s2vBad.success, false);
  assert.match(s2vBad.error, /pass HTTPS image URLs/);

  // generate_video refuses mixing local inline image and HTTPS referenceImageUrls for HappyWan.
  const genMixed = await chatTools.execute(
    {
      id: 'call_hw_gen_mixed',
      type: 'function',
      function: {
        name: 'generate_video',
        arguments: JSON.stringify({
          prompt: 'Combine Image 1 and Image 2.',
          videoModel: 'happywan',
          referenceImageIndices: [0, 1]
        })
      }
    },
    {
      mediaContext: {
        images: [sampleImageUri, 'https://cdn.example.com/ref.png']
      }
    }
  );
  assert.equal(genMixed.success, false);
  assert.match(genMixed.error, /cannot mix an inline frame-anchor image with HTTPS referenceImageUrls/);
}

checkEstimateAndChatTools()
  .then(() => console.log('HappyWan video transport, estimate, asset-config, and chat-tool checks passed'))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
