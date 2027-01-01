import {
  MING_LAYER_MODEL_ID,
  validateMingLayerOptions,
  validateMingLayerRecipe
} from './utils/mingLayers.js';
import {
  AudioProjectParams,
  ImageProjectParams,
  Sam3ImagePrompt,
  isAudioParams,
  isImageParams,
  isVideoParams,
  Pixal3dTemplateVariant,
  ProjectParams,
  VideoProjectParams
} from './types/index.js';
import {
  ControlNetParams,
  ControlNetParamsRaw,
  VideoControlNetParams,
  VideoControlNetParamsRaw
} from './types/ControlNetParams.js';
import { isMinimaxH3ControlModel, validateMinimaxH3Control } from './minimaxH3Control.js';
import {
  validateNumber,
  validateCustomImageSize,
  isMossImageModel,
  MOSS_IMAGE_STEPPE_2X_MODEL_ID,
  validateMossImageSteppe2xSize,
  KANDINSKY_IMAGESR2_MODEL_ID,
  KANDINSKY_IMAGESR2_VARIANTS,
  KANDINSKY_IMAGESR2_DEFAULT_VARIANT,
  validateKandinskyImageSr2Source,
  type KandinskyImageSr2Variant,
  MING_IMAGE_DESIGN_MODEL_ID,
  MING_IMAGE_DESIGN_RECIPE,
  validateMingImageOptions,
  validateGptImageOptions,
  resolveGptImageGifSize,
  validateSeedreamOptions,
  validateVideoSize,
  validateTeacacheThreshold,
  isComfyModel,
  isSeedreamModel,
  validateVideoDuration,
  validateSampler,
  validateScheduler,
  validateVae,
  validateForecastCache
} from '../lib/validation.js';
import {
  getVideoWorkflowType,
  getVideoAssetRequirements,
  isVideoModel,
  isRelayVsrModel,
  isVideoUpscaleModel,
  isVideoSegmentationModel,
  calculateVideoFrames,
  isLtx2Model,
  isWanAnimateModel,
  isSeedanceModel,
  isSeedance25Model,
  isSeedance26Model,
  isHappyhorseModel,
  isWan3Model,
  isWan3EnhancedModel,
  isHappywanModel,
  isHappywanUncensoredModel,
  isPixverseModel,
  isMinimaxH3Model,
  isMinimaxH3TurboModel,
  isMinimaxH3BalancedModel,
  isMinimaxH3FastH3ReferenceModel,
  isMinimaxH3PrismModel,
  isMinimaxH3SingularityV3Model,
  isMinimaxH3PrismExtendRequest,
  isMinimaxH3ReferenceModel,
  isMinimaxH3AudioGuideModel,
  isMinimaxH3KeyframeModel,
  isMinimaxH3ExtendModel,
  isExternalApiVideoModel,
  usesReferenceMask,
  countMinimaxH3References,
  getVideoContextImageSlots,
  getMinimaxH3KeyframeSlots,
  getMinimaxH3ReferenceVideoSlots,
  getMinimaxH3ReferenceAudioSlots,
  MINIMAX_H3_MAX_REFERENCE_IMAGES,
  MINIMAX_H3_MAX_REFERENCE_VIDEOS,
  MINIMAX_H3_MAX_REFERENCE_AUDIOS,
  MINIMAX_H3_MAX_REFERENCE_FILES,
  MINIMAX_H3_MAX_KEYFRAMES,
  MINIMAX_H3_MIN_DURATION,
  MINIMAX_H3_MAX_DURATION,
  MINIMAX_H3_DIMENSION_STEP,
  MINIMAX_H3_MAX_DIMENSION,
  MINIMAX_H3_MAX_PIXELS,
  MINIMAX_H3_MIN_FRAMES,
  MINIMAX_H3_MAX_FRAMES,
  MINIMAX_H3_FRAME_STEP,
  MINIMAX_H3_BASE_FRAMES,
  isSegmentationModel,
  isPixal3dModel,
  isPixal3dMultiViewModel,
  isSeedAudioModel,
  getPixal3dOrbitViewSlots,
  PIXAL3D_ORBIT_VIEW_SLOTS,
  PIXAL3D_IMAGE_TO_3D_MODEL_ID,
  PIXAL3D_MULTIVIEW_IMAGE_TO_3D_MODEL_ID
} from './utils/index.js';
import { ApiError } from '../ApiClient/index.js';
import {
  AudioModelOptions,
  ImageModelOptions,
  ModelOptions,
  VideoModelOptions
} from './types/ModelOptions.js';
import { workloadAttributionToWireFields } from '../lib/attribution.js';

const SAM3_IMAGE_SEGMENT_WORKFLOW_ID = 'sam3_image_segment_bf16';
const BIREFNET_BACKGROUND_REMOVAL_WORKFLOW_ID = 'birefnet_image_background_removal_fp16';
const PIXAL3D_WORKFLOW_ID = PIXAL3D_IMAGE_TO_3D_MODEL_ID;
// The sole graph ComfyUI's workflows/image/manifest.json registers under the
// single-view Pixal3D workflow id (the multi-view id has one graph and no
// selector). This is a closed list, not a passthrough:
// `templateVariant` is the worker's generic template selector, so
// an open one would let a caller aim a paid job at any graph a worker carries.
const PIXAL3D_DEFAULT_TEMPLATE_VARIANT = 'i23d-birefnet';
const PIXAL3D_TEMPLATE_VARIANTS: Pixal3dTemplateVariant[] = [PIXAL3D_DEFAULT_TEMPLATE_VARIANT];
const MAX_SAM3_POINTS = 32;
const MAX_SAM3_BOXES = 16;
const MAX_SAM3_TEXT_LENGTH = 240;
const MAX_SAM3_INSTANCES = 16;
// Pixal3D options, shared by the single-view and multi-view workflows. Four are
// reduce-only (each max is the shipped default); shapeResolution defaults to
// 1024 and 1536 is a priced step up. The socket and the worker both clamp again.
const PIXAL3D_REDUCE_ONLY_LIMITS: Record<string, { min: number; max: number }> = {
  textureSize: { min: 1024, max: 4096 },
  meshTargetFaces: { min: 5000, max: 700000 },
  normalMapSize: { min: 512, max: 2048 },
  ambientOcclusionSize: { min: 256, max: 1024 },
  shapeResolution: { min: 1024, max: 1536 }
};

// Keep the existing receipt wire shape. Applications select their generation
// recipe; the service decides which requests are eligible for a receipt.
function normalizeWorldGenerationReceipt(receipt: ProjectParams['worldGenerationReceipt']) {
  if (!receipt) return undefined;
  const hash = (value: unknown, field: string) => {
    if (typeof value !== 'string' || !/^[a-f0-9]{64}$/i.test(value)) {
      throw new ApiError(400, {
        status: 'error',
        errorCode: 0,
        message: `worldGenerationReceipt.${field} must be a SHA-256 hex digest.`
      });
    }
    return value.toLowerCase();
  };
  if (receipt.stage === 'target_still') {
    return {
      stage: receipt.stage,
      sourceImageSha256: hash(receipt.sourceImageSha256, 'sourceImageSha256'),
      selectionHash: hash(receipt.selectionHash, 'selectionHash')
    };
  }
  if (receipt.stage === 'transition') {
    return {
      stage: receipt.stage,
      firstFrameSha256: hash(receipt.firstFrameSha256, 'firstFrameSha256'),
      lastFrameSha256: hash(receipt.lastFrameSha256, 'lastFrameSha256')
    };
  }
  throw new ApiError(400, {
    status: 'error',
    errorCode: 0,
    message: 'worldGenerationReceipt.stage must be target_still or transition.'
  });
}

/**
 * Validate that the provided assets match the workflow requirements.
 * Throws an error if required assets are missing or forbidden assets are provided.
 */
const VENDOR_PROMPT_EXTEND_MODEL = 'vendor';

function supportsVendorPromptExpansion(modelId: string): boolean {
  return isWan3Model(modelId);
}

function validateVideoPromptExtendOptions(params: VideoProjectParams): void {
  if (params.promptExtend !== undefined && typeof params.promptExtend !== 'boolean') {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'promptExtend must be a boolean.'
    });
  }
  if (params.promptExtendModel !== undefined) {
    if (
      typeof params.promptExtendModel !== 'string' ||
      params.promptExtendModel.trim().length === 0
    ) {
      throw new ApiError(400, {
        status: 'error',
        errorCode: 0,
        message: 'promptExtendModel must be a non-empty string when provided.'
      });
    }
  }
  if (
    isVideoUpscaleModel(params.modelId) &&
    (params.promptExtend === true || params.promptExtendModel !== undefined)
  ) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: `${params.modelId} is promptless and does not support promptExtend.`
    });
  }
  if (
    params.promptExtendModel !== undefined &&
    params.promptExtendModel.trim() === VENDOR_PROMPT_EXTEND_MODEL &&
    !supportsVendorPromptExpansion(params.modelId)
  ) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: `promptExtendModel: "vendor" is not supported for ${params.modelId}. Use promptExtend: true with promptExtendModel: "sogni" (or omit promptExtendModel) for Sogni Screenwriter expansion.`
    });
  }
}

function validateVideoWorkflowAssets(params: VideoProjectParams): void {
  validateVideoPromptExtendOptions(params);
  const exportError =
    params.outputFormat !== undefined && !['mp4', 'mov'].includes(params.outputFormat)
      ? 'Video outputFormat must be mp4 or mov.'
      : params.outputFormat === 'mov' &&
          !isSeedance25Model(params.modelId) &&
          !isSeedance26Model(params.modelId) &&
          !isHappywanModel(params.modelId)
        ? 'MOV output is supported only by Seedance 2.5, Seedance 2.6, and HappyWan.'
        : params.returnLastFrame !== undefined && typeof params.returnLastFrame !== 'boolean'
          ? 'returnLastFrame must be a boolean.'
          : params.returnLastFrame === true &&
              !isSeedance25Model(params.modelId) &&
              !isSeedance26Model(params.modelId) &&
              !isMinimaxH3Model(params.modelId) &&
              !isHappywanModel(params.modelId)
            ? 'Last-frame export is supported only by Seedance 2.5, Seedance 2.6, MiniMax H3, and HappyWan.'
            : undefined;
  if (exportError) {
    throw new ApiError(400, { status: 'error', errorCode: 0, message: exportError });
  }
  if (params.referenceTaskType !== undefined && !isHappywanModel(params.modelId)) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'referenceTaskType is supported only by HappyWan and HappyWan Prime.'
    });
  }
  validateSeedanceDraftFields(params);
  validateSeedanceDraftFinalize(params);
  validateMinimaxH3ExtendOutput(params);
  validateVideoContextImages(params);
  validateVideoKeyframes(params);
  validateVideoReferenceArrays(params);

  if (isHappyhorseModel(params.modelId)) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'HappyHorse has been retired. Select an available video model.'
    });
  }
  if (isHappywanModel(params.modelId)) {
    validateHappywanReferenceAssets(params);
    return;
  }
  if (isPixverseModel(params.modelId)) {
    validatePixverseReferenceAssets(params);
    return;
  }
  if (isWan3Model(params.modelId)) {
    validateWan3ReferenceAssets(params);
    return;
  }
  if (isSeedanceModel(params.modelId)) {
    validateSeedanceFlashSize(params.modelId, params.width, params.height);
    validateSeedanceTaskType(params);
    validateSeedanceReferenceAssets(params);
    return;
  }
  if (isMinimaxH3ReferenceModel(params.modelId)) {
    validateMinimaxH3ReferenceAssets(params);
  } else if (
    params.referenceImageUrls ||
    params.referenceVideoUrls ||
    params.referenceAudioUrls ||
    params.referenceFileUrl ||
    params.referenceLinkUrl
  ) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message:
        'External reference URLs are supported only by Seedance, Wan 3, HappyWan, and PixVerse models.'
    });
  }

  const workflowType = getVideoWorkflowType(params.modelId);
  if (!workflowType) return;

  const requirements = getVideoAssetRequirements(params.modelId);
  if (!requirements) return;

  // Special case for i2v: at least ONE of referenceImage or referenceImageEnd required
  if (workflowType === 'i2v') {
    if (!params.referenceImage && !params.referenceImageEnd) {
      throw new ApiError(400, {
        status: 'error',
        errorCode: 0,
        message:
          'i2v workflow requires at least one of referenceImage or referenceImageEnd. Please provide this asset.'
      });
    }
  }

  // sam2Coordinates is only valid for animate-replace workflows
  if (params.sam2Coordinates && workflowType !== 'animate-replace') {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'sam2Coordinates is only supported for animate-replace workflows.'
    });
  }

  // Check for missing required assets and forbidden assets
  for (const [asset, requirement] of Object.entries(requirements)) {
    const assetKey = asset as keyof VideoProjectParams;
    const hasAsset = !!params[assetKey];

    if (requirement === 'required' && !hasAsset) {
      throw new ApiError(400, {
        status: 'error',
        errorCode: 0,
        message: `${workflowType} workflow requires ${assetKey}. Please provide this asset.`
      });
    }

    if (requirement === 'forbidden' && hasAsset) {
      throw new ApiError(400, {
        status: 'error',
        errorCode: 0,
        message: `${workflowType} workflow does not support ${assetKey}. Please remove this asset.`
      });
    }
  }
}

/** Prompt a finalize request carries; the final always uses its draft's prompt. */
const SEEDANCE_DRAFT_FINALIZE_PROMPT = 'Finalize the Seedance 2.5 draft at 1080p.';

function seedanceDraftError(message: string): never {
  throw new ApiError(400, { status: 'error', errorCode: 0, message });
}

/**
 * Seedance 2.5 draft mode fields, shared by projects and video estimates:
 * `seedanceDraft` creates a 480p draft and `seedanceDraftJobId` finalizes one
 * at 1080p. The server checks ownership, expiry, model and size; this only
 * catches requests no server would accept.
 */
export function validateSeedanceDraftFields(params: {
  modelId?: string;
  model?: string;
  seedanceDraft?: unknown;
  seedanceDraftJobId?: unknown;
  seedanceDraftFinalResolution?: unknown;
}): void {
  const { seedanceDraft, seedanceDraftJobId } = params;
  if (seedanceDraft !== undefined && typeof seedanceDraft !== 'boolean') {
    seedanceDraftError('seedanceDraft must be a boolean.');
  }
  if (
    seedanceDraftJobId !== undefined &&
    (typeof seedanceDraftJobId !== 'string' || !seedanceDraftJobId.trim())
  ) {
    seedanceDraftError('seedanceDraftJobId must be the Sogni job id of a Seedance 2.5 draft.');
  }
  if (params.seedanceDraftFinalResolution !== undefined) {
    if (!['1080p', '4k'].includes(params.seedanceDraftFinalResolution as string)) {
      seedanceDraftError('seedanceDraftFinalResolution must be 1080p or 4k.');
    }
    if (seedanceDraftJobId === undefined) {
      seedanceDraftError('seedanceDraftFinalResolution requires seedanceDraftJobId.');
    }
  }
  if (seedanceDraft !== true && seedanceDraftJobId === undefined) return;
  const draftModel = String(params.modelId ?? params.model ?? '');
  if (
    !isSeedance25Model(draftModel) ||
    ['seedance-2-5-flash', 'seedance-2-5-flash-uncensored'].includes(draftModel)
  ) {
    seedanceDraftError('Seedance draft mode is supported only by Seedance 2.5.');
  }
  if (seedanceDraft === true && seedanceDraftJobId !== undefined) {
    seedanceDraftError(
      'seedanceDraft and seedanceDraftJobId are mutually exclusive: create a draft, or finalize one.'
    );
  }
}

/**
 * A finalize renders an existing draft at 1080p and inherits every
 * generation-defining input from it; the vendor refuses any of them sent again,
 * even with identical values.
 */
function validateSeedanceDraftFinalize(params: VideoProjectParams): void {
  if (params.seedanceDraftJobId === undefined) return;
  const inherited: Array<[keyof VideoProjectParams, boolean]> = [
    ['referenceImage', Boolean(params.referenceImage)],
    ['referenceImageEnd', Boolean(params.referenceImageEnd)],
    ['referenceImageUrls', asReferenceUrlArray(params.referenceImageUrls).length > 0],
    ['referenceVideo', Boolean(params.referenceVideo)],
    ['referenceVideoUrls', asReferenceUrlArray(params.referenceVideoUrls).length > 0],
    ['referenceAudio', Boolean(params.referenceAudio)],
    ['referenceAudioUrls', asReferenceUrlArray(params.referenceAudioUrls).length > 0],
    ['referenceAudioIdentity', Boolean(params.referenceAudioIdentity)],
    ['duration', params.duration !== undefined],
    ['frames', params.frames !== undefined],
    ['ratio', params.ratio !== undefined],
    ['seed', params.seed !== undefined],
    ['generateAudio', params.generateAudio !== undefined],
    ['seedanceTaskType', params.seedanceTaskType !== undefined]
  ];
  const sent = inherited.filter(([, present]) => present).map(([name]) => name);
  if (sent.length) {
    seedanceDraftError(
      `A Seedance 2.5 finalize reuses its draft's inputs and settings; remove ${sent.join(', ')}.`
    );
  }
  if ((params.numberOfMedia ?? 1) !== 1) {
    seedanceDraftError('A Seedance 2.5 finalize renders its draft once; numberOfMedia must be 1.');
  }
}

export function validateSeedanceFlashSize(modelId: string, width?: number, height?: number): void {
  // Seedance uses pixel-area bands across aspect ratios, including square and 21:9.
  if (
    (modelId === 'seedance-2-5-flash' || modelId === 'seedance-2-5-flash-uncensored') &&
    width &&
    height &&
    width * height >= (1280 * 720 + 1920 * 1080) / 2
  ) {
    throw new Error('Seedance 2.5 Flash supports 480p and 720p.');
  }
  if (isSeedance26Model(modelId)) {
    if (!width || !height) return;
    const pixels = width * height;
    const isSub720p = pixels < (854 * 480 + 1280 * 720) / 2;
    const is26Flash =
      modelId === 'seedance-2-6-flash' || modelId === 'seedance-2-6-flash-uncensored';
    if (is26Flash) {
      // 2.6 Flash renders 480p, 720p and 1080p; only 4K-band sizes are refused.
      if (pixels >= (1920 * 1080 + 3840 * 2160) / 2) {
        throw new Error('Seedance 2.6 Flash supports 480p, 720p, and 1080p.');
      }
    } else if (isSub720p) {
      throw new Error('Seedance 2.6 supports 720p, 1080p, and 4K.');
    }
  }
}

function validateSeedanceTaskType(params: VideoProjectParams): void {
  const taskType = params.seedanceTaskType;
  const supportsTaskType = isSeedance25Model(params.modelId) || isSeedance26Model(params.modelId);
  if (taskType !== undefined && !new Set(['reference', 'edit', 'extend']).has(taskType as string)) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'seedanceTaskType must be reference, edit, or extend.'
    });
  }
  if (taskType !== undefined && !supportsTaskType) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'seedanceTaskType is supported only by Seedance 2.5 and 2.6.'
    });
  }
  if (!supportsTaskType) return;
  const name = isSeedance26Model(params.modelId) ? 'Seedance 2.6' : 'Seedance 2.5';

  const hasFrameInput = Boolean(params.referenceImage || params.referenceImageEnd);
  const hasReferenceVideo =
    Boolean(params.referenceVideo) || asReferenceUrlArray(params.referenceVideoUrls).length > 0;
  const hasLooseReference =
    asReferenceUrlArray(params.referenceImageUrls).length > 0 ||
    hasReferenceVideo ||
    Boolean(params.referenceAudio) ||
    asReferenceUrlArray(params.referenceAudioUrls).length > 0;

  if (taskType === undefined && hasLooseReference) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: `${name} loose-reference requests require seedanceTaskType.`
    });
  }

  if (taskType !== undefined && hasFrameInput) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: `seedanceTaskType is for ${name} loose-reference, edit, or extend requests; omit it for first/last-frame generation.`
    });
  }
  if ((taskType === 'edit' || taskType === 'extend') && !hasReferenceVideo) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: `${name} ${taskType} requires at least one reference video.`
    });
  }
  if (taskType === 'reference' && !hasLooseReference) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: `${name} ${taskType} requires at least one loose image, video, or audio reference.`
    });
  }
}

/**
 * `contextImages` shape check for video projects.
 *
 * The field is the video counterpart of the image-project field of the same
 * name and belongs to exactly one video workflow: MiniMax H3 r2v is the only
 * Comfy-native multi-reference video model, and no other video workflow reads
 * the numbered `contextImage<n>` upload slots. MiniMax H3 intermediate
 * `keyframes` travel in their own `keyframeImage<n>` slots, so an r2v request
 * can carry both. Runs before the external-API families are dispatched, since
 * those return early.
 */
function validateVideoContextImages(params: VideoProjectParams): void {
  if (params.contextImages === undefined) return;

  if (!isMinimaxH3ReferenceModel(params.modelId)) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message:
        'contextImages is supported only by the MiniMax H3 r2v workflow (minimax-h3-ref2va-fp8_r2v).'
    });
  }
  if (!Array.isArray(params.contextImages)) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'contextImages must be an array of reference images.'
    });
  }
  if (params.contextImages.some((image) => !image)) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message:
        'contextImages must not contain empty entries. Reference ordinals follow array position, so a hole would renumber every later reference.'
    });
  }
}

function keyframeError(message: string): never {
  throw new ApiError(400, { status: 'error', errorCode: 0, message });
}

/**
 * The offending value quoted in a keyframe error. The Python SDK formats it the
 * same way, so both SDKs raise byte-identical messages.
 */
function describeKeyframeValue(value: unknown): string {
  if (value === undefined || value === null) return 'nothing';
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value);
  }
  if (typeof value === 'string') return JSON.stringify(value);
  return Array.isArray(value) ? 'an array' : 'an object';
}

/**
 * MiniMax H3 intermediate `keyframes` shape check.
 *
 * Only the H3 i2v, flf2v, Sound to Video (ia2v, flfa2v, a2v) and Reference to
 * Video (r2v) model ids accept keyframes (`isMinimaxH3KeyframeModel`), and an
 * empty list means none. Like the contextImages check, this runs before the
 * external-API families return early, so no vendor model can carry keyframes
 * past it. Frame indices are checked in `applyMinimaxH3Keyframes`, once the
 * job's frame count is resolved.
 */
function validateMinimaxH3ExtendOutput(params: VideoProjectParams): void {
  if (params.extendOutput === undefined) return;
  if (!params.referenceVideo || !isMinimaxH3ExtendModel(params.modelId)) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message:
        'extendOutput applies only to a MiniMax H3 video extension: a referenceVideo on a model that extends (isMinimaxH3ExtendModel).'
    });
  }
  if (params.extendOutput !== 'extended' && params.extendOutput !== 'continuation') {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message:
        "extendOutput must be 'extended' (the source and the new footage as one video) or 'continuation' (the new footage alone)."
    });
  }
}

function minimaxH3ExtendModelLabel(modelId: string): string {
  return isMinimaxH3SingularityV3Model(modelId) ? 'MiniMax H3 Singularity V3' : 'MiniMax H3 Prism';
}

function validateVideoKeyframes(params: VideoProjectParams): void {
  const keyframes: unknown = params.keyframes;
  if (keyframes === undefined || keyframes === null) return;
  if (Array.isArray(keyframes) && keyframes.length === 0) return;
  if (isMinimaxH3PrismExtendRequest(params)) {
    keyframeError(
      `${minimaxH3ExtendModelLabel(params.modelId)} video extension does not support keyframes.`
    );
  }
  if (!isMinimaxH3KeyframeModel(params.modelId)) {
    keyframeError(
      `keyframes is supported only by the MiniMax H3 image-to-video, first/last-frame, Sound to Video and Reference to Video workflows (i2v, flf2v, ia2v, flfa2v, a2v and r2v model ids); ${params.modelId} does not accept keyframes.`
    );
  }
  if (!Array.isArray(keyframes)) {
    keyframeError('keyframes must be an array of { image, frameIndex } entries.');
  }
  if (keyframes.length > MINIMAX_H3_MAX_KEYFRAMES) {
    keyframeError(
      `keyframes accepts at most ${MINIMAX_H3_MAX_KEYFRAMES} entries (got ${keyframes.length}).`
    );
  }
  // An index loop, not forEach: forEach skips the holes of a sparse array, and a
  // hole is an entry without an image.
  for (let index = 0; index < keyframes.length; index += 1) {
    const keyframe: unknown = keyframes[index];
    const image =
      keyframe && typeof keyframe === 'object'
        ? (keyframe as { image?: unknown }).image
        : undefined;
    if (!image) keyframeError(`keyframes[${index}].image is required.`);
  }
}

/**
 * What a keyframe error suggests when a caller aims at frame 0 or the last
 * frame. Only workflows with first/last-frame inputs can show those frames;
 * ia2v has a first frame only, and a2v and r2v have neither.
 */
function keyframeEdgeHint(modelId: string, frames: number): string {
  switch (getVideoWorkflowType(modelId)) {
    case 'i2v':
    case 'flf2v':
    case 'flfa2v':
      return 'use referenceImage and referenceImageEnd for the first and last frames';
    case 'ia2v':
      return `use referenceImage for the first frame, and the last frame (${frames - 1}) cannot be pinned`;
    default:
      return `frames 0 and ${frames - 1} cannot be pinned`;
  }
}

/**
 * Check MiniMax H3 keyframe frame indices against the job's resolved frame
 * count, then write the wire fields: `hasKeyframeImage<i+1>` for every entry and
 * `keyframeFrameIndices` in the same order. `validateVideoKeyframes` has already
 * checked the model and the entries.
 *
 * `framesDuration` is the caller's `duration` when the frame count was resolved
 * from it, so a frame error can say which count that duration snapped to.
 */
function applyMinimaxH3Keyframes(
  keyFrame: Record<string, any>,
  params: VideoProjectParams,
  framesDuration?: number
) {
  const slots = getMinimaxH3KeyframeSlots(params);
  if (!slots.length) return;
  if (keyFrame.frames === undefined || keyFrame.frames === null) {
    keyframeError('keyframes need the video length: pass frames or duration.');
  }
  const frames = Number(keyFrame.frames);
  const lastIndex = frames - 2;
  const video =
    framesDuration === undefined
      ? `a ${frames}-frame video`
      : `the ${frames}-frame video that duration ${framesDuration} resolves to`;
  const used = new Set<number>();
  for (const { slot, frameIndex } of slots) {
    if (!Number.isInteger(frameIndex) || frameIndex < 1 || frameIndex > lastIndex) {
      // Explain the edge frames only when the caller aimed at one of them.
      const anchorHint =
        frameIndex === 0 || frameIndex === frames - 1
          ? `; ${keyframeEdgeHint(params.modelId, frames)}`
          : '';
      keyframeError(
        `keyframes[${slot - 1}].frameIndex must be an integer between 1 and ${lastIndex} for ${video} (got ${describeKeyframeValue(frameIndex)})${anchorHint}.`
      );
    }
    if (used.has(frameIndex)) {
      keyframeError(`keyframes must use different frames; frame ${frameIndex} is used twice.`);
    }
    used.add(frameIndex);
  }
  for (const { slot } of slots) {
    keyFrame[`hasKeyframeImage${slot}`] = true;
  }
  keyFrame.keyframeFrameIndices = slots.map(({ frameIndex }) => frameIndex);
}

function validateVideoReferenceArrays(params: VideoProjectParams): void {
  const fields = ['referenceVideos', 'referenceAudios'] as const;
  for (const field of fields) {
    const value = params[field];
    if (value === undefined) continue;
    if (!isMinimaxH3ReferenceModel(params.modelId)) {
      throw new ApiError(400, {
        status: 'error',
        errorCode: 0,
        message: `${field} is supported only by the MiniMax H3 r2v workflow (minimax-h3-ref2va-fp8_r2v).`
      });
    }
    if (!Array.isArray(value) || value.some((media) => !media)) {
      throw new ApiError(400, {
        status: 'error',
        errorCode: 0,
        message: `${field} must be an array without empty entries.`
      });
    }
  }
  if (
    params.alignReferenceVideoAudio !== undefined &&
    typeof params.alignReferenceVideoAudio !== 'boolean'
  ) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'alignReferenceVideoAudio must be a boolean.'
    });
  }
  if (
    params.alignReferenceVideoAudio &&
    (!isMinimaxH3ReferenceModel(params.modelId) ||
      isMinimaxH3PrismExtendRequest(params) ||
      !getMinimaxH3ReferenceVideoSlots(params).length)
  ) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'alignReferenceVideoAudio requires an uploaded MiniMax H3 r2v reference video.'
    });
  }
  if (params.referenceVideoDurations !== undefined && !isMinimaxH3ReferenceModel(params.modelId)) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message:
        'referenceVideoDurations is supported only by the MiniMax H3 r2v workflow (minimax-h3-ref2va-fp8_r2v).'
    });
  }
}

/**
 * MiniMax H3 `r2v` reference-set validation.
 *
 * r2v takes up to 9 images, 3 videos, 3 audio clips, and 12 files in total.
 * Because it renders on a Sogni worker rather than at an external vendor, every
 * reference uses the Sogni upload path. At least one visual reference (image or
 * video) is required; audio alone cannot condition the visual stream.
 */
function validateMinimaxH3ReferenceAssets(params: VideoProjectParams): void {
  for (const field of ['referenceImageUrls', 'referenceVideoUrls', 'referenceAudioUrls'] as const) {
    if (params[field] !== undefined) {
      throw new ApiError(400, {
        status: 'error',
        errorCode: 0,
        message: `MiniMax H3 r2v does not accept ${field}; pass files through the Sogni asset upload fields instead.`
      });
    }
  }

  if (isMinimaxH3PrismExtendRequest(params)) {
    const modelLabel = minimaxH3ExtendModelLabel(params.modelId);
    if (params.referenceImage) {
      throw new ApiError(400, {
        status: 'error',
        errorCode: 0,
        message: `${modelLabel} video extension does not support referenceImage; pass reference images via contextImages instead.`
      });
    }
    if (params.referenceImageEnd) {
      throw new ApiError(400, {
        status: 'error',
        errorCode: 0,
        message: `${modelLabel} video extension does not support referenceImageEnd.`
      });
    }
    if (params.referenceVideos && params.referenceVideos.length > 0) {
      throw new ApiError(400, {
        status: 'error',
        errorCode: 0,
        message: `${modelLabel} video extension does not support numbered referenceVideos alongside the extension source video.`
      });
    }
    if (params.referenceVideoDurations !== undefined) {
      throw new ApiError(400, {
        status: 'error',
        errorCode: 0,
        message: `${modelLabel} video extension does not support referenceVideoDurations.`
      });
    }
    const raw = params as unknown as Record<string, unknown>;
    const hasKeyframeInput = (value: unknown) =>
      Array.isArray(value)
        ? value.length > 0
        : value !== undefined && value !== null && value !== false;
    if (
      hasKeyframeInput(params.keyframes) ||
      hasKeyframeInput(raw.keyframeImages) ||
      hasKeyframeInput(raw.keyframeFrameIndices)
    ) {
      throw new ApiError(400, {
        status: 'error',
        errorCode: 0,
        message: `${modelLabel} video extension does not support keyframes.`
      });
    }
    const images = params.contextImages?.length ?? 0;
    const audios = getMinimaxH3ReferenceAudioSlots(params).length;
    if (images > MINIMAX_H3_MAX_REFERENCE_IMAGES) {
      throw new ApiError(400, {
        status: 'error',
        errorCode: 0,
        message: `MiniMax H3 r2v supports at most ${MINIMAX_H3_MAX_REFERENCE_IMAGES} uploaded reference images (got ${images}).`
      });
    }
    if (audios > MINIMAX_H3_MAX_REFERENCE_AUDIOS) {
      throw new ApiError(400, {
        status: 'error',
        errorCode: 0,
        message: `MiniMax H3 r2v supports at most ${MINIMAX_H3_MAX_REFERENCE_AUDIOS} uploaded reference audios (got ${audios}).`
      });
    }
    return;
  }

  const references = countMinimaxH3References(params);
  const referenceVideoDurations = params.referenceVideoDurations;
  // Duration hints are optional client-side preflight metadata. When present,
  // validate them early; when omitted, Socket probes the uploaded media and
  // overwrites any claimed values before pricing and admission.
  if (referenceVideoDurations !== undefined) {
    if (
      !Array.isArray(referenceVideoDurations) ||
      referenceVideoDurations.length !== references.videos
    ) {
      throw new ApiError(400, {
        status: 'error',
        errorCode: 0,
        message: `MiniMax H3 r2v referenceVideoDurations must contain one entry for each uploaded reference video (expected ${references.videos}).`
      });
    }
    const durationEpsilon = 0.05;
    let totalDurationSeconds = 0;
    referenceVideoDurations.forEach((duration, index) => {
      if (
        !Number.isFinite(duration) ||
        duration < 2 - durationEpsilon ||
        duration > 15 + durationEpsilon
      ) {
        throw new ApiError(400, {
          status: 'error',
          errorCode: 0,
          message: `MiniMax H3 r2v referenceVideoDurations[${index}] must be between 2 and 15 seconds.`
        });
      }
      totalDurationSeconds += duration;
    });
    if (totalDurationSeconds > 15 + durationEpsilon) {
      throw new ApiError(400, {
        status: 'error',
        errorCode: 0,
        message: `MiniMax H3 r2v reference videos may total at most 15 seconds (got ${totalDurationSeconds}).`
      });
    }
  }
  const ceilings: [number, number, string][] = [
    [references.images, MINIMAX_H3_MAX_REFERENCE_IMAGES, 'reference images'],
    [references.videos, MINIMAX_H3_MAX_REFERENCE_VIDEOS, 'reference videos'],
    [references.audios, MINIMAX_H3_MAX_REFERENCE_AUDIOS, 'reference audios']
  ];
  for (const [count, ceiling, label] of ceilings) {
    if (count > ceiling) {
      throw new ApiError(400, {
        status: 'error',
        errorCode: 0,
        message: `MiniMax H3 r2v supports at most ${ceiling} uploaded ${label} (got ${count}).`
      });
    }
  }
  if (references.total > MINIMAX_H3_MAX_REFERENCE_FILES) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: `MiniMax H3 r2v supports at most ${MINIMAX_H3_MAX_REFERENCE_FILES} reference files in total (got ${references.total}: ${references.images} image, ${references.videos} video, ${references.audios} audio).`
    });
  }
  if (references.images + references.videos < 1) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message:
        'MiniMax H3 r2v needs at least one uploaded visual reference. Attach an image through referenceImage/contextImages or a video through referenceVideo/referenceVideos. Audio-only requests are not supported; for a prompt-only render use minimax-h3-fl2va-fp8_t2v.'
    });
  }
}

export const RETIRED_OUTPUT_SCALE_MESSAGE =
  'outputScale is no longer supported. For MiniMax H3 1080p or 2K output use the two-stage model ids minimax-h3-fastvideo-int8_t2v_turbo_2stage, minimax-h3-fastvideo-int8_i2v_turbo_2stage or minimax-h3-fastvideo-int8_flf2v_turbo_2stage.';

/**
 * outputScale is retired: MiniMax H3 1080p and 2K output are the two-stage model
 * ids, and the socket refuses any request or estimate that carries the field.
 * It is gone from the types, so this only catches untyped callers — and fails
 * them before any request instead of silently delivering the standard size.
 */
export function rejectRetiredOutputScale(params: object): void {
  if ((params as { outputScale?: unknown }).outputScale !== undefined) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: RETIRED_OUTPUT_SCALE_MESSAGE
    });
  }
}

function validateMinimaxH3Params(params: VideoProjectParams): void {
  if (!isMinimaxH3Model(params.modelId)) return;

  const invalid = (message: string): never => {
    throw new ApiError(400, { status: 'error', errorCode: 0, message });
  };
  if (params.fps !== undefined && params.fps !== 24) {
    invalid('MiniMax H3 fps is fixed at 24. Omit fps or set it to 24.');
  }
  // FastH3 Reference ends in `_turbo` but is distilled to 8 steps, so it is
  // neither a 4-step Turbo id nor a Balanced one. Prism and Singularity V3
  // recipes are 8 steps too.
  const isFastH3Reference = isMinimaxH3FastH3ReferenceModel(params.modelId);
  const isPrism = isMinimaxH3PrismModel(params.modelId);
  const isSingularityV3 = isMinimaxH3SingularityV3Model(params.modelId);
  const isTurbo = isMinimaxH3TurboModel(params.modelId);
  const isBalanced = isMinimaxH3BalancedModel(params.modelId);
  const expectedSteps = isMinimaxH3ControlModel(params.modelId)
    ? 40
    : isFastH3Reference || isPrism || isSingularityV3
      ? 8
      : isTurbo
        ? 4
        : isBalanced
          ? 8
          : 20;
  if (params.steps !== undefined && params.steps !== expectedSteps) {
    const tier = isFastH3Reference
      ? ' FastH3 Reference'
      : isSingularityV3
        ? ' Singularity V3'
        : isPrism
          ? ' Prism'
          : isTurbo
            ? ' Turbo'
            : isBalanced
              ? ' Balanced'
              : '';
    invalid(`MiniMax H3${tier} steps are fixed at ${expectedSteps}.`);
  }
  if (params.guidance !== undefined && params.guidance !== 1) {
    invalid('MiniMax H3 guidance is fixed at 1.');
  }
  if (params.negativePrompt?.trim()) {
    invalid('MiniMax H3 has no negative-prompt input. Put requested exclusions in positivePrompt.');
  }
  if (params.frames !== undefined) {
    const frames = Number(params.frames);
    if (
      !Number.isInteger(frames) ||
      frames < MINIMAX_H3_MIN_FRAMES ||
      frames > MINIMAX_H3_MAX_FRAMES ||
      (frames - MINIMAX_H3_BASE_FRAMES) % MINIMAX_H3_FRAME_STEP !== 0
    ) {
      invalid('MiniMax H3 frames must be 124 + n*17 in the inclusive range 124-362.');
    }
  }
  if ((params.width === undefined) !== (params.height === undefined)) {
    invalid('MiniMax H3 width and height must be provided together.');
  }
  if (params.width !== undefined && params.height !== undefined) {
    const width = Number(params.width);
    const height = Number(params.height);
    if (
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      width < MINIMAX_H3_DIMENSION_STEP ||
      height < MINIMAX_H3_DIMENSION_STEP ||
      width > MINIMAX_H3_MAX_DIMENSION ||
      height > MINIMAX_H3_MAX_DIMENSION ||
      width % MINIMAX_H3_DIMENSION_STEP !== 0 ||
      height % MINIMAX_H3_DIMENSION_STEP !== 0 ||
      width * height > MINIMAX_H3_MAX_PIXELS
    ) {
      invalid(
        'MiniMax H3 dimensions must use a 32px grid, stay at or below 1344px per axis, and fit within 1,032,192 pixels.'
      );
    }
  }
  // The worker derives the audio window from frames/24, so a caller-sent
  // audioDuration would be ignored.
  if (params.audioDuration !== undefined) {
    invalid(
      'MiniMax H3 has no audioDuration input. Set frames or duration; the uploaded audio is trimmed to the video length.'
    );
  }
  if (isMinimaxH3AudioGuideModel(params.modelId)) {
    const workflow = getVideoWorkflowType(params.modelId);
    if (params.generateAudio === false) {
      invalid(
        `MiniMax H3 ${workflow} output always carries the uploaded audio. Omit generateAudio or set it to true.`
      );
    }
    if (
      params.audioStart !== undefined &&
      (typeof params.audioStart !== 'number' ||
        !Number.isFinite(params.audioStart) ||
        params.audioStart < 0)
    ) {
      invalid(`MiniMax H3 ${workflow} audioStart must be a number of seconds, 0 or greater.`);
    }
  } else if (params.audioStart !== undefined) {
    invalid(
      'audioStart is supported only by the MiniMax H3 FastH3 audio-guide workflows (minimax-h3-fastvideo-int8_ia2v_turbo, minimax-h3-fastvideo-int8_flfa2v_turbo, minimax-h3-fastvideo-int8_a2v_turbo and their _2stage ids).'
    );
  }
}

function asReferenceUrlArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((url): url is string => typeof url === 'string' && url.trim().length > 0);
}

function validateReferenceUrlArray(value: unknown, propertyName: string): void {
  if (value === undefined) return;
  if (!Array.isArray(value)) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: `${propertyName} must be an array of URL strings.`
    });
  }
  if (value.some((url) => typeof url !== 'string' || url.trim().length === 0)) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: `${propertyName} must contain only non-empty URL strings.`
    });
  }
}

/**
 * Per-model Seedance loose-reference caps. These mirror
 * `catalogs/seedance-reference-limits.json` in `@sogni-ai/sogni-protocol`,
 * which is the language-neutral source of truth every SDK reads.
 *
 * The caps are NOT uniform across the family: Seedance 2.5 accepts a much
 * larger reference budget than the 2.0 generation, so a single shared bound
 * would silently clamp 2.5 requests down to 2.0's limits.
 */
const SEEDANCE_REFERENCE_LIMITS_BY_MODEL: Record<
  string,
  { images: number; videos: number; audios: number; assets: number }
> = {
  'seedance-2-0': { images: 9, videos: 3, audios: 3, assets: 12 },
  'seedance-2-0-mini': { images: 9, videos: 3, audios: 3, assets: 12 },
  // Seedance 2.0 Mini Uncensored: the same model and limits as Seedance 2.0 Mini.
  'seedance-2-0-mini-uncensored': { images: 9, videos: 3, audios: 3, assets: 12 },
  // legacy alias: Seedance 2.0 Fast was retired 2026-08; Mini replaced it
  'seedance-2-0-fast': { images: 9, videos: 3, audios: 3, assets: 12 },
  'seedance-2-5': { images: 30, videos: 10, audios: 10, assets: 50 },
  'seedance-2-5-flash': { images: 10, videos: 5, audios: 5, assets: 20 },
  'seedance-2-5-flash-uncensored': { images: 10, videos: 5, audios: 5, assets: 20 },
  // Seedance 2.5 Uncensored: the same model and limits as Seedance 2.5.
  'seedance-2-5-uncensored': { images: 30, videos: 10, audios: 10, assets: 50 },
  'seedance-2-6': { images: 30, videos: 10, audios: 10, assets: 50 },
  'seedance-2-6-flash': { images: 10, videos: 5, audios: 5, assets: 20 },
  'seedance-2-6-flash-uncensored': { images: 10, videos: 5, audios: 5, assets: 20 },
  // Seedance 2.6 Uncensored: the same model and limits as Seedance 2.6.
  'seedance-2-6-uncensored': { images: 30, videos: 10, audios: 10, assets: 50 }
};

function seedanceReferenceLimits(modelId: string): {
  images: number;
  videos: number;
  audios: number;
  assets: number;
} {
  const limits = SEEDANCE_REFERENCE_LIMITS_BY_MODEL[modelId];
  if (!limits) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: `Unknown Seedance model "${modelId}"; no reference-asset limits are defined for it.`
    });
  }
  return limits;
}

function validateSeedanceReferenceAssets(params: VideoProjectParams): void {
  validateReferenceUrlArray(params.referenceImageUrls, 'referenceImageUrls');
  validateReferenceUrlArray(params.referenceVideoUrls, 'referenceVideoUrls');
  validateReferenceUrlArray(params.referenceAudioUrls, 'referenceAudioUrls');

  const limits = seedanceReferenceLimits(params.modelId);

  const imageCount =
    (params.referenceImage ? 1 : 0) +
    (params.referenceImageEnd ? 1 : 0) +
    asReferenceUrlArray(params.referenceImageUrls).length;
  const videoCount =
    (params.referenceVideo ? 1 : 0) + asReferenceUrlArray(params.referenceVideoUrls).length;
  const audioCount =
    (params.referenceAudio || params.referenceAudioIdentity ? 1 : 0) +
    asReferenceUrlArray(params.referenceAudioUrls).length;
  const totalAssetCount = imageCount + videoCount + audioCount;

  if (imageCount > limits.images) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: `${params.modelId} supports at most ${limits.images} image assets.`
    });
  }
  if (videoCount > limits.videos) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: `${params.modelId} supports at most ${limits.videos} video assets.`
    });
  }
  if (audioCount > limits.audios) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: `${params.modelId} supports at most ${limits.audios} audio assets.`
    });
  }
  if (totalAssetCount > limits.assets) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: `${params.modelId} supports at most ${limits.assets} total asset files.`
    });
  }
  if (
    !isSeedance25Model(params.modelId) &&
    !isSeedance26Model(params.modelId) &&
    audioCount > 0 &&
    imageCount === 0 &&
    videoCount === 0
  ) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'Seedance audio references require at least one image or video reference.'
    });
  }
}

/**
 * Wan 3 uses one model ID for every supported video operation. Frame anchors
 * (`referenceImage` / `referenceImageEnd`) and loose multimodal references are
 * two mutually-exclusive request shapes in the upstream API.
 */
function validateWan3ReferenceAssets(params: VideoProjectParams): void {
  const isEnhanced = isWan3EnhancedModel(params.modelId);
  for (const field of ['referenceImageUrls', 'referenceVideoUrls', 'referenceAudioUrls'] as const) {
    const urls = params[field];
    validateReferenceUrlArray(urls, field);
  }

  for (const [field, value] of [
    ['referenceFileUrl', params.referenceFileUrl],
    ['referenceLinkUrl', params.referenceLinkUrl]
  ] as const) {
    if (value === undefined) continue;
    if (typeof value !== 'string' || !value.trim()) {
      throw new ApiError(400, {
        status: 'error',
        errorCode: 0,
        message: `${field} must be a non-empty public HTTPS URL.`
      });
    }
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:') throw new Error('not HTTPS');
    } catch {
      throw new ApiError(400, {
        status: 'error',
        errorCode: 0,
        message: `${field} must be a valid public HTTPS URL.`
      });
    }
  }

  if (params.referenceFileUrl && params.referenceLinkUrl) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'Wan 3 accepts either one reference file or one reference link, not both.'
    });
  }
  if (isEnhanced && (params.referenceFileUrl || params.referenceLinkUrl)) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'Wan 3.0 Enhanced does not accept document or webpage references.'
    });
  }
  if (params.promptExtend !== undefined && typeof params.promptExtend !== 'boolean') {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'Wan 3 promptExtend must be a boolean.'
    });
  }
  // smartDuration is retired. It let Wan 3 choose 2-30s AFTER admission, so the
  // quote had to reserve the 30-second maximum for a render that usually came
  // back far shorter — and the Wan 3 Enhanced launch credit settled against that
  // reserved ceiling rather than the delivered video. Send an explicit duration,
  // which covers the identical range and is charged exactly as quoted.
  // The server rejects it too; this only fails faster and closer to the caller.
  if (params.smartDuration !== undefined) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message:
        'Wan 3 smartDuration has been retired. Send an explicit duration between 2 and 30 seconds instead.'
    });
  }
  if (params.fps !== undefined && params.fps !== 30) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'Wan 3 output is fixed at 30 fps.'
    });
  }
  const allowedRatios = new Set(['adaptive', '16:9', '4:3', '1:1', '3:4', '9:16']);
  if (params.ratio !== undefined && !allowedRatios.has(params.ratio)) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'Wan 3 ratio must be adaptive, 16:9, 4:3, 1:1, 3:4, or 9:16.'
    });
  }
  if (params.referenceAudioIdentity || params.referenceMask) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'Wan 3 does not support audio-identity or mask inputs.'
    });
  }
  if (params.seed !== undefined) {
    const seed = Number(params.seed);
    if (!Number.isInteger(seed) || seed < 0 || seed > 2_147_483_647) {
      throw new ApiError(400, {
        status: 'error',
        errorCode: 0,
        message: 'Wan 3 seed must be an integer from 0 through 2147483647.'
      });
    }
  }

  const looseImageCount = asReferenceUrlArray(params.referenceImageUrls).length;
  const videoCount =
    (params.referenceVideo ? 1 : 0) + asReferenceUrlArray(params.referenceVideoUrls).length;
  const audioCount =
    (params.referenceAudio ? 1 : 0) + asReferenceUrlArray(params.referenceAudioUrls).length;
  const hasFrameAnchors = Boolean(params.referenceImage || params.referenceImageEnd);
  const hasDocumentContext = Boolean(params.referenceFileUrl || params.referenceLinkUrl);
  const hasLooseReferences =
    looseImageCount > 0 || videoCount > 0 || audioCount > 0 || hasDocumentContext;

  if (!isEnhanced && params.referenceImageEnd && !params.referenceImage) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'Wan 3 last-frame generation requires a first-frame referenceImage.'
    });
  }
  if (hasFrameAnchors && hasLooseReferences) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message:
        'Wan 3 first/last-frame anchors cannot be combined with loose media, file, or link references.'
    });
  }
  if (looseImageCount > 10) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'Wan 3 supports at most 10 reference images.'
    });
  }
  if (videoCount > 5) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'Wan 3 supports at most 5 reference videos.'
    });
  }
  if (audioCount > 5) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'Wan 3 supports at most 5 reference audio clips.'
    });
  }
  if (!String(params.positivePrompt || '').trim() && !hasFrameAnchors && !hasLooseReferences) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'Wan 3 requires a prompt or at least one media, file, or link input.'
    });
  }
}

/**
 * HappyWan and HappyWan Prime unified request validation.
 *
 * Supports text-to-video, first/last-frame anchors, and loose multimodal
 * references (up to 50 images, 10 videos, 10 audios; 70 max total) with
 * optional `referenceTaskType` (`reference`, `edit`, or `extend`). Frame
 * anchors and loose references are mutually exclusive, and document/webpage
 * context URLs are unsupported.
 */
function validateHappywanReferenceAssets(params: VideoProjectParams): void {
  for (const field of ['referenceImageUrls', 'referenceVideoUrls', 'referenceAudioUrls'] as const) {
    validateReferenceUrlArray(params[field], field);
  }
  if (params.referenceFileUrl !== undefined || params.referenceLinkUrl !== undefined) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'HappyWan does not support document or webpage references.'
    });
  }
  if (params.seedanceTaskType !== undefined) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'Use referenceTaskType instead of seedanceTaskType for HappyWan.'
    });
  }
  if (params.smartDuration !== undefined) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message:
        'HappyWan does not support smartDuration. Send an explicit duration between 2 and 45 seconds instead.'
    });
  }
  if (params.fps !== undefined && params.fps !== 24) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'HappyWan output is fixed at 24 fps.'
    });
  }
  const allowedRatios = new Set(['adaptive', '21:9', '16:9', '4:3', '1:1', '3:4', '9:16']);
  if (params.ratio !== undefined && !allowedRatios.has(params.ratio)) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'HappyWan ratio must be adaptive, 21:9, 16:9, 4:3, 1:1, 3:4, or 9:16.'
    });
  }
  if (params.referenceAudioIdentity || params.referenceMask) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'HappyWan does not support audio-identity or mask inputs.'
    });
  }
  if (params.seed !== undefined) {
    const seed = Number(params.seed);
    if (!Number.isInteger(seed) || seed < 0 || seed > 2_147_483_647) {
      throw new ApiError(400, {
        status: 'error',
        errorCode: 0,
        message: 'HappyWan seed must be an integer from 0 through 2147483647.'
      });
    }
  }
  const taskType = params.referenceTaskType;
  if (taskType !== undefined && !new Set(['reference', 'edit', 'extend']).has(taskType as string)) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'referenceTaskType must be reference, edit, or extend.'
    });
  }

  const looseImageCount = asReferenceUrlArray(params.referenceImageUrls).length;
  const videoCount =
    (params.referenceVideo ? 1 : 0) + asReferenceUrlArray(params.referenceVideoUrls).length;
  const audioCount =
    (params.referenceAudio ? 1 : 0) + asReferenceUrlArray(params.referenceAudioUrls).length;
  const hasFrameAnchors = Boolean(params.referenceImage || params.referenceImageEnd);
  const hasLooseReferences = looseImageCount > 0 || videoCount > 0 || audioCount > 0;
  const totalLooseReferences = looseImageCount + videoCount + audioCount;

  if (hasFrameAnchors && hasLooseReferences) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message:
        'HappyWan first/last-frame anchors cannot be combined with loose image, video, or audio references.'
    });
  }
  if (taskType !== undefined && hasFrameAnchors) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message:
        'referenceTaskType is for HappyWan loose-reference, edit, or extend requests; omit it for first/last-frame generation.'
    });
  }
  if ((taskType === 'edit' || taskType === 'extend') && videoCount === 0) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: `HappyWan ${taskType} requires at least one reference video.`
    });
  }
  if (taskType === 'extend' && (looseImageCount > 0 || audioCount > 0)) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message:
        'HappyWan extend accepts reference videos only; remove reference images and audio, or use referenceTaskType="reference".'
    });
  }
  if (taskType === 'reference' && !hasLooseReferences) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'HappyWan reference requires at least one loose image, video, or audio reference.'
    });
  }
  if (looseImageCount > 50) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'HappyWan supports at most 50 reference images.'
    });
  }
  if (videoCount > 10) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'HappyWan supports at most 10 reference videos.'
    });
  }
  if (audioCount > 10) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'HappyWan supports at most 10 reference audio clips.'
    });
  }
  if (totalLooseReferences > 70) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'HappyWan supports at most 70 total reference assets.'
    });
  }
  if (!String(params.positivePrompt || '').trim() && !hasFrameAnchors && !hasLooseReferences) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'HappyWan requires a prompt or at least one media input.'
    });
  }
}

/**
 * PixVerse V7 unified request validation.
 *
 * Supports text-to-video (no refs), single-image I2V (`referenceImage` alone),
 * and Fusion R2V (up to 30 images, 5 videos, and 5 audio clips; 40 total max;
 * audio-only Fusion allowed). Duration is whole integers 3–60 seconds at fixed
 * 24fps. End-frame (`referenceImageEnd`), MOV output, `returnLastFrame`,
 * `referenceTaskType`, `seedanceTaskType`, document/webpage URLs, and
 * `smartDuration` are unsupported.
 */
export function validatePixverseReferenceAssets(params: VideoProjectParams): void {
  const isV7 = params.modelId === 'pixverse-v7';
  for (const field of ['referenceImageUrls', 'referenceVideoUrls', 'referenceAudioUrls'] as const) {
    validateReferenceUrlArray(params[field], field);
  }
  if (params.referenceImageEnd) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'PixVerse V7 does not support referenceImageEnd (end-frame / first-last-frame).'
    });
  }
  if (params.referenceFileUrl !== undefined || params.referenceLinkUrl !== undefined) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'PixVerse V7 does not support document or webpage references.'
    });
  }
  if (params.referenceTaskType !== undefined) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'PixVerse V7 does not support referenceTaskType.'
    });
  }
  if (params.seedanceTaskType !== undefined) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'PixVerse V7 does not support seedanceTaskType.'
    });
  }
  if (params.smartDuration !== undefined) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message:
        'PixVerse V7 does not support smartDuration. Send an explicit whole-integer duration between 3 and 60 seconds instead.'
    });
  }
  if (params.fps !== undefined && params.fps !== 24) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'PixVerse V7 output is fixed at 24 fps.'
    });
  }
  if (params.duration !== undefined) {
    const duration = Number(params.duration);
    if (!Number.isInteger(duration) || duration < 3 || duration > 60) {
      throw new ApiError(400, {
        status: 'error',
        errorCode: 0,
        message: 'PixVerse V7 duration must be a whole integer between 3 and 60 seconds.'
      });
    }
  }
  if (params.generateAudio !== undefined && typeof params.generateAudio !== 'boolean') {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'PixVerse V7 generateAudio must be a boolean.'
    });
  }
  if (params.referenceAudioIdentity || params.referenceMask) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'PixVerse V7 does not support audio-identity or mask inputs.'
    });
  }
  if (params.seed !== undefined) {
    const seed = Number(params.seed);
    if (!Number.isInteger(seed) || seed < (isV7 ? -1 : 0) || seed > 2_147_483_647) {
      throw new ApiError(400, {
        status: 'error',
        errorCode: 0,
        message: isV7
          ? 'PixVerse V7 seed must be -1 (random) or an integer from 0 through 2147483647.'
          : 'PixVerse V7 seed must be an integer from 0 through 2147483647.'
      });
    }
  }

  const imageCount =
    (params.referenceImage ? 1 : 0) + asReferenceUrlArray(params.referenceImageUrls).length;
  const videoCount =
    (params.referenceVideo ? 1 : 0) + asReferenceUrlArray(params.referenceVideoUrls).length;
  const audioCount =
    (params.referenceAudio ? 1 : 0) + asReferenceUrlArray(params.referenceAudioUrls).length;
  const totalAssets = imageCount + videoCount + audioCount;

  if (imageCount > 30) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'PixVerse V7 supports at most 30 reference images.'
    });
  }
  if (videoCount > 5) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'PixVerse V7 supports at most 5 reference videos.'
    });
  }
  if (audioCount > 5) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'PixVerse V7 supports at most 5 reference audio clips.'
    });
  }
  if (totalAssets > 40) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'PixVerse V7 supports at most 40 total reference assets.'
    });
  }
  if (isV7) {
    const invalid = (message: string): never => {
      throw new ApiError(400, { status: 'error', errorCode: 0, message: `PixVerse V7 ${message}` });
    };
    if (params.referenceImage && totalAssets > 1) {
      invalid('cannot combine a start-frame image with loose image, video, or audio references.');
    }
    const ratios = ['16:9', '9:16', '4:3', '3:4', '1:1', '2:3', '3:2', '21:9'];
    if (params.ratio !== undefined && !ratios.includes(params.ratio)) {
      invalid(`ratio must be one of ${ratios.join(', ')}.`);
    }
    const prompt = typeof params.positivePrompt === 'string' ? params.positivePrompt : '';
    if (prompt.length > 20000) invalid('prompt must be 20000 characters or fewer.');
    const audioOnly = audioCount > 0 && imageCount === 0 && videoCount === 0;
    if (!audioOnly && !prompt.trim()) {
      invalid('requires a non-empty prompt unless audio-only Fusion is used.');
    }
    for (const field of ['referenceVideoUrls', 'referenceAudioUrls'] as const) {
      const urls = asReferenceUrlArray(params[field]).map((url) => url.trim());
      if (new Set(urls).size !== urls.length) invalid(`${field} must not contain duplicate URLs.`);
    }
  } else if (!String(params.positivePrompt || '').trim() && totalAssets === 0) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'PixVerse V7 requires a prompt or at least one media input.'
    });
  }
}

function getMaxVideoDuration(modelId: string): number {
  if (isMinimaxH3Model(modelId)) {
    // 362 frames at a fixed 24fps, the top of the H3 frame grid.
    return MINIMAX_H3_MAX_DURATION;
  }
  if (isPixverseModel(modelId)) {
    return 60;
  }
  if (isHappywanModel(modelId)) {
    return 45;
  }
  if (isSeedance25Model(modelId) || isSeedance26Model(modelId)) {
    // Seedance 2.5 and 2.6 render up to 30s in a single call; 2.0/Mini cap at 15s.
    return 30;
  }
  if (isWan3Model(modelId)) {
    return 30;
  }
  if (isExternalApiVideoModel(modelId)) {
    return 15;
  }
  if (isLtx2Model(modelId) || isWanAnimateModel(modelId)) {
    return 20;
  }
  return 10;
}

// Mac worker can't process the data if some of the fields are missing, so we need to provide a default template
function getTemplate() {
  return {
    selectedUpscalingModel: 'OFF',
    cnVideoFramesSketch: [],
    cnVideoFramesSegmentedSubject: [],
    cnVideoFramesFace: [],
    doCanvasBlending: false,
    animationIsOn: false,
    cnVideoFramesBoth: [],
    cnVideoFramesDepth: [],
    keyFrames: [
      {
        stepsIsEnabled: true,
        siRotation: 0,
        siDragOffsetIsEnabled: true,
        strength: 0.5,
        siZoomScaleIsEnabled: true,
        isEnabled: true,
        processing: 'CPU, GPU',
        useLastImageAsGuideImageInAnimation: true,
        guidanceScaleIsEnabled: true,
        siImageBackgroundColor: 'black',
        cnDragOffset: [0, 0],
        scheduler: null,
        timeStepSpacing: null,
        steps: 20,
        cnRotation: 0,
        guidanceScale: 7.5,
        siZoomScale: 1,
        modelID: '',
        cnRotationIsEnabled: true,
        negativePrompt: '',
        startingImageZoomPanIsOn: false,
        seed: undefined,
        siRotationIsEnabled: true,
        cnImageBackgroundColor: 'clear',
        strengthIsEnabled: true,
        siDragOffset: [0, 0],
        useLastImageAsCNImageInAnimation: false,
        positivePrompt: '',
        controlNetZoomPanIsOn: false,
        cnZoomScaleIsEnabled: true,
        currentControlNets: null,
        stylePrompt: '',
        cnDragOffsetIsEnabled: true,
        frameIndex: 0,
        startingImage: null,
        cnZoomScale: 1
      }
    ],
    previews: 5,
    frameRate: 24,
    generatedVideoSeconds: 10,
    canvasIsOn: false,
    cnVideoFrames: [],
    disableSafety: false,
    cnVideoFramesSegmentedBackground: [],
    cnVideoFramesSegmented: [],
    numberOfImages: 1,
    cnVideoFramesPose: [],
    jobID: '',
    siVideoFrames: []
  };
}

function getControlNet(params: ControlNetParams): ControlNetParamsRaw[] {
  const cn: ControlNetParamsRaw = {
    name: params.name,
    cnImageState: 'original',
    hasImage: !!params.image
  };
  if (params.strength !== undefined) {
    cn.controlStrength = validateNumber(params.strength, {
      min: 0,
      max: 1,
      propertyName: 'strength'
    });
  }
  if (params.mode) {
    switch (params.mode) {
      case 'balanced':
        cn.controlMode = 0;
        break;
      case 'prompt_priority':
        cn.controlMode = 1;
        break;
      case 'cn_priority':
        cn.controlMode = 2;
        break;
      default:
        throw new Error(`Invalid control mode ${params.mode}`);
    }
  }
  if (params.guidanceStart !== undefined) {
    cn.controlGuidanceStart = validateNumber(params.guidanceStart, {
      min: 0,
      max: 1,
      propertyName: 'guidanceStart'
    });
  }
  if (params.guidanceEnd !== undefined) {
    cn.controlGuidanceEnd = validateNumber(params.guidanceEnd, {
      min: 0,
      max: 1,
      propertyName: 'guidanceEnd'
    });
  }
  if (params.preprocess !== undefined) {
    if (typeof params.preprocess !== 'boolean') {
      throw new Error('controlNet.preprocess must be a boolean');
    }
    // Sent only when true, so requests without it stay identical to before.
    if (params.preprocess) {
      cn.preprocess = true;
    }
  }
  return [cn];
}

/**
 * LTX 2.5/2.3 sends the name and a 0-1 strength. MiniMax H3 Control also takes a 0-1
 * strength (the model author's documented range; higher values break the video), plus
 * preprocess and the guidance window, which only it reads, so they are sent only for
 * that model.
 */
function getVideoControlNet(
  params: VideoControlNetParams,
  isMinimaxH3Control: boolean
): VideoControlNetParamsRaw[] {
  const cn: VideoControlNetParamsRaw = {
    name: params.name
  };
  if (params.strength !== undefined) {
    cn.controlStrength = validateNumber(params.strength, {
      min: 0,
      max: 1,
      propertyName: 'strength'
    });
  }
  if (isMinimaxH3Control) {
    if (params.preprocess !== undefined) cn.preprocess = params.preprocess;
    if (params.guidanceStart !== undefined) cn.controlGuidanceStart = params.guidanceStart;
    if (params.guidanceEnd !== undefined) cn.controlGuidanceEnd = params.guidanceEnd;
    if (params.preserveUnmasked !== undefined) {
      if (typeof params.preserveUnmasked !== 'boolean') {
        throw new Error('controlNet.preserveUnmasked must be a boolean');
      }
      if (params.preserveUnmasked) cn.preserveUnmasked = true;
    }
    if (params.preserveAudio !== undefined) {
      if (typeof params.preserveAudio !== 'boolean') {
        throw new Error('controlNet.preserveAudio must be a boolean');
      }
      if (params.preserveAudio) cn.preserveAudio = true;
    }
  }
  return [cn];
}

function normalizeSam3Prompt(
  prompt: Sam3ImagePrompt
  // multimask is emitted only on the point path, so it stays optional here.
): Required<Pick<Sam3ImagePrompt, 'points' | 'boxes' | 'threshold' | 'applyMask'>> &
  Pick<Sam3ImagePrompt, 'text' | 'multimask' | 'maxInstances'> {
  if (!prompt || typeof prompt !== 'object' || Array.isArray(prompt)) {
    throw new Error('sam3Prompt must be an object');
  }
  const allowedRootKeys = new Set([
    'points',
    'boxes',
    'text',
    'threshold',
    'multimask',
    'applyMask',
    'maxInstances'
  ]);
  const unknownRootKeys = Object.keys(prompt).filter((key) => !allowedRootKeys.has(key));
  if (unknownRootKeys.length > 0) {
    throw new Error(`sam3Prompt contains unsupported fields: ${unknownRootKeys.join(', ')}`);
  }
  const coordinate = (value: unknown, field: string) => {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
      throw new Error(`${field} must be a finite normalized coordinate from 0 to 1`);
    }
    return value;
  };

  const points = prompt.points || [];
  if (!Array.isArray(points) || points.length > MAX_SAM3_POINTS) {
    throw new Error(`sam3Prompt.points must contain at most ${MAX_SAM3_POINTS} entries`);
  }
  const normalizedPoints = points.map((point, index) => {
    if (!point || typeof point !== 'object' || Array.isArray(point)) {
      throw new Error(`sam3Prompt.points[${index}] must be an object`);
    }
    const unknown = Object.keys(point).filter((key) => !['x', 'y', 'label'].includes(key));
    if (unknown.length > 0) {
      throw new Error(`sam3Prompt.points[${index}] contains unsupported fields`);
    }
    if (point.label !== 'positive' && point.label !== 'negative') {
      throw new Error(`sam3Prompt.points[${index}].label must be "positive" or "negative"`);
    }
    return {
      x: coordinate(point.x, `sam3Prompt.points[${index}].x`),
      y: coordinate(point.y, `sam3Prompt.points[${index}].y`),
      label: point.label
    };
  });

  const boxes = prompt.boxes || [];
  if (!Array.isArray(boxes) || boxes.length > MAX_SAM3_BOXES) {
    throw new Error(`sam3Prompt.boxes must contain at most ${MAX_SAM3_BOXES} entries`);
  }
  const normalizedBoxes = boxes.map((box, index) => {
    if (!box || typeof box !== 'object' || Array.isArray(box)) {
      throw new Error(`sam3Prompt.boxes[${index}] must be an object`);
    }
    const unknown = Object.keys(box).filter(
      (key) => !['x0', 'y0', 'x1', 'y1', 'label'].includes(key)
    );
    if (unknown.length > 0) {
      throw new Error(`sam3Prompt.boxes[${index}] contains unsupported fields`);
    }
    if (box.label !== undefined && box.label !== 'positive' && box.label !== 'negative') {
      throw new Error(`sam3Prompt.boxes[${index}].label must be "positive" or "negative"`);
    }
    const normalized = {
      x0: coordinate(box.x0, `sam3Prompt.boxes[${index}].x0`),
      y0: coordinate(box.y0, `sam3Prompt.boxes[${index}].y0`),
      x1: coordinate(box.x1, `sam3Prompt.boxes[${index}].x1`),
      y1: coordinate(box.y1, `sam3Prompt.boxes[${index}].y1`),
      // Boxes have always been positive exemplars, so an absent label leaves
      // every existing caller on exactly its current behavior.
      label: box.label === undefined ? ('positive' as const) : box.label
    };
    if (normalized.x0 >= normalized.x1 || normalized.y0 >= normalized.y1) {
      throw new Error(`sam3Prompt.boxes[${index}] must have x0 < x1 and y0 < y1`);
    }
    return normalized;
  });

  let text: string | undefined;
  if (prompt.text !== undefined) {
    if (typeof prompt.text !== 'string') throw new Error('sam3Prompt.text must be a string');
    text = prompt.text.trim();
    if (!text || text.length > MAX_SAM3_TEXT_LENGTH) {
      throw new Error(`sam3Prompt.text must contain 1 to ${MAX_SAM3_TEXT_LENGTH} characters`);
    }
  }
  if (normalizedPoints.length === 0 && normalizedBoxes.length === 0 && !text) {
    throw new Error('sam3Prompt requires at least one point, box, or text prompt');
  }
  if (text && normalizedPoints.length > 0) {
    throw new Error('sam3Prompt cannot combine text and point prompts');
  }
  if (normalizedPoints.length > 0 && normalizedBoxes.length > 1) {
    throw new Error('sam3Prompt supports at most one box when point prompts are present');
  }
  // SAM 3 takes an exclusion exemplar only alongside a text prompt; the
  // interactive point path has no way to express one.
  if (normalizedPoints.length > 0 && normalizedBoxes.some((box) => box.label === 'negative')) {
    throw new Error('sam3Prompt negative boxes require a text prompt');
  }
  if (
    prompt.threshold !== undefined &&
    (typeof prompt.threshold !== 'number' ||
      !Number.isFinite(prompt.threshold) ||
      prompt.threshold < 0 ||
      prompt.threshold > 1)
  ) {
    throw new Error('sam3Prompt.threshold must be a finite number from 0 to 1');
  }
  if (prompt.multimask !== undefined && typeof prompt.multimask !== 'boolean') {
    throw new Error('sam3Prompt.multimask must be a boolean');
  }
  // multimask chooses among SAM's whole/part/subpart candidates for one
  // ambiguous click, so it only means anything on the point path. Asking for it
  // without points is a mistake worth naming; explicitly declining it is not,
  // and rejecting `false` refuses a request that already says what the text path
  // does anyway. That cost a caller a working selection: the throw surfaced as
  // the generic "a worker couldn't complete this generation", which reads as a
  // capacity problem rather than a rejected field.
  if (prompt.multimask === true && normalizedPoints.length === 0) {
    throw new Error('sam3Prompt.multimask requires point prompts');
  }
  if (prompt.applyMask !== undefined && typeof prompt.applyMask !== 'boolean') {
    throw new Error('sam3Prompt.applyMask must be a boolean');
  }
  if (
    prompt.maxInstances !== undefined &&
    (!Number.isSafeInteger(prompt.maxInstances) ||
      prompt.maxInstances < 1 ||
      prompt.maxInstances > MAX_SAM3_INSTANCES)
  ) {
    throw new Error(`sam3Prompt.maxInstances must be an integer from 1 to ${MAX_SAM3_INSTANCES}`);
  }
  return {
    points: normalizedPoints,
    boxes: normalizedBoxes,
    ...(text ? { text } : {}),
    threshold: prompt.threshold === undefined ? 0.5 : prompt.threshold,
    ...(normalizedPoints.length > 0
      ? { multimask: prompt.multimask === undefined ? true : prompt.multimask }
      : {}),
    applyMask: prompt.applyMask === true,
    ...(prompt.maxInstances === undefined ? {} : { maxInstances: prompt.maxInstances })
  };
}

const SEAMLESS_TILING_IMAGE_MODELS = new Set([
  // Krea 2
  'krea2_turbo_fp8_scaled',
  'dark_beast_krea2_fp8',
  'krea2_identity_edit_v1_2',
  'krea2_identity_edit_sogni_v0_3_alpha',
  'dark_beast_krea2_identity_edit_v1_2',
  'krea2_identity_edit_v2',
  'krea2_general_edit_v2',
  'dark_beast_krea2_identity_edit_v2',
  'dark_beast_krea2_general_edit_v2',
  // FLUX.1 (Chroma uses comfy/ldm/chroma/model.py without torus attention)
  'flux1-schnell-fp8',
  // FLUX.3 Klein
  'flux3_image_klein_sd_int8_convrot',
  // MOSS Image (non-Steppe)
  'moss_image_sft_int8_convrot',
  'moss_image_sft_dmd8_int8_convrot',
  // Qwen Image
  'qwen_image_2512_fp8',
  'qwen_image_2512_fp8_lightning',
  'qwen_image_edit_2511_fp8',
  'qwen_image_edit_2511_fp8_lightning',
  // Z-Image
  'z_image_bf16',
  'z_image_turbo_bf16',
  'dark_beast_z_image_turbo_v9_bf16'
]);

function applySeamlessTilingParam(
  keyFrame: Record<string, any>,
  modelId: string,
  seamlessTiling: ImageProjectParams['seamlessTiling']
) {
  if (seamlessTiling === undefined) return;
  let tileX = false;
  let tileY = false;
  if (typeof seamlessTiling === 'boolean') {
    tileX = seamlessTiling;
    tileY = seamlessTiling;
  } else if (
    seamlessTiling &&
    typeof seamlessTiling === 'object' &&
    !Array.isArray(seamlessTiling)
  ) {
    const unknown = Object.keys(seamlessTiling).filter((k) => k !== 'x' && k !== 'y');
    if (unknown.length > 0) {
      throw new Error(
        `seamlessTiling only accepts boolean x and y axes (unexpected: ${unknown.join(', ')})`
      );
    }
    if (seamlessTiling.x !== undefined && typeof seamlessTiling.x !== 'boolean') {
      throw new Error('seamlessTiling.x must be a boolean');
    }
    if (seamlessTiling.y !== undefined && typeof seamlessTiling.y !== 'boolean') {
      throw new Error('seamlessTiling.y must be a boolean');
    }
    tileX = Boolean(seamlessTiling.x);
    tileY = Boolean(seamlessTiling.y);
  } else {
    throw new Error('seamlessTiling must be a boolean or an object with boolean x and/or y');
  }
  if (!tileX && !tileY) return;
  const supported =
    SEAMLESS_TILING_IMAGE_MODELS.has(modelId) ||
    (isMinimaxH3Model(modelId) && !modelId.endsWith('_2stage'));
  if (!supported) {
    throw new Error(`seamlessTiling is not supported by model ${modelId}`);
  }
  if (tileX) keyFrame.seamlessTileX = true;
  if (tileY) keyFrame.seamlessTileY = true;
}

function applyImageParams(
  inputKeyframe: Record<string, any>,
  params: ImageProjectParams,
  options: ImageModelOptions
) {
  if (isMossImageModel(params.modelId) && (params.startingImage || params.contextImages?.length)) {
    throw new Error(
      'MOSS-Image SFT generates from text and does not accept guide or reference images.'
    );
  }
  const keyFrame: Record<string, any> = {
    ...inputKeyframe,
    sizePreset: params.sizePreset
  };
  const contextImages = params.contextImages || [];
  for (const name of ['mossRopeScaleX', 'mossRopeScaleY'] as const) {
    const value = params[name];
    if (value === undefined) continue;
    if (!isMossImageModel(params.modelId) || params.modelId === MOSS_IMAGE_STEPPE_2X_MODEL_ID) {
      throw new Error(`${name} is only supported by MOSS-Image`);
    }
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) {
      throw new Error(`${name} must be a finite number between 0 and 100`);
    }
    if (value !== 1) keyFrame[name] = value;
  }
  applySeamlessTilingParam(keyFrame, params.modelId, params.seamlessTiling);
  for (let index = 1; index <= 16; index += 1) {
    keyFrame[`hasContextImage${index}`] = !!contextImages[index - 1];
  }
  // Sampler/scheduler handling: SDK validates and passes through as-is.
  // sogni-socket normalizes values for both ComfyUI and Forge workers.
  if (isComfyModel(params.modelId)) {
    // ComfyUI models use comfySampler/comfyScheduler fields
    if (params.modelId === MING_LAYER_MODEL_ID) {
      validateMingLayerRecipe(params);
      const source = params.startingImage;
      if (
        !(
          source === true ||
          (source instanceof Blob && source.size > 0) ||
          (source instanceof Uint8Array && source.byteLength > 0)
        ) ||
        params.contextImages?.length ||
        params.controlNet ||
        params.gptImageMask ||
        params.gptImageMaskUrl
      ) {
        throw new Error('Ming Image 0.2 Design-Layer requires exactly one starting image');
      }
      if (params.negativePrompt || params.loras?.length || params.loraStrengths?.length) {
        throw new Error('Ming Image 0.2 Design-Layer does not support negative prompts or LoRAs');
      }
      keyFrame.steps = 12;
      keyFrame.guidanceScale = 2;
      keyFrame.comfySampler = 'euler';
      keyFrame.comfyScheduler = 'simple';
      keyFrame.seed = params.seed ?? 42;
      if (params.transparentBackground === true)
        throw new Error('Transparent background is only available for Ming Image 0.2 Design');
      keyFrame.hasStartingImage = true;
      delete keyFrame.negativePrompt;
      delete keyFrame.strength;
      keyFrame.strengthIsEnabled = false;
    } else if (params.modelId === MING_IMAGE_DESIGN_MODEL_ID) {
      validateMingImageOptions(params);
      keyFrame.steps = MING_IMAGE_DESIGN_RECIPE.steps;
      keyFrame.guidanceScale = MING_IMAGE_DESIGN_RECIPE.guidance;
      keyFrame.comfySampler = MING_IMAGE_DESIGN_RECIPE.sampler;
      keyFrame.comfyScheduler = MING_IMAGE_DESIGN_RECIPE.scheduler;
      delete keyFrame.negativePrompt;
    } else {
      keyFrame.comfySampler = validateSampler(params.sampler, options);
      keyFrame.comfyScheduler = validateScheduler(params.scheduler, options);
    }
    keyFrame.vae = validateVae(params.vae, options);
  } else {
    // Legacy Forge models use scheduler/timeStepSpacing fields
    keyFrame.scheduler = validateSampler(params.sampler, options);
    keyFrame.timeStepSpacing = validateScheduler(params.scheduler, options);
  }

  if (params.startingImage && params.modelId !== MING_LAYER_MODEL_ID) {
    keyFrame.hasStartingImage = true;
    keyFrame.strengthIsEnabled = true;
    keyFrame.strength =
      1 -
      validateNumber(params.startingImageStrength ?? 0.5, {
        min: 0,
        max: 1,
        propertyName: 'startingImageStrength'
      });
  }

  if (params.modelId === SAM3_IMAGE_SEGMENT_WORKFLOW_ID) {
    if (!params.startingImage) {
      throw new Error('SAM3 image segmentation requires startingImage');
    }
    if (!params.sam3Prompt) {
      throw new Error('SAM3 image segmentation requires sam3Prompt');
    }
    keyFrame.sam3Prompt = normalizeSam3Prompt(params.sam3Prompt);
  } else if (params.sam3Prompt !== undefined) {
    throw new Error(`sam3Prompt is only supported by ${SAM3_IMAGE_SEGMENT_WORKFLOW_ID}`);
  }
  // BiRefNet background removal. One source image, no prompt, and one option:
  // the bare foreground matte, or that matte carried as the source image's
  // alpha channel. SAM 3's applyMask is a different field on a different model,
  // nested inside sam3Prompt, and the two are never read from the same place.
  if (params.modelId === BIREFNET_BACKGROUND_REMOVAL_WORKFLOW_ID) {
    if (!params.startingImage) {
      throw new Error('BiRefNet background removal requires startingImage');
    }
    if (params.applyMask !== undefined && typeof params.applyMask !== 'boolean') {
      throw new Error('applyMask must be a boolean');
    }
    keyFrame.applyMask = params.applyMask === true;
  } else if (params.applyMask !== undefined) {
    throw new Error(`applyMask is only supported by ${BIREFNET_BACKGROUND_REMOVAL_WORKFLOW_ID}`);
  }
  if (isPixal3dModel(params.modelId) && !params.startingImage) {
    throw new Error(
      isPixal3dMultiViewModel(params.modelId)
        ? 'Pixal3D multi-view reconstruction requires startingImage (the front view)'
        : 'Pixal3D reconstruction requires startingImage'
    );
  }
  // Pixal3D multi-view orbit views travel in fixed contextImage slots (left 1,
  // back 2, right 3). Any subset is allowed. The single-view graph has no input
  // for them, so it refuses them rather than charging for images it ignores,
  // and both Pixal3D ids refuse generic contextImages, whose slots carry no view.
  if (isPixal3dModel(params.modelId) && params.contextImages?.some(Boolean)) {
    throw new Error(
      isPixal3dMultiViewModel(params.modelId)
        ? `${PIXAL3D_MULTIVIEW_IMAGE_TO_3D_MODEL_ID} takes its orbit views as leftViewImage, backViewImage and rightViewImage, not contextImages`
        : `${PIXAL3D_WORKFLOW_ID} reconstructs from startingImage alone and does not support contextImages; use ${PIXAL3D_MULTIVIEW_IMAGE_TO_3D_MODEL_ID} for more views`
    );
  }
  for (const view of Object.keys(PIXAL3D_ORBIT_VIEW_SLOTS)) {
    const value = (params as Record<string, any>)[view];
    if (value === undefined) continue;
    if (!isPixal3dMultiViewModel(params.modelId)) {
      throw new Error(
        params.modelId === PIXAL3D_WORKFLOW_ID
          ? `${PIXAL3D_WORKFLOW_ID} reconstructs from startingImage alone and ignores ${view}; use ${PIXAL3D_MULTIVIEW_IMAGE_TO_3D_MODEL_ID} for orbit views`
          : `${view} is only supported by ${PIXAL3D_MULTIVIEW_IMAGE_TO_3D_MODEL_ID}`
      );
    }
    if (!value) {
      throw new Error(`${view} must be an image; leave it unset to omit that view`);
    }
  }
  for (const { slot } of getPixal3dOrbitViewSlots(params)) {
    keyFrame[`hasContextImage${slot}`] = true;
  }
  // Which of the two Pixal3D graphs to run. Unset is not the same as naming the
  // default: a worker resolves only the variants its own manifest declares, so
  // an unset field lets each worker run its own shipped default, while naming
  // one pins the graph for callers that need the other path.
  if (params.modelId === KANDINSKY_IMAGESR2_MODEL_ID) {
    // Kandinsky ImageSR 2.0: x2 unless x1 or x4 is named (this id only).
    if (!params.startingImage) {
      throw new Error(`${KANDINSKY_IMAGESR2_MODEL_ID} requires startingImage`);
    }
    const variant = params.templateVariant ?? KANDINSKY_IMAGESR2_DEFAULT_VARIANT;
    if (
      typeof variant !== 'string' ||
      !Object.prototype.hasOwnProperty.call(KANDINSKY_IMAGESR2_VARIANTS, variant)
    ) {
      throw new Error(
        `templateVariant must be one of: ${Object.keys(KANDINSKY_IMAGESR2_VARIANTS).join(', ')}`
      );
    }
    keyFrame.templateVariant = variant;
    // Size is checked only when the caller states the source size; the server
    // requires it either way and refuses a missing size itself.
    if (params.width !== undefined && params.height !== undefined) {
      validateKandinskyImageSr2Source(
        variant as KandinskyImageSr2Variant,
        params.width,
        params.height
      );
    }
  } else if (params.templateVariant !== undefined) {
    if (params.modelId !== PIXAL3D_WORKFLOW_ID) {
      throw new Error(`templateVariant is only supported by ${PIXAL3D_WORKFLOW_ID}`);
    }
    if (!PIXAL3D_TEMPLATE_VARIANTS.includes(params.templateVariant as Pixal3dTemplateVariant)) {
      throw new Error(`templateVariant must be one of: ${PIXAL3D_TEMPLATE_VARIANTS.join(', ')}`);
    }
    keyFrame.templateVariant = params.templateVariant;
  }
  for (const [key, limit] of Object.entries(PIXAL3D_REDUCE_ONLY_LIMITS)) {
    const requested = (params as Record<string, any>)[key];
    if (requested === undefined) continue;
    if (!isPixal3dModel(params.modelId)) {
      throw new Error(
        `${key} is only supported by ${PIXAL3D_WORKFLOW_ID} and ${PIXAL3D_MULTIVIEW_IMAGE_TO_3D_MODEL_ID}`
      );
    }
    if (!Number.isSafeInteger(requested) || requested < limit.min || requested > limit.max) {
      throw new Error(`${key} must be an integer from ${limit.min} to ${limit.max}`);
    }
    keyFrame[key] = requested;
  }

  if (params.controlNet) {
    keyFrame.currentControlNetsJob = getControlNet(params.controlNet);
  }

  // Set sizePreset to 'custom' if width/height are provided but sizePreset is not set
  let effectiveSizePreset = params.sizePreset;
  if (params.width && params.height && !params.sizePreset) {
    effectiveSizePreset = 'custom';
  }
  keyFrame.sizePreset = effectiveSizePreset;

  if (
    params.outputFormat === 'gif' &&
    (!effectiveSizePreset || effectiveSizePreset === 'custom' || params.width || params.height)
  ) {
    const dimensions = resolveGptImageGifSize(
      params.width,
      params.height,
      params.gptImageFrameCount
    );
    keyFrame.sizePreset = 'custom';
    keyFrame.width = dimensions.width;
    keyFrame.height = dimensions.height;
  } else if (effectiveSizePreset === 'custom' && params.width && params.height) {
    keyFrame.width = validateCustomImageSize(params.width, {
      modelId: params.modelId,
      propertyName: 'Width'
    });
    keyFrame.height = validateCustomImageSize(params.height, {
      modelId: params.modelId,
      propertyName: 'Height'
    });
  }
  if (params.modelId === MOSS_IMAGE_STEPPE_2X_MODEL_ID && keyFrame.width !== undefined) {
    validateMossImageSteppe2xSize(keyFrame.width, keyFrame.height);
  }
  validateGptImageOptions(params);
  for (const field of [
    'gptImageComplexity',
    'gptImageFrameCount',
    'gptImageFrameDurationMs',
    'gptImageMarkupUrl'
  ] as const) {
    if (params[field] !== undefined) keyFrame[field] = params[field];
  }
  validateSeedreamOptions(params);
  if (params.gptImageMask) {
    keyFrame.hasReferenceMask = true;
    keyFrame.referenceMaskContentType = 'image/png';
  }
  if (params.gptImageMaskUrl !== undefined) {
    keyFrame.gptImageMaskUrl = params.gptImageMaskUrl;
  }
  if (params.gptImageQuality !== undefined) {
    keyFrame.gptImageQuality = params.gptImageQuality;
  }
  if (params.gptImageBackground !== undefined) {
    keyFrame.gptImageBackground = params.gptImageBackground;
  }
  if (params.gptImageOutputCompression !== undefined) {
    keyFrame.gptImageOutputCompression = params.gptImageOutputCompression;
  }
  // Seedream options are written only when set, so requests without them keep
  // their exact shape. validateSeedreamOptions has refused every invalid mix.
  if (params.seedreamBackground !== undefined) {
    keyFrame.seedreamBackground = params.seedreamBackground;
  }
  if (params.seedreamLayerDecomposition !== undefined) {
    keyFrame.seedreamLayerDecomposition = params.seedreamLayerDecomposition;
    if (params.seedreamLayerDecomposition && params.seedreamLayerSize)
      keyFrame.seedreamLayerSize = params.seedreamLayerSize;
  }
  if (params.seedreamLayerMaxImages !== undefined) {
    keyFrame.seedreamLayerMaxImages = params.seedreamLayerMaxImages;
  }
  if (params.seedreamLayerTextRecognition !== undefined) {
    keyFrame.seedreamLayerTextRecognition = params.seedreamLayerTextRecognition;
  }
  return keyFrame;
}

const VIDEO_UPSCALE_TIMING_ERROR =
  'Omit the source timing, or supply the source video’s exact frame count and frame rate.';

/**
 * Upscale source timing is optional. The server probes the uploaded video and
 * adopts its exact frame count and frame rate when they are omitted; values a
 * caller does send must describe the source and are checked against it.
 *
 * These are sanity checks only. The SDK sets no maximum frame count or clip
 * length: the server's admission check is the one place that limit lives, and
 * it refuses a source that is too long with a clear error.
 */
function validateVideoUpscaleTiming(params: VideoProjectParams): void {
  const fps = params.fps === undefined ? undefined : Number(params.fps);
  if (fps !== undefined && (!Number.isFinite(fps) || fps < 1 || fps > 60)) {
    throw new Error(VIDEO_UPSCALE_TIMING_ERROR);
  }
  let frames = params.frames;
  if (frames === undefined && params.duration !== undefined) {
    // A duration identifies the source's frames only together with its exact rate.
    if (fps === undefined) throw new Error(VIDEO_UPSCALE_TIMING_ERROR);
    frames = Math.round(Number(params.duration) * fps);
  }
  if (frames === undefined) return;
  if (!Number.isInteger(frames) || frames < 1) {
    throw new Error(VIDEO_UPSCALE_TIMING_ERROR);
  }
}

/** Opt-in `sam3VideoPrompt` fields; a prompt without any of them is sent exactly as before. */
const SAM3_VIDEO_OPT_IN_KEYS = ['mask', 'objects', 'combine', 'frames', 'memory'] as const;

/** Video selection adopts the verified source; values a caller sends must look like source metadata. */
function withSam3VideoSourceMetadata<T extends Record<string, any>>(
  keyFrame: T,
  params: VideoProjectParams
): T {
  for (const name of ['width', 'height', 'frames', 'fps'] as const) {
    const value = params[name];
    if (value !== undefined) {
      if (!Number.isFinite(value) || value <= 0 || (name !== 'fps' && !Number.isSafeInteger(value)))
        throw new Error(`Video selection ${name} must match the source video.`);
      Object.assign(keyFrame, { [name]: value });
    }
  }
  return keyFrame;
}

function applyVideoParams(
  inputKeyframe: Record<string, any>,
  params: VideoProjectParams,
  options: VideoModelOptions
) {
  if (!isVideoModel(params.modelId)) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: 'Video generation is only supported for video models.'
    });
  }
  validateVideoWorkflowAssets(params);
  if (isVideoSegmentationModel(params.modelId)) {
    if (!params.referenceVideo || params.numberOfMedia !== 1)
      throw new Error('Video selection requires one uploaded referenceVideo and numberOfMedia: 1.');
    if (!params.sam3VideoPrompt) throw new Error('Video selection requires sam3VideoPrompt.');
    if (
      params.positivePrompt?.trim() ||
      params.negativePrompt?.trim() ||
      params.stylePrompt?.trim() ||
      params.referenceImage ||
      params.referenceImageEnd ||
      params.referenceAudio ||
      params.controlNet ||
      params.videoStart != null ||
      params.trimEndFrame ||
      params.teacacheThreshold != null ||
      params.loras?.length ||
      params.referenceAudioIdentity
    ) {
      throw new Error('Video selection accepts one complete source video and selection prompts.');
    }
    // The opt-in selection options (mask, objects, frames, memory) are carried to
    // the server unchanged; it validates them against the verified source. A
    // prompt without them takes the original path below, byte for byte.
    const sam3VideoPrompt = params.sam3VideoPrompt;
    if (SAM3_VIDEO_OPT_IN_KEYS.some((key) => sam3VideoPrompt[key] !== undefined)) {
      return withSam3VideoSourceMetadata(
        {
          ...inputKeyframe,
          hasReferenceVideo: true,
          sam3VideoPrompt: { ...sam3VideoPrompt },
          steps: 1,
          seed: 0,
          interpolation: 'none',
          generateAudio: false
        },
        params
      );
    }
    const {
      frameIndex = 0,
      objectIndex = 0,
      output = 'mask',
      edges = 'hard',
      ...selection
    } = params.sam3VideoPrompt;
    if (
      !Number.isSafeInteger(frameIndex) ||
      frameIndex < 0 ||
      frameIndex >= 900 ||
      !Number.isSafeInteger(objectIndex) ||
      objectIndex < 0 ||
      objectIndex > 31
    )
      throw new Error('Use a valid source frameIndex and objectIndex from 0 to 31.');
    if (output !== 'mask' || edges !== 'hard')
      throw new Error('Video selection supports hard mask output.');
    const imageSelection: NonNullable<ImageProjectParams['sam3Prompt']> = selection;
    if (
      imageSelection.applyMask ||
      (imageSelection.maxInstances !== undefined && imageSelection.maxInstances !== 1)
    )
      throw new Error('Video selection tracks one object; choose it with objectIndex.');
    const prompt = normalizeSam3Prompt(selection);
    if (!prompt.text && prompt.points?.length && objectIndex !== 0) {
      throw new Error('Point selections require objectIndex 0.');
    }
    if (!prompt.text && !prompt.points?.length && objectIndex >= (prompt.boxes?.length ?? 0)) {
      throw new Error('objectIndex must refer to a supplied box.');
    }
    const keyFrame = withSam3VideoSourceMetadata(
      {
        ...inputKeyframe,
        hasReferenceVideo: true,
        sam3VideoPrompt: { ...prompt, maxInstances: 1, frameIndex, objectIndex, output, edges },
        steps: 1,
        seed: 0,
        interpolation: 'none',
        generateAudio: false
      },
      params
    );
    if (params.frames !== undefined && frameIndex >= params.frames)
      throw new Error('frameIndex must refer to a source frame.');
    return keyFrame;
  }
  if (params.sam3VideoPrompt !== undefined)
    throw new Error('sam3VideoPrompt requires the SAM 3 video selection model.');
  if (isVideoUpscaleModel(params.modelId)) {
    const relayVsr = isRelayVsrModel(params.modelId);
    const upscalerName = relayVsr ? 'RelayVSR' : 'FlashVSR';
    if (relayVsr) {
      if (params.detailPreference != null) throw new Error('RelayVSR has no detailPreference.');
      if (params.processingSpeed != null) throw new Error('RelayVSR has no processingSpeed.');
      if (params.seed != null) throw new Error('RelayVSR has no seed.');
    } else {
      if (
        params.detailPreference != null &&
        !['stable', 'sharper'].includes(params.detailPreference)
      ) {
        throw new Error('FlashVSR detailPreference must be stable or sharper.');
      }
      if (
        params.processingSpeed != null &&
        !['stable', 'faster'].includes(params.processingSpeed)
      ) {
        throw new Error('FlashVSR processingSpeed must be stable or faster.');
      }
      const seed = params.seed ?? 0;
      if (!Number.isInteger(seed) || seed < -1 || seed > 4294967295) {
        throw new Error(
          'FlashVSR seed must be -1 (random) or an integer from 0 through 4294967295.'
        );
      }
    }
    const resolution =
      params.upscaleResolution ?? Math.min(Number(params.width), Number(params.height));
    if (relayVsr) {
      if (![1080, 1440, 2160].includes(resolution))
        throw new Error('Choose 1080p, 1440p or 2160p for RelayVSR video upscaling.');
      // The source is unknown here, so only a size the caller sends can be checked.
      if (Math.max(Number(params.width) || 0, Number(params.height) || 0) > 3840)
        throw new Error('RelayVSR output can be at most 3840 pixels on its long edge.');
    } else if (![1080, 1440].includes(resolution)) {
      throw new Error('Choose 1080p or 1440p for video upscaling.');
    }
    if (!params.referenceVideo)
      throw new Error(`${upscalerName} requires an uploaded referenceVideo.`);
    validateVideoUpscaleTiming(params);
    if (params.positivePrompt?.trim() || params.negativePrompt?.trim())
      throw new Error(`${upscalerName} is promptless.`);
    if (
      params.teacacheThreshold != null ||
      params.trimEndFrame ||
      params.controlNet ||
      params.videoStart != null ||
      params.referenceVideoUrls?.length ||
      params.referenceImageUrls?.length ||
      params.referenceAudioUrls?.length ||
      params.referenceFileUrl ||
      params.referenceLinkUrl ||
      params.generateAudio === false
    ) {
      throw new Error(
        'Video upscaling preserves the complete source video and its audio; generation controls are unsupported.'
      );
    }
    if (params.numberOfMedia !== 1) throw new Error('Upscale one source video per project.');
  }
  rejectRetiredOutputScale(params);
  validateMinimaxH3Control(params);
  validateMinimaxH3Params(params);
  const keyFrame: Record<string, any> = { ...inputKeyframe };
  const isPrismExtend = isMinimaxH3PrismExtendRequest(params);
  if (params.referenceVideoCompression !== undefined) {
    if (!['none', 'vpack'].includes(params.referenceVideoCompression)) {
      throw new Error('referenceVideoCompression must be none or vpack.');
    }
    if (params.referenceVideoCompression === 'vpack') {
      if (
        !isMinimaxH3ReferenceModel(params.modelId) ||
        params.modelId.endsWith('_2stage') ||
        isPrismExtend ||
        !getMinimaxH3ReferenceVideoSlots(params).length
      ) {
        throw new Error(
          'VPack requires an uploaded reference video on a one-stage MiniMax H3 Reference to Video model.'
        );
      }
      keyFrame.referenceVideoCompression = 'vpack';
    }
  }
  if (params.referenceImage) {
    keyFrame.hasReferenceImage = true;
  }
  // MiniMax H3 r2v reference images 2-9 (or 1-9 without a referenceImage).
  // These are the same numbered upload slots image projects use, and the server
  // turns each flag into a signed download the worker reads back as
  // `contextImage<slot>`.
  for (const { slot } of getVideoContextImageSlots(params)) {
    keyFrame[`hasContextImage${slot}`] = true;
  }
  const referenceImageUrls = asReferenceUrlArray(params.referenceImageUrls);
  if (referenceImageUrls.length) keyFrame.referenceImageURLs = referenceImageUrls;
  if (params.referenceImageEnd) {
    keyFrame.hasReferenceImageEnd = true;
  }
  if (isMinimaxH3ReferenceModel(params.modelId)) {
    for (const { slot } of getMinimaxH3ReferenceAudioSlots(params)) {
      keyFrame[`hasReferenceAudio${slot}`] = true;
    }
  } else if (params.referenceAudio) {
    keyFrame.hasReferenceAudio = true;
  }
  const referenceAudioUrls = asReferenceUrlArray(params.referenceAudioUrls);
  if (referenceAudioUrls.length) {
    keyFrame.referenceAudioURLs = referenceAudioUrls;
  }
  if (isMinimaxH3ReferenceModel(params.modelId) && !isPrismExtend) {
    if (params.alignReferenceVideoAudio === true) {
      keyFrame.alignReferenceVideoAudio = true;
    }
    for (const { slot } of getMinimaxH3ReferenceVideoSlots(params)) {
      keyFrame[`hasReferenceVideo${slot}`] = true;
      const durationSeconds = params.referenceVideoDurations?.[slot - 1];
      if (durationSeconds !== undefined) {
        keyFrame[`referenceVideo${slot}DurationSeconds`] = durationSeconds;
      }
    }
  } else if (params.referenceVideo) {
    keyFrame.hasReferenceVideo = true;
  }
  if (params.referenceMask && usesReferenceMask(params)) {
    keyFrame.hasReferenceMask = true;
  }
  if (isMinimaxH3ControlModel(params.modelId)) {
    if (params.referenceMaskVideo) keyFrame.hasReferenceVideo2 = true;
    if (params.controlVideo) keyFrame.hasReferenceVideo3 = true;
  }
  const referenceVideoUrls = asReferenceUrlArray(params.referenceVideoUrls);
  if (referenceVideoUrls.length) {
    keyFrame.referenceVideoURLs = referenceVideoUrls;
  }
  if (params.referenceAudioIdentity) {
    keyFrame.hasReferenceAudioIdentity = true;
  }
  if (params.generateAudio !== undefined) {
    keyFrame.generateAudio = params.generateAudio;
  }
  if (params.extendOutput !== undefined) {
    validateMinimaxH3ExtendOutput(params);
    keyFrame.extendOutput = params.extendOutput;
  }
  if (params.forecastCache !== undefined) {
    const validatedForecastCache = validateForecastCache(params.forecastCache, params.modelId);
    if (validatedForecastCache !== undefined) {
      keyFrame.forecastCache = validatedForecastCache;
    }
  }
  if (params.referenceFileUrl !== undefined) {
    keyFrame.referenceFileURL = params.referenceFileUrl;
  }
  if (params.referenceLinkUrl !== undefined) {
    keyFrame.referenceLinkURL = params.referenceLinkUrl;
  }
  if (params.referenceFidelity === true && isWan3Model(params.modelId)) {
    keyFrame.referenceFidelity = true;
    if (params.referenceFidelitySource)
      keyFrame.referenceFidelitySource = params.referenceFidelitySource;
    if (
      [params.referenceImageUrls, params.referenceVideoUrls, params.referenceAudioUrls].some(
        (urls) => urls && Array.from(urls).some((url) => !url)
      )
    ) {
      keyFrame.referenceFidelityInputIssue = 'missing';
    }
  }
  if (params.promptExtend !== undefined) {
    keyFrame.promptExtend = params.promptExtend;
  }
  if (params.promptExtendModel !== undefined) {
    keyFrame.promptExtendModel = params.promptExtendModel.trim();
  }
  if (
    params.watermark !== undefined &&
    !isWan3Model(params.modelId) &&
    !isHappywanModel(params.modelId) &&
    !isPixverseModel(params.modelId)
  ) {
    keyFrame.watermark = params.watermark;
  }
  if (params.ratio !== undefined) {
    keyFrame.ratio = params.ratio;
  }
  if (params.returnLastFrame !== undefined) {
    keyFrame.returnLastFrame = params.returnLastFrame;
  }
  if (params.seedanceTaskType !== undefined) {
    keyFrame.seedanceTaskType = params.seedanceTaskType;
  }
  if (params.referenceTaskType !== undefined) {
    keyFrame.referenceTaskType = params.referenceTaskType;
  }
  if (params.seedanceDraft === true) {
    keyFrame.seedanceDraft = true;
  }
  if (params.seedanceDraftJobId !== undefined) {
    keyFrame.seedanceDraftJobId = params.seedanceDraftJobId;
    // The final inherits the draft's prompt. The request still carries a
    // non-empty prompt, which the server ignores for a finalize.
    keyFrame.positivePrompt =
      params.seedanceDraftFinalResolution === '4k'
        ? 'Finalize the Seedance 2.5 draft at 4K.'
        : SEEDANCE_DRAFT_FINALIZE_PROMPT;
    if (params.seedanceDraftFinalResolution !== undefined) {
      keyFrame.seedanceDraftFinalResolution = params.seedanceDraftFinalResolution;
    }
  }
  if (params.audioIdentityStrength !== undefined) {
    keyFrame.identityGuidanceScale = params.audioIdentityStrength;
  }

  // Video generation parameters
  // Note: fps must be processed before duration to correctly calculate frames for LTX 2.x models
  if (params.fps !== undefined) {
    keyFrame.fps = params.fps;
  } else if (isWan3Model(params.modelId)) {
    keyFrame.fps = 30;
  } else if (isExternalApiVideoModel(params.modelId) || isMinimaxH3Model(params.modelId)) {
    keyFrame.fps = 24;
  }
  if (params.frames !== undefined) {
    keyFrame.frames = params.frames;
  }
  // The duration the frame count was resolved from, when it was.
  let framesDuration: number | undefined;
  if (
    params.duration !== undefined &&
    !(isVideoUpscaleModel(params.modelId) && params.frames !== undefined)
  ) {
    // Minimum direct-SDK duration: MiniMax H3 5.167s (124 frames at 24fps,
    // the bottom of its frame grid), HappyHorse 3s, Seedance 4s, others 1s.
    const minDuration = isVideoUpscaleModel(params.modelId)
      ? 1 / (params.fps ?? 24)
      : isMinimaxH3Model(params.modelId)
        ? MINIMAX_H3_MIN_DURATION
        : isWan3Model(params.modelId) || isHappywanModel(params.modelId)
          ? 2
          : isHappyhorseModel(params.modelId) || isPixverseModel(params.modelId)
            ? 3
            : isSeedanceModel(params.modelId)
              ? 4
              : 1;
    // Video upscaling has no client-side maximum: the server's admission check owns
    // the longest source it accepts and refuses a longer one itself.
    const duration = isVideoUpscaleModel(params.modelId)
      ? validateNumber(params.duration, { min: minDuration, propertyName: 'Video duration' })
      : validateVideoDuration(params.duration, minDuration, getMaxVideoDuration(params.modelId));
    // Use fps from params or default based on model type:
    // - WAN 2.2: fps doesn't affect frame count (always generates at 16fps)
    // - LTX 2.x: fps directly affects frame count (default 24fps if not specified)
    // - Seedance / HappyHorse: fixed 24fps external API generation
    const fps = params.fps ?? (isWan3Model(params.modelId) ? 30 : 24);
    keyFrame.frames = calculateVideoFrames(params.modelId, duration, fps);
    framesDuration = duration;
  }
  // MiniMax H3 intermediate keyframes: frame indices are checked against the
  // frame count resolved just above, from `frames` or `duration`.
  applyMinimaxH3Keyframes(keyFrame, params, framesDuration);
  if (params.shift !== undefined) {
    keyFrame.shift = params.shift;
  }
  if (params.teacacheThreshold !== undefined) {
    const validatedThreshold = validateTeacacheThreshold(params.teacacheThreshold);
    if (validatedThreshold !== undefined) {
      keyFrame.teacacheThreshold = validatedThreshold;
    }
  }

  // S2V audio parameters
  if (params.audioStart !== undefined) {
    keyFrame.audioStart = params.audioStart;
  }
  if (params.audioDuration !== undefined) {
    keyFrame.audioDuration = params.audioDuration;
  }

  // Animate video parameters (for animate-move, animate-replace)
  if (params.videoStart !== undefined) {
    keyFrame.videoStart = params.videoStart;
  }

  // SAM2 subject detection coordinates for animate-replace workflows
  if (params.sam2Coordinates !== undefined) {
    keyFrame.sam2Coordinates = JSON.stringify(params.sam2Coordinates);
  }

  // Frame trimming for seamless stitching of transition videos
  if (params.trimEndFrame) {
    keyFrame.trimEndFrame = true;
  }

  // First/last frame strengths for LTX-2.3 keyframe interpolation (when referenceImageEnd is provided)
  if (params.firstFrameStrength !== undefined) {
    keyFrame.firstFrameStrength = params.firstFrameStrength;
  }
  if (params.lastFrameStrength !== undefined) {
    keyFrame.lastFrameStrength = params.lastFrameStrength;
  }

  // Control parameters for LTX 2.5/2.3 v2v and MiniMax H3 Control. Without a
  // controlNet, the server runs MiniMax H3 Control with depth.
  if (params.controlNet && !isHappywanModel(params.modelId) && !isPixverseModel(params.modelId)) {
    keyFrame.currentControlNetsJob = getVideoControlNet(
      params.controlNet,
      isMinimaxH3ControlModel(params.modelId)
    );
  }

  // Detailer LoRA strength for LTX 2.5/2.3 v2v IC-Control workflows
  if (
    params.detailerStrength !== undefined &&
    !isHappywanModel(params.modelId) &&
    !isPixverseModel(params.modelId)
  ) {
    keyFrame.detailerStrength = params.detailerStrength;
  }

  // Validate and set video dimensions (minimum 480px for Wan 2.2 models).
  // Seedance, HappyWan, and PixVerse are exempt: the server reads a ratio and a
  // resolution band (including 480p ultrawide and 2K/4K canvases) from width/height.
  if (params.width && params.height) {
    if (
      isMinimaxH3Model(params.modelId) ||
      isSeedanceModel(params.modelId) ||
      isHappywanModel(params.modelId) ||
      isPixverseModel(params.modelId)
    ) {
      keyFrame.width = Number(params.width);
      keyFrame.height = Number(params.height);
    } else {
      keyFrame.width = validateVideoSize(params.width, 'width');
      keyFrame.height = validateVideoSize(params.height, 'height');
    }
  }

  if (isHappywanModel(params.modelId) || isPixverseModel(params.modelId)) {
    delete keyFrame.steps;
    delete keyFrame.guidanceScale;
    if (isHappywanUncensoredModel(params.modelId)) {
      delete keyFrame.seed;
    }
  }

  // Outpaint canvas anchor for distilled LTX 2.5 or LTX 2.3 v2v workflows
  if (params.outpaintPosition !== undefined) {
    keyFrame.outpaintPosition = params.outpaintPosition;
  }
  applySeamlessTilingParam(keyFrame, params.modelId, params.seamlessTiling);

  keyFrame.comfySampler = validateSampler(params.sampler, options);
  keyFrame.comfyScheduler = validateScheduler(params.scheduler, options);

  if (isVideoUpscaleModel(params.modelId)) {
    keyFrame.upscaleResolution =
      params.upscaleResolution ?? Math.min(Number(params.width), Number(params.height));
    keyFrame.steps = 1;
    keyFrame.seed = params.seed ?? 0;
    if (!isRelayVsrModel(params.modelId)) {
      keyFrame.detailPreference = params.detailPreference ?? 'stable';
      keyFrame.processingSpeed = params.processingSpeed ?? 'stable';
    }
    keyFrame.generateAudio = true;
    keyFrame.interpolation = 'none';
  }

  return keyFrame;
}

function applyAudioParams(
  inputKeyframe: Record<string, any>,
  params: AudioProjectParams,
  options: AudioModelOptions
) {
  const keyFrame: Record<string, any> = { ...inputKeyframe };

  if (isSeedAudioModel(params.modelId)) {
    for (const field of [
      'seedAudioOperation',
      'seedAudioDubbing',
      'seedAudioInclude',
      'seedAudioQuoteId',
      'seedAudioSampleRate',
      'seedAudioSpeechRate',
      'seedAudioPitchRate',
      'seedAudioLoudnessRate'
    ] as const) {
      if (params[field] !== undefined) keyFrame[field] = params[field];
    }
    for (const field of [
      'referenceAudioUrls',
      'referenceVideoUrls',
      'referenceImageUrls'
    ] as const) {
      validateReferenceUrlArray(params[field], field);
      if (params[field]?.length) keyFrame[field] = params[field];
    }
  }

  if (params.duration !== undefined) {
    keyFrame.duration = params.duration;
  }
  if (params.bpm !== undefined) {
    keyFrame.bpm = params.bpm;
  }
  if (params.timesignature !== undefined) {
    keyFrame.timesignature = params.timesignature;
  }
  if (params.language !== undefined) {
    keyFrame.language = params.language;
  }
  if (params.lyrics !== undefined) {
    keyFrame.lyrics = params.lyrics;
  }
  if (params.keyscale !== undefined) {
    keyFrame.keyscale = params.keyscale;
  }
  if (params.composerMode !== undefined) {
    keyFrame.composerMode = params.composerMode;
  }
  if (params.promptStrength !== undefined) {
    keyFrame.promptStrength = params.promptStrength;
  }
  if (params.creativity !== undefined) {
    keyFrame.creativity = params.creativity;
  }
  if (params.shift !== undefined) {
    keyFrame.shift = params.shift;
  }
  // Speech controls. sogni-socket rejects each of these for the audio models
  // that have no node for it, so they are passed through rather than filtered
  // by model id here - one less place for a new speech model to be forgotten.
  if (params.speechDelivery !== undefined) {
    keyFrame.speechDelivery = { ...params.speechDelivery };
  }
  if (params.speechCaptions !== undefined) {
    keyFrame.speechCaptions = params.speechCaptions;
  }
  if (params.speechOptions !== undefined) {
    keyFrame.speechOptions = { ...params.speechOptions };
  }
  if (params.speaker !== undefined) {
    keyFrame.speaker = params.speaker;
  }
  if (params.instruct !== undefined) {
    keyFrame.instruct = params.instruct;
  }
  if (params.referenceText !== undefined) {
    keyFrame.referenceText = params.referenceText;
  }
  if (params.fullText !== undefined) {
    keyFrame.fullText = params.fullText;
  }
  if (params.referenceAudio) {
    keyFrame.hasReferenceAudio = true;
  }

  keyFrame.comfySampler = validateSampler(params.sampler, options);
  keyFrame.comfyScheduler = validateScheduler(params.scheduler, options);

  return keyFrame;
}

function createJobRequestMessage(id: string, params: ProjectParams, options: ModelOptions) {
  if (
    (params as VideoProjectParams).sam3VideoPrompt !== undefined &&
    !isVideoSegmentationModel(params.modelId)
  ) {
    throw new Error('sam3VideoPrompt requires the SAM 3 video selection model.');
  }
  const mingLayers =
    params.modelId === MING_LAYER_MODEL_ID ? (params as ImageProjectParams).mingLayers : undefined;
  validateMingLayerOptions(
    params.modelId,
    mingLayers,
    options.type === 'image' ? options.mingLayerCounts : undefined
  );
  const template = getTemplate();
  const worldGenerationReceipt = normalizeWorldGenerationReceipt(params.worldGenerationReceipt);
  const negativePrompt =
    isImageParams(params) ||
    (isVideoParams(params) &&
      !isExternalApiVideoModel(params.modelId) &&
      !isMinimaxH3Model(params.modelId))
      ? params.negativePrompt
      : undefined;
  // Base keyFrame with common params
  let keyFrame: Record<string, any> = {
    ...template.keyFrames[0],
    steps: params.steps,
    guidanceScale: params.guidance,
    modelID: params.modelId,
    seed: params.modelId === 'pixverse-v7' && Number(params.seed) === -1 ? undefined : params.seed,
    positivePrompt: params.positivePrompt,
    // Only include optional prompts if they have actual non-empty values
    // This allows the server to use its defaults when not specified
    ...(negativePrompt && { negativePrompt }),
    ...(params.stylePrompt && { stylePrompt: params.stylePrompt }),
    // LoRA IDs for LoRA loading (resolved to filenames by worker via config API)
    ...(params.loras && params.loras.length > 0 && { loras: params.loras }),
    ...(params.loraStrengths &&
      params.loraStrengths.length > 0 && { loraStrengths: params.loraStrengths }),
    ...(worldGenerationReceipt && {
      worldGenerationReceipt
    })
  };
  if (
    isAudioParams(params) ||
    (isImageParams(params) && isSeedreamModel(params.modelId)) ||
    (isVideoParams(params) &&
      (isExternalApiVideoModel(params.modelId) || isMinimaxH3Model(params.modelId)))
  ) {
    delete keyFrame.negativePrompt;
  }

  switch (params.type) {
    case 'image':
      if (options.type !== 'image') {
        throw new ApiError(400, {
          status: 'error',
          errorCode: 0,
          message:
            'Invalid model type. Model does not support image generation. Please use a different model.'
        });
      }
      keyFrame = applyImageParams(keyFrame, params, options);
      break;
    case 'video':
      if (options.type !== 'video') {
        throw new ApiError(400, {
          status: 'error',
          errorCode: 0,
          message:
            'Invalid model type. Model does not support video generation. Please use a different model.'
        });
      }
      keyFrame = applyVideoParams(keyFrame, params, options);
      break;
    case 'audio':
      if (options.type !== 'audio') {
        throw new ApiError(400, {
          status: 'error',
          errorCode: 0,
          message:
            'Invalid model type. Model does not support audio generation. Please use a different model.'
        });
      }
      keyFrame = applyAudioParams(keyFrame, params, options);
      break;
    default:
      throw new ApiError(400, {
        status: 'error',
        errorCode: 0,
        message: 'Invalid project type. Must be "image", "video", or "audio".'
      });
  }

  const jobRequest: Record<string, any> = {
    ...template,
    keyFrames: [keyFrame],
    // No utility workflow has intermediate images to preview: segmentation
    // returns one mask and Pixal3D a 3D reconstruction.
    previews:
      isSegmentationModel(params.modelId) ||
      isPixal3dModel(params.modelId) ||
      params.modelId === MING_LAYER_MODEL_ID
        ? 0
        : isImageParams(params)
          ? params.numberOfPreviews || 0
          : 0,
    // Segmentation is deterministic: it takes no seed, so N copies of one
    // source are N identical masks at N times the price.
    numberOfImages: isSegmentationModel(params.modelId) ? 1 : params.numberOfMedia || 1,
    jobID: id,
    disableSafety: !!params.disableNSFWFilter,
    tokenType: params.tokenType,
    billingMode: params.billingMode,
    outputFormat: isPixal3dModel(params.modelId)
      ? 'glb'
      : isSegmentationModel(params.modelId)
        ? 'png'
        : params.outputFormat ||
          (isAudioParams(params) ? 'mp3' : isVideoParams(params) ? 'mp4' : 'png'),
    ...workloadAttributionToWireFields(params.attribution)
  };

  if (mingLayers !== undefined) jobRequest.mingLayers = mingLayers;
  if (params.network) {
    jobRequest.network = params.network;
  }
  if (isVideoParams(params) && isSeedanceModel(params.modelId))
    jobRequest.supportsSeedanceImageConsent = true;
  if (params.retainFailureMessage === true) jobRequest.retainFailureMessage = true;
  if (isImageParams(params) && params.transparentBackground === true) {
    jobRequest.transparentBackground = true;
  }
  if (params.priorityMode !== undefined) {
    if (typeof params.priorityMode !== 'boolean')
      throw new Error('Priority mode must be true or false.');
    jobRequest.priorityMode = params.priorityMode;
  }
  if (isImageParams(params) && params.embedPromptMetadata !== undefined) {
    if (typeof params.embedPromptMetadata !== 'boolean') {
      throw new Error('embedPromptMetadata must be a boolean');
    }
    jobRequest.embedPromptMetadata = params.embedPromptMetadata;
  }
  if (params.appSource) {
    jobRequest.appSource = params.appSource;
  }
  if (params.promptExpanded !== undefined) jobRequest.promptExpanded = params.promptExpanded;

  return jobRequest;
}

export type JobRequestRaw = ReturnType<typeof createJobRequestMessage>;

export default createJobRequestMessage;
