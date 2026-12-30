'use strict';
/**
 * MiniMax H3 video extension: a text-to-video job that carries `referenceVideo`
 * continues that video from its last 22 frames and their audio. Runs against
 * compiled output so it also checks the published API shape.
 *
 * - Standard, Balanced and FastH3 text-to-video and FastH3 two-stage accept an
 *   optional referenceVideo and every other entry of their table matches generic
 *   t2v; LightX2V Turbo, non-H3 t2v models and other H3 workflows still forbid one;
 * - the source rides as the unnumbered referenceVideo upload with
 *   hasReferenceVideo (the flag sogni-socket reads as an extension), and a job
 *   without one is unchanged; extendOutput ('extended' by default, or
 *   'continuation') is sent only with a source, and only when asked;
 * - external video URLs stay refused, because the worker needs a Sogni upload;
 * - estimateVideoCost sends hasVideoInput=1 with the source, so the quote
 *   prices the extension the job is charged for.
 */
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const createJobRequestMessage = require('../dist/Projects/createJobRequestMessage.js').default;
const {
  getVideoAssetRequirements,
  isMinimaxH3ExtendModel,
  isMinimaxH3PrismExtendRequest,
  MINIMAX_H3_R2V_ASSETS,
  MINIMAX_H3_T2V_ASSETS,
  VIDEO_WORKFLOW_ASSETS
} = require('../dist/Projects/utils/index.js');
const ProjectsApi = require('../dist/Projects/index.js').default;

const EXTEND_ID = 'minimax-h3-fastvideo-int8_t2v_turbo';
const PRISM_ID = 'minimax-h3-prism-int8_r2v';
const PRISM_2STAGE_ID = 'minimax-h3-prism-int8_r2v_2stage';
const SINGULARITY_V3_ID = 'minimax-h3-singularity-v3-int8_r2v';
const SINGULARITY_V3_2STAGE_ID = 'minimax-h3-singularity-v3-int8_r2v_2stage';
const PRISM_EXTEND_IDS = [
  PRISM_ID,
  PRISM_2STAGE_ID,
  SINGULARITY_V3_ID,
  SINGULARITY_V3_2STAGE_ID
];
const EXTEND_MODEL_LABEL = {
  [PRISM_ID]: 'MiniMax H3 Prism',
  [PRISM_2STAGE_ID]: 'MiniMax H3 Prism',
  [SINGULARITY_V3_ID]: 'MiniMax H3 Singularity V3',
  [SINGULARITY_V3_2STAGE_ID]: 'MiniMax H3 Singularity V3'
};
const EXTEND_IDS = [
  'minimax-h3-fl2va-fp8_t2v',
  'minimax-h3-fl2va-fp8_t2v_balanced',
  EXTEND_ID,
  'minimax-h3-fastvideo-int8_t2v_turbo_2stage'
];
// Each tier pins its own step count.
const STEPS = {
  'minimax-h3-fl2va-fp8_t2v': 20,
  'minimax-h3-fl2va-fp8_t2v_balanced': 8,
  'minimax-h3-fl2va-fp8_t2v_turbo': 4,
  [EXTEND_ID]: 4,
  'minimax-h3-fastvideo-int8_t2v_turbo_2stage': 4,
  [PRISM_ID]: 8,
  [PRISM_2STAGE_ID]: 8,
  [SINGULARITY_V3_ID]: 8,
  [SINGULARITY_V3_2STAGE_ID]: 8
};
const options = {
  type: 'video',
  steps: { min: 4, max: 4, step: 1, default: 4 },
  guidance: { min: 1, max: 1, step: 1, default: 1 },
  fps: { allowed: [24], default: 24 },
  sampler: { allowed: [], default: null },
  scheduler: { allowed: ['simple'], default: 'simple' }
};
const params = (overrides = {}) => ({
  type: 'video',
  modelId: 'minimax-h3-fastvideo-int8_t2v_turbo',
  numberOfMedia: 1,
  positivePrompt: 'The vendor laughs and hands her the bowl.',
  frames: 141,
  width: 1344,
  height: 768,
  steps: 4,
  guidance: 1,
  scheduler: 'simple',
  ...overrides
});
const keyFrame = (overrides) => {
  const steps = overrides.steps ?? STEPS[overrides.modelId ?? EXTEND_ID];
  const stepOptions = { ...options, steps: { min: steps, max: steps, step: 1, default: steps } };
  return createJobRequestMessage('h3-extend', params({ ...overrides, steps }), stepOptions)
    .keyFrames[0];
};

for (const modelId of EXTEND_IDS) {
  assert.equal(isMinimaxH3ExtendModel(modelId), true, `${modelId} extends`);
  assert.equal(
    getVideoAssetRequirements(modelId),
    MINIMAX_H3_T2V_ASSETS,
    `${modelId} uses the extension table`
  );
  assert.equal(
    keyFrame({ modelId, referenceVideo: Buffer.from('v') }).hasReferenceVideo,
    true,
    `${modelId} carries a source`
  );
}
for (const modelId of [
  'minimax-h3-fastvideo-int8_i2v_turbo_2stage',
  'minimax-h3-fastvideo-int8_a2v_turbo',
  'minimax-h3-ref2va-fp8_r2v_turbo',
  'minimax-h3-ref2va-fp8_r2v_balanced',
  'minimax-h3-fastvideo-omni-int8_r2v_turbo'
]) {
  assert.equal(isMinimaxH3ExtendModel(modelId), false, `${modelId} does not extend`);
}
// T2V extend continues refusing other uploads alongside referenceVideo.
assert.throws(
  () => keyFrame({ referenceVideo: Buffer.from('v'), contextImages: [Buffer.from('img')] }),
  /contextImages is supported only by the MiniMax H3 r2v workflow/
);
assert.throws(
  () => keyFrame({ referenceVideo: Buffer.from('v'), referenceAudio: Buffer.from('a') }),
  /t2v workflow does not support referenceAudio/
);
assert.throws(
  () => keyFrame({ referenceVideo: Buffer.from('v'), referenceImage: Buffer.from('img') }),
  /t2v workflow does not support referenceImage/
);

// --- Prism video extension (opt-in via extendOutput alongside referenceVideo) ---------------
const mp4 = Buffer.concat([
  Buffer.from([0x00, 0x00, 0x00, 0x18]),
  Buffer.from('ftypisom'),
  Buffer.alloc(16)
]);
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const mp3 = Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00]);
const wav = Buffer.from('RIFF\x24\x00\x00\x00WAVEfmt ', 'latin1');

for (const modelId of PRISM_EXTEND_IDS) {
  assert.equal(isMinimaxH3ExtendModel(modelId), true, `${modelId} extends`);
  assert.equal(
    getVideoAssetRequirements(modelId),
    MINIMAX_H3_R2V_ASSETS,
    `${modelId} keeps its r2v asset table`
  );
  assert.equal(
    isMinimaxH3PrismExtendRequest({ modelId, referenceVideo: mp4, extendOutput: 'extended' }),
    true
  );
  assert.equal(isMinimaxH3PrismExtendRequest({ modelId, referenceVideo: mp4 }), false);
  assert.equal(isMinimaxH3PrismExtendRequest({ modelId, extendOutput: 'extended' }), false);

  // Source-only Prism extend (both delivery modes): unnumbered hasReferenceVideo + extendOutput.
  for (const extendOutput of ['extended', 'continuation']) {
    const frame = keyFrame({
      modelId,
      referenceVideo: mp4,
      extendOutput,
      disableNSFWFilter: true
    });
    assert.equal(
      frame.hasReferenceVideo,
      true,
      `${modelId} ${extendOutput} sets hasReferenceVideo`
    );
    assert.equal(frame.extendOutput, extendOutput);
    assert.deepEqual(
      Object.keys(frame).filter((key) => /^hasReferenceVideo\d/.test(key)),
      [],
      `${modelId} extend must not emit numbered hasReferenceVideo slots`
    );
  }

  // Prism extend with contextImages (1..9), referenceAudio/referenceAudios (1..3), and loras.
  const rich = keyFrame({
    modelId,
    referenceVideo: mp4,
    extendOutput: 'continuation',
    contextImages: Array.from({ length: 9 }, () => png),
    referenceAudio: mp3,
    referenceAudios: [wav, mp3],
    loras: ['h3-realism-people-t2v-i2v-r2v'],
    loraStrengths: [0.8],
    referenceVideoCompression: 'none',
    keyframes: [],
    referenceVideos: [],
    disableNSFWFilter: true
  });
  assert.equal(rich.hasReferenceVideo, true);
  assert.equal(rich.extendOutput, 'continuation');
  assert.equal(rich.hasReferenceImage, undefined);
  assert.equal(rich.hasReferenceAudio, undefined);
  assert.deepEqual(
    Object.keys(rich).filter((key) => /^hasReferenceVideo\d/.test(key)),
    []
  );
  for (let i = 1; i <= 9; i += 1) {
    assert.equal(rich[`hasContextImage${i}`], true, `${modelId} hasContextImage${i}`);
  }
  for (let i = 1; i <= 3; i += 1) {
    assert.equal(rich[`hasReferenceAudio${i}`], true, `${modelId} hasReferenceAudio${i}`);
  }
  assert.deepEqual(rich.loras, ['h3-realism-people-t2v-i2v-r2v']);
  assert.deepEqual(rich.loraStrengths, [0.8]);

  // Refusals on Prism and Singularity V3 extend.
  const modelLabel = EXTEND_MODEL_LABEL[modelId];
  assert.throws(
    () => keyFrame({ modelId, extendOutput: 'continuation' }),
    /applies only to a MiniMax H3 video extension/
  );
  assert.throws(
    () => keyFrame({ modelId, referenceImage: png, extendOutput: 'extended' }),
    /applies only to a MiniMax H3 video extension/
  );
  assert.throws(
    () => keyFrame({ modelId, referenceVideos: [mp4], extendOutput: 'extended' }),
    /applies only to a MiniMax H3 video extension/
  );
  assert.throws(
    () => keyFrame({ modelId, referenceVideo: mp4, extendOutput: 'both' }),
    /extendOutput must be 'extended'/
  );
  assert.throws(
    () => keyFrame({ modelId, referenceVideo: mp4, extendOutput: 'extended', referenceImage: png }),
    { message: new RegExp(`^${modelLabel} video extension does not support referenceImage`) }
  );
  assert.throws(
    () =>
      keyFrame({
        modelId,
        referenceVideo: mp4,
        extendOutput: 'extended',
        referenceImageEnd: png
      }),
    { message: new RegExp(`^${modelLabel} video extension does not support referenceImageEnd`) }
  );
  assert.throws(
    () =>
      keyFrame({
        modelId,
        referenceVideo: mp4,
        extendOutput: 'extended',
        referenceVideos: [mp4]
      }),
    {
      message: new RegExp(`^${modelLabel} video extension does not support numbered referenceVideos`)
    }
  );
  assert.throws(
    () =>
      keyFrame({
        modelId,
        referenceVideo: mp4,
        extendOutput: 'extended',
        referenceVideoDurations: [5]
      }),
    {
      message: new RegExp(`^${modelLabel} video extension does not support referenceVideoDurations`)
    }
  );
  assert.throws(
    () =>
      keyFrame({
        modelId,
        referenceVideo: mp4,
        extendOutput: 'extended',
        referenceVideoCompression: 'vpack'
      }),
    /VPack requires an uploaded reference video/
  );
  assert.throws(
    () =>
      keyFrame({
        modelId,
        referenceVideo: mp4,
        extendOutput: 'extended',
        alignReferenceVideoAudio: true
      }),
    /alignReferenceVideoAudio requires an uploaded MiniMax H3 r2v reference video/
  );
  assert.equal(
    keyFrame({
      modelId,
      referenceVideo: mp4,
      extendOutput: 'extended',
      alignReferenceVideoAudio: false,
      disableNSFWFilter: true
    }).alignReferenceVideoAudio,
    undefined
  );
  assert.throws(
    () =>
      keyFrame({
        modelId,
        referenceVideo: mp4,
        extendOutput: 'extended',
        keyframes: [{ image: png, frameIndex: 72 }]
      }),
    { message: new RegExp(`^${modelLabel} video extension does not support keyframes`) }
  );
  assert.throws(
    () =>
      keyFrame({
        modelId,
        referenceVideo: mp4,
        extendOutput: 'extended',
        keyframeImages: [png]
      }),
    { message: new RegExp(`^${modelLabel} video extension does not support keyframes`) }
  );
  assert.throws(
    () =>
      keyFrame({
        modelId,
        referenceVideo: mp4,
        extendOutput: 'extended',
        keyframeFrameIndices: [72]
      }),
    { message: new RegExp(`^${modelLabel} video extension does not support keyframes`) }
  );
  assert.throws(
    () =>
      keyFrame({
        modelId,
        referenceVideo: mp4,
        extendOutput: 'extended',
        contextImages: Array.from({ length: 10 }, () => png)
      }),
    /at most 9 uploaded reference images/
  );
  assert.throws(
    () =>
      keyFrame({
        modelId,
        referenceVideo: mp4,
        extendOutput: 'extended',
        referenceAudio: mp3,
        referenceAudios: [wav, mp3, wav]
      }),
    /at most 3 uploaded reference audios/
  );
  assert.throws(
    () =>
      keyFrame({
        modelId,
        referenceVideo: mp4,
        extendOutput: 'extended',
        referenceImageUrls: ['https://example.com/a.png']
      }),
    /MiniMax H3 r2v does not accept referenceImageUrls/
  );
  assert.throws(
    () =>
      keyFrame({
        modelId,
        referenceVideo: mp4,
        extendOutput: 'extended',
        referenceAudioIdentity: mp3
      }),
    /r2v workflow does not support referenceAudioIdentity/
  );

  // Non-extend Prism/Singularity V3 R2V (extendOutput omitted) stays 100% unchanged on numbered referenceVideo1.
  const isOneStage = modelId === PRISM_ID || modelId === SINGULARITY_V3_ID;
  const r2vPlain = keyFrame({
    modelId,
    referenceVideo: mp4,
    referenceImage: png,
    contextImages: [png],
    referenceVideos: [mp4],
    referenceVideoDurations: [5, 4],
    keyframes: [{ image: png, frameIndex: 72 }],
    ...(isOneStage ? { referenceVideoCompression: 'vpack' } : {})
  });
  assert.equal(r2vPlain.hasReferenceVideo, undefined);
  assert.equal(r2vPlain.hasReferenceVideo1, true);
  assert.equal(r2vPlain.hasReferenceVideo2, true);
  assert.equal(r2vPlain.referenceVideo1DurationSeconds, 5);
  assert.equal(r2vPlain.referenceVideo2DurationSeconds, 4);
  assert.equal(r2vPlain.hasReferenceImage, true);
  assert.equal(r2vPlain.hasContextImage2, true);
  assert.equal(r2vPlain.hasKeyframeImage1, true);
  assert.deepEqual(r2vPlain.keyframeFrameIndices, [72]);
  assert.equal(r2vPlain.extendOutput, undefined);
  if (isOneStage) {
    assert.equal(r2vPlain.referenceVideoCompression, 'vpack');
  }
}
// LightX2V Turbo lost the source a few frames after the join in testing, so it still refuses one.
const LIGHTX2V_TURBO = 'minimax-h3-fl2va-fp8_t2v_turbo';
assert.equal(isMinimaxH3ExtendModel(LIGHTX2V_TURBO), false);
assert.equal(getVideoAssetRequirements(LIGHTX2V_TURBO).referenceVideo, 'forbidden');
assert.throws(
  () => keyFrame({ modelId: LIGHTX2V_TURBO, referenceVideo: Buffer.from('v') }),
  /referenceVideo/
);
assert.deepEqual(
  { ...MINIMAX_H3_T2V_ASSETS, referenceVideo: VIDEO_WORKFLOW_ASSETS.t2v.referenceVideo },
  VIDEO_WORKFLOW_ASSETS.t2v,
  'only referenceVideo differs from generic t2v'
);
assert.equal(MINIMAX_H3_T2V_ASSETS.referenceVideo, 'optional');
assert.equal(
  VIDEO_WORKFLOW_ASSETS.t2v.referenceVideo,
  'forbidden',
  'generic t2v still forbids a video'
);
assert.equal(getVideoAssetRequirements('wan_v2.2-14b-fp8_t2v').referenceVideo, 'forbidden');
for (const modelId of ['minimax-h3-fastvideo-int8_i2v_turbo', 'minimax-h3-fl2va-fp8_flf2v']) {
  assert.equal(
    getVideoAssetRequirements(modelId).referenceVideo,
    'forbidden',
    `${modelId} forbids a video`
  );
}

// The source rides as the unnumbered referenceVideo upload.
const source = Buffer.from('source video');
const extended = keyFrame({ referenceVideo: source });
assert.equal(extended.hasReferenceVideo, true);
// Delivery: left to the default (the whole extended video) unless asked; the new footage alone on request.
assert.equal(extended.extendOutput, undefined, 'the default delivery is not sent');
assert.equal(
  keyFrame({ referenceVideo: source, extendOutput: 'continuation' }).extendOutput,
  'continuation'
);
assert.equal(
  keyFrame({ referenceVideo: source, extendOutput: 'extended' }).extendOutput,
  'extended'
);
assert.throws(
  () => keyFrame({ referenceVideo: source, extendOutput: 'both' }),
  /extendOutput must be 'extended'/
);
assert.throws(
  () => keyFrame({ extendOutput: 'continuation' }),
  /applies only to a MiniMax H3 video extension/
);
assert.throws(
  () =>
    keyFrame({
      modelId: 'minimax-h3-fastvideo-int8_i2v_turbo',
      referenceImage: Buffer.from('i'),
      extendOutput: 'continuation'
    }),
  /applies only to a MiniMax H3 video extension/
);
assert.deepEqual(
  Object.keys(extended).filter((key) => /^hasReferenceVideo\d/.test(key)),
  []
);
assert.equal(
  extended.frames,
  141,
  'the job renders the full frame count; the worker trims the pinned head'
);
const plain = keyFrame({});
assert.equal(plain.hasReferenceVideo, undefined, 'without a source it is ordinary text-to-video');
assert.throws(() => keyFrame({ referenceVideoUrls: ['https://example.com/source.mp4'] }), {
  message:
    'External reference URLs are supported only by Seedance, Wan 3, HappyWan, and PixVerse models.'
});
assert.throws(
  () =>
    keyFrame({
      modelId: 'minimax-h3-fastvideo-int8_i2v_turbo',
      referenceImage: source,
      referenceVideo: source
    }),
  /i2v workflow does not support referenceVideo|referenceVideo/
);

// The estimate carries the flag the socket prices the extension on.
class SocketStub extends EventEmitter {
  constructor() {
    super();
    this.paths = [];
  }
  async get(path) {
    this.paths.push(path);
    const cost = {
      costInToken: '1',
      costInUSD: '0.01',
      costInSpark: '2',
      costInSogni: '3',
      costInRenderSec: '8'
    };
    return { quote: { job: cost, project: cost } };
  }
}
class ClientStub extends EventEmitter {
  constructor() {
    super();
    this.socket = new SocketStub();
    this.logger = { info() {}, warn() {}, error() {}, debug() {} };
  }
}

async function main() {
  const client = new ClientStub();
  const projects = new ProjectsApi({ client, eip712: {} });
  const estimate = (overrides) =>
    projects.estimateVideoCost({
      tokenType: 'spark',
      model: 'minimax-h3-fastvideo-int8_t2v_turbo',
      width: 1344,
      height: 768,
      frames: 141,
      fps: 24,
      steps: 4,
      numberOfMedia: 1,
      ...overrides
    });
  await estimate({ referenceVideo: source });
  const query = new URL(`https://socket.test${client.socket.paths.at(-1)}`).searchParams;
  assert.equal(query.get('hasVideoInput'), '1', 'an extension quote carries hasVideoInput');
  await estimate({});
  assert.equal(
    client.socket.paths.at(-1),
    '/api/v1/job-video/estimate/spark/minimax-h3-fastvideo-int8_t2v_turbo/1344/768/141/24/4/1',
    'a plain text-to-video quote is unchanged'
  );

  // Prism extend estimates carry hasVideoInput=1 + referenceImageCount without double-counting
  // numbered referenceVideoCount, while non-extend Prism R2V quotes stay on referenceVideoCount.
  for (const prismModel of PRISM_EXTEND_IDS) {
    await estimate({
      model: prismModel,
      steps: 8,
      referenceVideo: mp4,
      extendOutput: 'extended',
      referenceImageCount: 3
    });
    const prismExtendQuery = new URL(`https://socket.test${client.socket.paths.at(-1)}`)
      .searchParams;
    assert.equal(
      prismExtendQuery.get('hasVideoInput'),
      '1',
      `${prismModel} extend sets hasVideoInput`
    );
    assert.equal(prismExtendQuery.get('referenceImageCount'), '3');
    assert.equal(prismExtendQuery.has('referenceVideoCount'), false);
    assert.equal(prismExtendQuery.has('referenceVideoDurationSeconds'), false);
  }
  for (const baseModel of [PRISM_ID, SINGULARITY_V3_ID]) {
    await estimate({
      model: baseModel,
      steps: 8,
      hasVideoInput: true,
      referenceImageCount: 2
    });
    const explicitPrismExtend = new URL(`https://socket.test${client.socket.paths.at(-1)}`)
      .searchParams;
    assert.equal(explicitPrismExtend.get('hasVideoInput'), '1', baseModel);
    assert.equal(explicitPrismExtend.get('referenceImageCount'), '2', baseModel);

    await estimate({
      model: baseModel,
      steps: 8,
      referenceVideo: mp4,
      referenceImageCount: 2,
      referenceVideoCount: 1,
      referenceVideoDurationSeconds: 5
    });
    const prismR2vQuote = new URL(`https://socket.test${client.socket.paths.at(-1)}`).searchParams;
    assert.equal(
      prismR2vQuote.has('hasVideoInput'),
      false,
      `non-extend ${baseModel} R2V quote must not set hasVideoInput=1`
    );
    assert.equal(prismR2vQuote.get('referenceImageCount'), '2', baseModel);
    assert.equal(prismR2vQuote.get('referenceVideoCount'), '1', baseModel);
    assert.equal(prismR2vQuote.get('referenceVideoDurationSeconds'), '5', baseModel);
  }

  // Verify asset uploads and content types on Prism and Singularity V3 extend vs non-extend R2V.
  const uploads = [];
  projects.uploadReferenceVideo = async (projectId, file, id) => {
    uploads.push({ kind: 'video', projectId, file, id });
  };
  projects.uploadReferenceAudio = async (projectId, file, id) => {
    uploads.push({ kind: 'audio', projectId, file, id });
  };
  projects.uploadContextImage = async (projectId, index, file) => {
    uploads.push({ kind: 'contextImage', projectId, index, file });
  };

  for (const baseModel of [PRISM_ID, SINGULARITY_V3_ID]) {
    uploads.length = 0;
    const prismExtendParams = params({
      modelId: baseModel,
      steps: 8,
      referenceVideo: mp4,
      extendOutput: 'continuation',
      contextImages: [png, png],
      referenceAudio: mp3,
      referenceAudios: [wav],
      disableNSFWFilter: true
    });
    const prismExtendRequest = createJobRequestMessage('prism-extend-upload', prismExtendParams, {
      ...options,
      steps: { min: 8, max: 8, step: 1, default: 8 }
    });
    await projects._processVideoAssets({ id: 'prism-extend-upload' }, prismExtendParams);
    projects._annotateVideoAssetContentTypes(prismExtendRequest, prismExtendParams);
    assert.deepEqual(
      uploads.map(({ kind, index, id }) => ({ kind, index, id })),
      [
        { kind: 'contextImage', index: 0, id: undefined },
        { kind: 'contextImage', index: 1, id: undefined },
        { kind: 'video', index: undefined, id: undefined },
        { kind: 'audio', index: undefined, id: 'referenceAudio1' },
        { kind: 'audio', index: undefined, id: 'referenceAudio2' }
      ],
      `${baseModel} extend uploads unnumbered referenceVideo alongside contextImage1..2 and referenceAudio1..2`
    );
    assert.equal(prismExtendRequest.keyFrames[0].referenceVideoContentType, 'video/mp4');
    assert.equal(prismExtendRequest.keyFrames[0].referenceVideo1ContentType, undefined);
    assert.equal(prismExtendRequest.keyFrames[0].referenceAudio1ContentType, 'audio/mpeg');
    assert.equal(prismExtendRequest.keyFrames[0].referenceAudio2ContentType, 'audio/wav');

    // Non-extend R2V continues uploading numbered referenceVideo1.
    uploads.length = 0;
    const prismR2vParams = params({
      modelId: baseModel,
      steps: 8,
      referenceVideo: mp4,
      disableNSFWFilter: true
    });
    const prismR2vRequest = createJobRequestMessage('prism-r2v-upload', prismR2vParams, {
      ...options,
      steps: { min: 8, max: 8, step: 1, default: 8 }
    });
    await projects._processVideoAssets({ id: 'prism-r2v-upload' }, prismR2vParams);
    projects._annotateVideoAssetContentTypes(prismR2vRequest, prismR2vParams);
    assert.deepEqual(
      uploads.map(({ kind, id }) => ({ kind, id })),
      [{ kind: 'video', id: 'referenceVideo1' }],
      `non-extend ${baseModel} R2V keeps numbered referenceVideo1 upload`
    );
    assert.equal(prismR2vRequest.keyFrames[0].referenceVideo1ContentType, 'video/mp4');
    assert.equal(prismR2vRequest.keyFrames[0].referenceVideoContentType, undefined);
  }

  console.log('minimax-h3 extend: ok');
}
main().catch((error) => {
  console.error(error);
  process.exit(1);
});
