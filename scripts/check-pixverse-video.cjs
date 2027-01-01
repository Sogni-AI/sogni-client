'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { EventEmitter } = require('node:events');
const createJobRequestMessageModule = require('../dist/Projects/createJobRequestMessage.js');
const createJobRequestMessage = createJobRequestMessageModule.default;
const { validatePixverseReferenceAssets } = createJobRequestMessageModule;
const ProjectsApi = require('../dist/Projects/index.js').default;
const ChatToolsApi = require('../dist/Chat/ChatTools.js').default;
const {
  PIXVERSE_ASSETS,
  getVideoAssetRequirements,
  getVideoWorkflowType,
  isExternalApiVideoModel,
  isPixverseModel,
  isVideoModel
} = require('../dist/Projects/utils/index.js');
const sdk = require('../dist/index.js');

const MODEL_ID = 'pixverse-v7';
const VIDEO_OPTIONS = {
  type: 'video',
  width: { min: 432, max: 3360, step: 2, default: 1280 },
  height: { min: 432, max: 2560, step: 2, default: 720 },
  sampler: { allowed: [], default: null },
  scheduler: { allowed: [], default: null }
};

function request(overrides = {}) {
  return createJobRequestMessage(
    '00000000-0000-4000-8000-000000000077',
    {
      type: 'video',
      modelId: MODEL_ID,
      positivePrompt: 'A cinematic aerial glide over a misty alpine valley at sunrise.',
      numberOfMedia: 1,
      duration: 5,
      width: 1280,
      height: 720,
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

// 1. Model identification & capability helpers.
assert.equal(typeof sdk.isPixverseModel, 'function');
assert.equal(isPixverseModel(MODEL_ID), true);
assert.equal(sdk.isPixverseModel(MODEL_ID), true);
assert.equal(isPixverseModel('pixverse-v7-pro'), true);
assert.equal(isPixverseModel('happywan'), false);
assert.equal(isPixverseModel('seedance-2-6'), false);
assert.equal(isVideoModel(MODEL_ID), true);
assert.equal(isExternalApiVideoModel(MODEL_ID), true);
assert.equal(getVideoWorkflowType(MODEL_ID), 't2v');
assert.deepEqual(getVideoAssetRequirements(MODEL_ID), PIXVERSE_ASSETS);
assert.deepEqual(getVideoAssetRequirements(MODEL_ID), {
  referenceImage: 'optional',
  referenceImageEnd: 'forbidden',
  referenceAudio: 'optional',
  referenceAudioIdentity: 'forbidden',
  referenceVideo: 'optional',
  referenceMask: 'forbidden'
});

// 2. Default T2V request: fixed 24fps, suppresses negativePrompt/steps/guidance/controlNet/detailer/watermark.
const base = request({
  negativePrompt: 'blurry',
  steps: 20,
  guidance: 7.5,
  seed: 12345,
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
assert.equal(base.keyFrames[0].seed, 12345);

// Prompt expansion: omitted stays undefined, Sogni Screenwriter works, vendor is rejected.
assert.equal(request().keyFrames[0].promptExtend, undefined);
assert.equal(request({ promptExtend: true }).keyFrames[0].promptExtend, true);
assert.equal(
  request({ promptExtend: true, promptExtendModel: 'sogni' }).keyFrames[0].promptExtendModel,
  'sogni'
);
assert.throws(
  () => request({ promptExtend: true, promptExtendModel: 'vendor' }),
  /promptExtendModel: "vendor" is not supported/
);

// 3. Duration boundaries: whole integers 3..60s at fixed 24fps.
assert.equal(request({ duration: 3 }).keyFrames[0].frames, 73);
assert.equal(request({ duration: 5 }).keyFrames[0].frames, 121);
assert.equal(request({ duration: 60 }).keyFrames[0].frames, 1441);
assert.throws(() => request({ duration: 2 }), /whole integer between 3 and 60/);
assert.throws(() => request({ duration: 61 }), /whole integer between 3 and 60/);
assert.throws(() => request({ duration: 5.5 }), /whole integer between 3 and 60/);
assert.throws(() => request({ fps: 30 }), /fixed at 24 fps/);

// 4. Resolutions: 480p (including ultrawide), 720p, 1080p, and 2K dimensions pass cleanly.
for (const [width, height, ratio] of [
  [854, 480, '16:9'],
  [992, 432, '21:9'],
  [1280, 720, '16:9'],
  [1920, 1080, '16:9'],
  [2560, 1440, '16:9'],
  [1440, 2560, '9:16'],
  [2400, 1600, '3:2'],
  [3360, 1440, '21:9']
]) {
  const kf = request({ width, height, ratio }).keyFrames[0];
  assert.equal(kf.width, width);
  assert.equal(kf.height, height);
  assert.equal(kf.ratio, ratio);
}

// 5. Audio toggle (`generateAudio` boolean supported; omitted stays undefined for server default true).
assert.equal(request().keyFrames[0].generateAudio, undefined);
assert.equal(request({ generateAudio: true }).keyFrames[0].generateAudio, true);
assert.equal(request({ generateAudio: false }).keyFrames[0].generateAudio, false);
assert.throws(() => request({ generateAudio: 'yes' }), /generateAudio must be a boolean/);

// 6. Modes: T2V, single-image I2V, and Fusion R2V (30 img / 5 vid / 5 aud / 40 total; audio-only Fusion allowed).
const i2v = request({
  referenceImage: new Blob(['first'], { type: 'image/png' })
});
assert.equal(i2v.keyFrames[0].hasReferenceImage, true);
assert.equal(i2v.keyFrames[0].hasReferenceImageEnd, undefined);

const maxFusion = request({
  referenceImageUrls: urls('image', 30, 'jpg'),
  referenceVideoUrls: urls('video', 5, 'mp4'),
  referenceAudioUrls: urls('audio', 5, 'mp3')
});
assert.equal(maxFusion.keyFrames[0].referenceImageURLs.length, 30);
assert.equal(maxFusion.keyFrames[0].referenceVideoURLs.length, 5);
assert.equal(maxFusion.keyFrames[0].referenceAudioURLs.length, 5);

const maxFusionWithInline = request({
  referenceImageUrls: urls('image', 30, 'jpg'),
  referenceVideo: new Blob(['vid'], { type: 'video/mp4' }),
  referenceVideoUrls: urls('video', 4, 'mp4'),
  referenceAudio: new Blob(['aud'], { type: 'audio/mpeg' }),
  referenceAudioUrls: urls('audio', 4, 'mp3')
});
assert.equal(maxFusionWithInline.keyFrames[0].hasReferenceImage, undefined);
assert.equal(maxFusionWithInline.keyFrames[0].referenceImageURLs.length, 30);
assert.equal(maxFusionWithInline.keyFrames[0].hasReferenceVideo, true);
assert.equal(maxFusionWithInline.keyFrames[0].referenceVideoURLs.length, 4);
assert.equal(maxFusionWithInline.keyFrames[0].hasReferenceAudio, true);
assert.equal(maxFusionWithInline.keyFrames[0].referenceAudioURLs.length, 4);

// Audio-only Fusion is allowed (both inline and URL).
const audioOnlyInline = request({
  referenceAudio: new Blob(['aud'], { type: 'audio/mpeg' })
});
assert.equal(audioOnlyInline.keyFrames[0].hasReferenceAudio, true);
const audioOnlyUrl = request({
  referenceAudioUrls: urls('audio', 2, 'mp3')
});
assert.equal(audioOnlyUrl.keyFrames[0].referenceAudioURLs.length, 2);

// Direct `validatePixverseReferenceAssets` unit assertions.
assert.doesNotThrow(() =>
  validatePixverseReferenceAssets({
    type: 'video',
    modelId: MODEL_ID,
    positivePrompt: 'Audio-driven scene',
    numberOfMedia: 1,
    duration: 10,
    referenceAudioUrls: urls('audio', 5, 'mp3')
  })
);
assert.throws(
  () =>
    validatePixverseReferenceAssets({
      type: 'video',
      modelId: MODEL_ID,
      positivePrompt: 'Too many images',
      numberOfMedia: 1,
      referenceImageUrls: urls('image', 31, 'jpg')
    }),
  /at most 30 reference images/
);
assert.throws(
  () =>
    validatePixverseReferenceAssets({
      type: 'video',
      modelId: MODEL_ID,
      positivePrompt: 'Inline + 30 URLs = 31 images',
      numberOfMedia: 1,
      referenceImage: new Blob(['img'], { type: 'image/png' }),
      referenceImageUrls: urls('image', 30, 'jpg')
    }),
  /at most 30 reference images/
);
assert.throws(
  () =>
    validatePixverseReferenceAssets({
      type: 'video',
      modelId: MODEL_ID,
      positivePrompt: 'Too many videos',
      numberOfMedia: 1,
      referenceVideoUrls: urls('video', 6, 'mp4')
    }),
  /at most 5 reference videos/
);
assert.throws(
  () =>
    validatePixverseReferenceAssets({
      type: 'video',
      modelId: MODEL_ID,
      positivePrompt: 'Inline + 5 URLs = 6 videos',
      numberOfMedia: 1,
      referenceVideo: new Blob(['vid'], { type: 'video/mp4' }),
      referenceVideoUrls: urls('video', 5, 'mp4')
    }),
  /at most 5 reference videos/
);
assert.throws(
  () =>
    validatePixverseReferenceAssets({
      type: 'video',
      modelId: MODEL_ID,
      positivePrompt: 'Too many audios',
      numberOfMedia: 1,
      referenceAudioUrls: urls('audio', 6, 'mp3')
    }),
  /at most 5 reference audio clips/
);
assert.throws(
  () =>
    validatePixverseReferenceAssets({
      type: 'video',
      modelId: MODEL_ID,
      positivePrompt: 'Inline + 5 URLs = 6 audios',
      numberOfMedia: 1,
      referenceAudio: new Blob(['aud'], { type: 'audio/mpeg' }),
      referenceAudioUrls: urls('audio', 5, 'mp3')
    }),
  /at most 5 reference audio clips/
);
assert.throws(
  () =>
    validatePixverseReferenceAssets({
      type: 'video',
      modelId: MODEL_ID,
      positivePrompt: '   ',
      numberOfMedia: 1
    }),
  /requires a non-empty prompt/
);

// 7. Unsupported options keep existing guards clean.
assert.throws(
  () => request({ outputFormat: 'mov' }),
  /MOV output is supported only by Seedance 2\.5, Seedance 2\.6, and HappyWan/
);
assert.throws(
  () => request({ returnLastFrame: true }),
  /Last-frame export is supported only by Seedance 2\.5, Seedance 2\.6, MiniMax H3, and HappyWan/
);
assert.throws(
  () => request({ referenceImageEnd: new Blob(['last'], { type: 'image/png' }) }),
  /does not support referenceImageEnd/
);
assert.throws(
  () => request({ referenceTaskType: 'reference' }),
  /referenceTaskType is supported only by HappyWan/
);
assert.throws(
  () => request({ seedanceTaskType: 'reference' }),
  /does not support seedanceTaskType/
);
assert.throws(
  () => request({ referenceFileUrl: 'https://cdn.example.com/brief.pdf' }),
  /does not support document or webpage references/
);
assert.throws(
  () => request({ referenceLinkUrl: 'https://example.com' }),
  /does not support document or webpage references/
);
assert.throws(() => request({ smartDuration: true }), /does not support smartDuration/);
assert.throws(() => request({ seed: 2_147_483_648 }), /0 through 2147483647/);

test('PixVerse random seed matches omission', () => {
  assert.deepEqual(request({ seed: -1 }).keyFrames[0], request().keyFrames[0]);
  assert.equal(request({ seed: 0 }).keyFrames[0].seed, 0);
  assert.throws(() => request({ seed: -2 }), /seed/);
});

const image = new Blob(['img'], { type: 'image/png' });
const [imageUrl] = urls('image', 1, 'jpg');
const [videoUrl] = urls('video', 1, 'mp4');
const [audioUrl] = urls('audio', 1, 'mp3');
for (const [label, params, error] of [
  ['anchor with audio', { referenceImage: image, referenceAudioUrls: [audioUrl] }, /start-frame/],
  ['anchor with images', { referenceImage: image, referenceImageUrls: [imageUrl] }, /start-frame/],
  ['anchor with video', { referenceImage: image, referenceVideo: new Blob(['v']) }, /start-frame/],
  ['blank image prompt', { positivePrompt: '', referenceImageUrls: [imageUrl] }, /non-empty prompt/],
  ['blank anchor prompt', { positivePrompt: '  ', referenceImage: image }, /non-empty prompt/],
  ['blank mixed prompt', { positivePrompt: '', referenceVideoUrls: [videoUrl], referenceAudioUrls: [audioUrl] }, /non-empty prompt/],
  ['duplicate video', { referenceVideoUrls: [videoUrl, videoUrl] }, /duplicate/],
  ['duplicate audio', { referenceAudioUrls: [audioUrl, ' ' + audioUrl] }, /duplicate/],
  ['adaptive ratio', { ratio: 'adaptive', referenceImage: image }, /ratio/],
  ['long prompt', { positivePrompt: 'a'.repeat(20001), referenceImage: image }, /20000/]
]) {
  test(`PixVerse rejects ${label} before upload`, async () => {
    const client = Object.assign(new EventEmitter(), { socket: new EventEmitter(), logger: {} });
    const api = new ProjectsApi({ client, eip712: {} });
    api.getModelOptions = async () => VIDEO_OPTIONS;
    api._processVideoAssets = async () => assert.fail('reached asset upload');
    await assert.rejects(api.create({
      type: 'video', modelId: MODEL_ID, positivePrompt: 'Pan', numberOfMedia: 1, ...params
    }), error);
  });
}

test('PixVerse accepts audio-only prompts, repeated images and supported ratios', () => {
  request({ positivePrompt: '', referenceAudioUrls: [audioUrl] });
  request({ positivePrompt: ' ', referenceAudio: new Blob(['a'], { type: 'audio/mpeg' }) });
  for (const ratio of ['16:9', '9:16', '4:3', '3:4', '1:1', '2:3', '3:2', '21:9']) {
    const frame = request({
      ratio, positivePrompt: 'a'.repeat(20000), referenceImageUrls: [imageUrl, imageUrl]
    }).keyFrames[0];
    assert.deepEqual(frame.referenceImageURLs, [imageUrl, imageUrl]);
    assert.equal(frame.ratio, ratio);
  }
});

test('PixVerse V7 asset config and chat tools', async (t) => {
  const projectsApi = Object.create(ProjectsApi.prototype);
  projectsApi._currentNetworkType = 'fast';
  projectsApi._supportedModels = { data: [] };

  const assetConfig = await projectsApi.getVideoAssetConfig(MODEL_ID);
  assert.equal(assetConfig.workflowType, 't2v');
  assert.deepEqual(assetConfig.assets, PIXVERSE_ASSETS);

  let capturedParams;
  let available = [MODEL_ID];
  const mockProjects = {
    async waitForModels() {
      return available.map((id) => ({ id, media: 'video', workerCount: 10 }));
    },
    async create(params) {
      capturedParams = params;
      const project = new EventEmitter();
      project.id = 'proj-pixverse-test';
      project.jobs = [];
      project.finished = false;
      project.waitForCompletion = async () => ['https://cdn.sogni.ai/pixverse.mp4'];
      project.cancel = async () => {};
      return project;
    }
  };
  const chatTools = new ChatToolsApi(mockProjects);
  const sampleVideoUri = `data:video/mp4;base64,${Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]).toString('base64')}`;
  const sampleAudioUri = `data:audio/mpeg;base64,${Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]).toString('base64')}`;

  const generate = (args, mediaContext) => {
    capturedParams = undefined;
    return chatTools.execute({
      id: 'call_pv', type: 'function',
      function: {
        name: 'generate_video',
        arguments: JSON.stringify({ prompt: 'Pan', videoModel: 'pixverse', ...args })
      }
    }, { mediaContext });
  };

  // A short name resolves before the tool schema, which lists exact IDs, is checked.
  const shortName = await generate({ duration: 10, generateAudio: false });
  assert.equal(shortName.success, true, shortName.error);
  assert.equal(capturedParams.modelId, MODEL_ID);
  assert.equal(capturedParams.duration, 10);
  assert.equal(capturedParams.generateAudio, false);

  // video_to_video with pixverse-v7 skips animate-move mode and forwards referenceVideo cleanly.
  capturedParams = undefined;
  const v2vOk = await chatTools.execute({
    id: 'call_pv_v2v',
    type: 'function',
    function: {
      name: 'video_to_video',
      arguments: JSON.stringify({
        prompt: 'Fuse the camera motion of the reference video into a rainy cyberpunk alley.',
        videoModel: 'pixverse-v7',
        reference_video_url: sampleVideoUri,
        duration: 8
      })
    }
  });
  assert.equal(v2vOk.success, true, v2vOk.error);
  assert.equal(capturedParams.modelId, MODEL_ID);
  assert.equal(capturedParams.duration, 8);
  assert.equal(capturedParams.fps, 24);
  assert.equal(capturedParams.width, 1280);
  assert.equal(capturedParams.height, 720);
  assert.equal(capturedParams.controlNet, undefined);

  // sound_to_video audio-only Fusion with pixverse-v7 resolves cleanly.
  capturedParams = undefined;
  const s2vOk = await chatTools.execute({
    id: 'call_pv_s2v',
    type: 'function',
    function: {
      name: 'sound_to_video',
      arguments: JSON.stringify({
        prompt: 'A jazz quartet performing under warm club lights in sync with the soundtrack.',
        videoModel: 'pixverse-v7',
        reference_audio_url: sampleAudioUri,
        duration: 6
      })
    }
  });
  assert.equal(s2vOk.success, true, s2vOk.error);
  assert.equal(capturedParams.modelId, MODEL_ID);
  assert.equal(capturedParams.duration, 6);
  assert.equal(capturedParams.fps, 24);

  for (const [kind, mediaContext] of [
    ['Video', { videos: [videoUrl], uploadedVideos: [sampleVideoUri, videoUrl + '?b'] }],
    ['Audio', { audio: [audioUrl], uploadedAudio: [sampleAudioUri, audioUrl + '?b'] }]
  ]) {
    await t.test(`PixVerse preserves ${kind} indices or fails before project creation`, async () => {
      const key = 'reference' + kind;
      const url = kind === 'Video' ? videoUrl : audioUrl;
      const run = (indices) => generate({ [key + 'Indices']: indices }, mediaContext);
      const remote = await run([-2, 0]);
      assert.equal(remote.success, true, remote.error);
      assert.deepEqual(capturedParams[key + 'Urls'], [url + '?b', url]);
      const first = await run([-1, 0, -2]);
      assert.equal(first.success, true, first.error);
      assert.ok(capturedParams[key] instanceof Blob);
      assert.deepEqual(capturedParams[key + 'Urls'], [url, url + '?b']);
      const mixed = await run([0, -1]);
      assert.equal(mixed.success, false);
      assert.match(mixed.error, new RegExp('inline ' + kind + '.*first', 'i'));
      assert.equal(capturedParams, undefined);
    });
  }

  await t.test('a named resolution sets the PixVerse size, and explicit pixels win', async () => {
    const size = async (args) => {
      const result = await generate(args);
      assert.equal(result.success, true, result.error);
      return [capturedParams.width, capturedParams.height];
    };
    assert.deepEqual(await size({ targetResolution: 480 }), [854, 480]);
    assert.deepEqual(await size({ targetResolution: 1440 }), [2560, 1440]);
    assert.deepEqual(await size({}), [1280, 720]);
    assert.deepEqual(await size({ targetResolution: 480, width: 1920, height: 1080 }), [1920, 1080]);
  });

  await t.test('unavailable explicit PixVerse fails without changing other model fallbacks', async () => {
    available = ['ltx23-22b-fp8_t2v_distilled'];
    const other = await generate({ videoModel: 'happywan' });
    assert.equal(other.success, true, other.error);
    assert.equal(capturedParams.modelId, available[0]);
    for (const videoModel of ['pixverse', MODEL_ID, 'pixversev7']) {
      const result = await generate({ videoModel });
      assert.equal(result.success, false);
      assert.match(result.error, /PixVerse.*unavailable/i);
      assert.equal(capturedParams, undefined);
    }
    available = [];
    assert.match((await generate({})).error, /PixVerse.*unavailable/i);
  });
});
