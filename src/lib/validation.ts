import { resolveGptImageGifSize } from './gptImageGif.js';
export { resolveGptImageGifSize } from './gptImageGif.js';
import { ApiError } from '../ApiClient/index.js';
import { ModelOptions } from '../Projects/types/ModelOptions.js';
import { MING_LAYER_MODEL_ID } from '../Projects/utils/mingLayers.js';
import { isMinimaxH3ForecastCacheModel } from '../Projects/utils/index.js';
import type { ForecastCacheMode, ImageProjectParams } from '../Projects/types/index.js';

const GPT_IMAGE_MODEL_IDS = new Set([
  'gpt-image-2',
  'gpt-image-2.5-sunburst',
  'gpt-image-2.5-flare',
  'gpt-image-2.6-sunburst',
  'gpt-image-2.6-flare'
]);

export function isGptImageModel(modelId?: string): boolean {
  return modelId !== undefined && GPT_IMAGE_MODEL_IDS.has(modelId);
}

export function validateGptImageOptions(params: ImageProjectParams): void {
  const is26 =
    params.modelId === 'gpt-image-2.6-sunburst' || params.modelId === 'gpt-image-2.6-flare';
  const advancedFormat = params.outputFormat === 'gif';
  if (
    !is26 &&
    (advancedFormat ||
      params.gptImageComplexity !== undefined ||
      params.gptImageFrameCount !== undefined ||
      params.gptImageFrameDurationMs !== undefined ||
      params.gptImageMarkupUrl !== undefined)
  ) {
    throw new Error('GIF, complexity and markup options require GPT Image 2.6');
  }
  if (is26) {
    if (
      params.outputFormat === 'gif' &&
      (!params.sizePreset || params.sizePreset === 'custom' || params.width || params.height)
    )
      resolveGptImageGifSize(params.width, params.height, params.gptImageFrameCount);
    if (
      params.gptImageComplexity !== undefined &&
      !['low', 'medium', 'high'].includes(params.gptImageComplexity)
    )
      throw new Error('Unsupported GPT Image complexity');
    if (
      advancedFormat &&
      (params.gptImageMask || params.gptImageMaskUrl || params.gptImageMarkupUrl)
    )
      throw new Error('GIF output cannot combine with masks or markup');
    if (
      params.outputFormat !== 'gif' &&
      (params.gptImageFrameCount !== undefined || params.gptImageFrameDurationMs !== undefined)
    )
      throw new Error('Frame options require GIF output');
    if (
      params.gptImageFrameCount !== undefined &&
      (!Number.isInteger(params.gptImageFrameCount) ||
        params.gptImageFrameCount < 2 ||
        params.gptImageFrameCount > 16)
    )
      throw new Error('GIF frame count must be an integer from 2 to 16');
    if (
      params.gptImageFrameDurationMs !== undefined &&
      (!Number.isInteger(params.gptImageFrameDurationMs) ||
        params.gptImageFrameDurationMs < 20 ||
        params.gptImageFrameDurationMs > 2000)
    )
      throw new Error('GIF frame duration must be an integer from 20 to 2000 ms');
    if (
      params.gptImageMarkupUrl !== undefined &&
      (!params.gptImageMarkupUrl.trim() ||
        !params.contextImages?.length ||
        params.gptImageMask ||
        params.gptImageMaskUrl)
    )
      throw new Error('Markup requires a first edit reference and cannot combine with a mask');
    if (params.gptImageBackground === 'transparent' && advancedFormat)
      throw new Error('Transparent output requires PNG or WebP');
  }
  if (!isGptImageModel(params.modelId)) {
    if (params.gptImageMask || params.gptImageMaskUrl)
      throw new Error('GPT Image masks require a GPT Image model');
    return;
  }
  if (params.gptImageMask && params.gptImageMaskUrl) throw new Error('Provide one GPT Image mask');
  if (params.gptImageMask && !params.contextImages?.length)
    throw new Error('GPT Image mask requires a first reference image');
  if (
    params.contextImages !== undefined &&
    (!Array.isArray(params.contextImages) ||
      params.contextImages.length > 16 ||
      params.contextImages.some((image) => !image))
  ) {
    throw new Error('GPT Image accepts up to 16 non-empty references in source order');
  }
  if (
    params.gptImageMaskUrl !== undefined &&
    (typeof params.gptImageMaskUrl !== 'string' ||
      !params.gptImageMaskUrl.trim() ||
      !params.contextImages?.length)
  ) {
    throw new Error('GPT Image mask requires a mask URL and a first reference image');
  }
  const is25 = params.modelId !== 'gpt-image-2';
  const quality = params.gptImageQuality;
  if (quality === 'auto') {
    throw new Error(
      `Unsupported quality for ${params.modelId}: auto. Choose low, medium or high${is25 ? ', xhigh or max' : ''}.`
    );
  }
  if (quality !== undefined) {
    const allowed = ['low', 'medium', 'high', 'standard', 'hd', ...(is25 ? ['xhigh', 'max'] : [])];
    if (!allowed.includes(quality))
      throw new Error(`Unsupported quality for ${params.modelId}: ${quality}`);
  }
  const background = params.gptImageBackground;
  if (
    background !== undefined &&
    !['opaque', 'auto', ...(is25 ? ['transparent'] : [])].includes(background)
  ) {
    throw new Error(`Unsupported background for ${params.modelId}: ${background}`);
  }
  if (background === 'transparent' && params.outputFormat === 'jpg') {
    throw new Error('Transparent GPT Image output requires PNG or WebP');
  }
  const compression = params.gptImageOutputCompression;
  if (compression !== undefined) {
    if (!Number.isInteger(compression) || compression < 0 || compression > 100) {
      throw new Error('GPT Image output compression must be an integer from 0 to 100');
    }
    if (params.outputFormat !== 'jpg' && params.outputFormat !== 'webp') {
      throw new Error('GPT Image output compression requires JPEG or WebP');
    }
  }
}

/**
 * Seedream 5.0 Pro Uncensored: ByteDance's Seedream 5.0 Pro, an external
 * API-backed image model for text-to-image and for edits from 1-10 reference
 * images (`contextImages`). Spark-only, with no negative prompt, seed or steps.
 * Each account must accept the one-time likeness and consent agreement that
 * Seedance 2.5 Uncensored uses (key `seedance-2-5-uncensored`) in a Sogni app
 * first; until then its jobs fail with error code 4103
 * (`MODEL_CONSENT_REQUIRED_ERROR_CODE`).
 */
export const SEEDREAM_5_PRO_UNCENSORED_MODEL_ID = 'seedream-5-0-pro-uncensored';

/**
 * Seedream 5.5 Uncensored: ByteDance's Seedream 5.5 with the contract of
 * Seedream 5.0 Pro Uncensored (text-to-image, 1-10 reference edits and the
 * same one-time agreement), plus sizes up to 8,294,400 pixels, transparent
 * backgrounds (`seedreamBackground`) and up to 99 decomposition layers with
 * optional text recognition. Chosen only by name.
 */
export const SEEDREAM_5_5_UNCENSORED_MODEL_ID = 'seedream-5-5-uncensored';

export const SEEDREAM_5_PRO_MODEL_ID = 'seedream-5-0-pro';
export const SEEDREAM_5_5_MODEL_ID = 'seedream-5-5';

const SEEDREAM_MODEL_IDS = new Set([
  SEEDREAM_5_PRO_MODEL_ID,
  SEEDREAM_5_5_MODEL_ID,
  SEEDREAM_5_PRO_UNCENSORED_MODEL_ID,
  SEEDREAM_5_5_UNCENSORED_MODEL_ID
]);
const SEEDREAM_MAX_CONTEXT_IMAGES = 10;
// Both 5.5 models can reach 11520x720 at the 16:1 aspect limit.
const SEEDREAM_MIN_PIXELS = 921_600;
const SEEDREAM_MAX_PIXELS = 4_194_304;
const SEEDREAM_5_5_MAX_PIXELS = 8_294_400;
const SEEDREAM_5_5_MAX_EDGE = 11520;
const SEEDREAM_MAX_ASPECT_RATIO = 16;
const SEEDREAM_LAYER_SIZES = ['1K', '1.5K', '2K'];
const SEEDREAM_BACKGROUNDS = ['opaque', 'transparent', 'auto'];
const SEEDREAM_LAYER_MAX_IMAGES_MIN = 2;
const SEEDREAM_LAYER_MAX_IMAGES_MAX = 100;
const SEEDREAM_5_5_ONLY_OPTIONS = [
  'seedreamBackground',
  'seedreamLayerMaxImages',
  'seedreamLayerTextRecognition'
] as const;

function isSeedream55Model(modelId?: string): boolean {
  return modelId === SEEDREAM_5_5_MODEL_ID || modelId === SEEDREAM_5_5_UNCENSORED_MODEL_ID;
}

/** Whether `modelId` is a Standard or Uncensored Seedream image model. */
export function isSeedreamModel(modelId?: string): boolean {
  return modelId !== undefined && SEEDREAM_MODEL_IDS.has(modelId);
}

/**
 * Check a Seedream request before anything is uploaded: at most 10 non-empty
 * reference images, a custom size inside the model's pixel and aspect-ratio
 * limits, the one-reference rule of layer decomposition, and the Seedream 5.5
 * background and layer options.
 */
export function validateSeedreamOptions(params: ImageProjectParams): void {
  if (!isSeedreamModel(params.modelId)) {
    if (
      params.seedreamLayerDecomposition !== undefined ||
      params.seedreamLayerSize !== undefined ||
      params.seedreamLayerMaxImages !== undefined ||
      params.seedreamLayerTextRecognition !== undefined
    )
      throw new Error('Seedream layer options require a Seedream model');
    if (params.seedreamBackground !== undefined)
      throw new Error(`seedreamBackground requires ${SEEDREAM_5_5_UNCENSORED_MODEL_ID}`);
    return;
  }
  const isSeedream55 = isSeedream55Model(params.modelId);
  if (!isSeedream55) {
    const requiredModel =
      params.modelId === SEEDREAM_5_PRO_MODEL_ID
        ? SEEDREAM_5_5_MODEL_ID
        : SEEDREAM_5_5_UNCENSORED_MODEL_ID;
    for (const option of SEEDREAM_5_5_ONLY_OPTIONS) {
      if (params[option] !== undefined) throw new Error(`${option} requires ${requiredModel}`);
    }
  }
  if (
    params.contextImages !== undefined &&
    (!Array.isArray(params.contextImages) ||
      params.contextImages.length > SEEDREAM_MAX_CONTEXT_IMAGES ||
      params.contextImages.some((image) => !image))
  ) {
    throw new Error(
      `${params.modelId} accepts up to ${SEEDREAM_MAX_CONTEXT_IMAGES} non-empty reference images in source order`
    );
  }
  const contextImageCount = params.contextImages?.length ?? 0;
  const layerDecomposition = params.seedreamLayerDecomposition;
  if (layerDecomposition !== undefined && typeof layerDecomposition !== 'boolean') {
    throw new Error('seedreamLayerDecomposition must be a boolean');
  }
  if (
    params.seedreamLayerSize !== undefined &&
    !SEEDREAM_LAYER_SIZES.includes(params.seedreamLayerSize)
  ) {
    throw new Error('seedreamLayerSize must be 1K, 1.5K or 2K');
  }
  if (params.seedreamLayerSize !== undefined && !layerDecomposition)
    throw new Error('seedreamLayerSize requires seedreamLayerDecomposition');
  const layerMaxImages = params.seedreamLayerMaxImages;
  if (layerMaxImages !== undefined) {
    if (
      !Number.isInteger(layerMaxImages) ||
      layerMaxImages < SEEDREAM_LAYER_MAX_IMAGES_MIN ||
      layerMaxImages > SEEDREAM_LAYER_MAX_IMAGES_MAX
    )
      throw new Error('seedreamLayerMaxImages must be an integer from 2 to 100');
    if (!layerDecomposition)
      throw new Error('seedreamLayerMaxImages requires seedreamLayerDecomposition');
  }
  const textRecognition = params.seedreamLayerTextRecognition;
  if (textRecognition !== undefined) {
    if (typeof textRecognition !== 'boolean')
      throw new Error('seedreamLayerTextRecognition must be a boolean');
    if (!layerDecomposition)
      throw new Error('seedreamLayerTextRecognition requires seedreamLayerDecomposition');
  }
  if (layerDecomposition === true) {
    if (contextImageCount !== 1) {
      throw new Error('Seedream layer decomposition splits exactly one reference image');
    }
    if ((params.numberOfMedia ?? 1) !== 1) {
      throw new Error('Seedream layer decomposition renders one result: set numberOfMedia to 1');
    }
  }
  const background = params.seedreamBackground;
  if (background !== undefined) {
    if (!SEEDREAM_BACKGROUNDS.includes(background))
      throw new Error('seedreamBackground must be opaque, transparent or auto');
    if (layerDecomposition)
      throw new Error('seedreamBackground cannot combine with seedreamLayerDecomposition');
    if (background !== 'opaque' && params.outputFormat === 'jpg')
      throw new Error('Transparent or auto Seedream background requires PNG or WebP output');
  }
  const isCustomSize =
    (params.sizePreset === undefined || params.sizePreset === 'custom') &&
    !!params.width &&
    !!params.height;
  if (!isCustomSize) return;
  const width = Number(params.width);
  const height = Number(params.height);
  const pixels = width * height;
  const aspectRatio = Math.max(width, height) / Math.min(width, height);
  const maxPixels = isSeedream55 ? SEEDREAM_5_5_MAX_PIXELS : SEEDREAM_MAX_PIXELS;
  const maxPixelsLabel = isSeedream55 ? '8,294,400' : '4,194,304';
  if (
    pixels < SEEDREAM_MIN_PIXELS ||
    pixels > maxPixels ||
    aspectRatio > SEEDREAM_MAX_ASPECT_RATIO
  ) {
    throw new Error(
      `${params.modelId} renders 921,600 to ${maxPixelsLabel} pixels at an aspect ratio from 1:16 to 16:1; got ${width}x${height}`
    );
  }
}

export const MING_IMAGE_DESIGN_MODEL_ID = 'ming_image_02_design_int8_convrot';
export const MING_IMAGE_DESIGN_RECIPE = {
  steps: 12,
  guidance: 1,
  sampler: 'euler',
  scheduler: 'simple'
} as const;

export function validateMingImageOptions(params: ImageProjectParams): void {
  if (params.startingImage || params.controlNet) {
    throw new Error(
      'Ming Image 0.2 Design does not support startingImage or controlNet; pass up to 1 contextImage to edit.'
    );
  }
  if (
    params.contextImages !== undefined &&
    (!Array.isArray(params.contextImages) ||
      params.contextImages.length > 1 ||
      params.contextImages.some((image) => !image))
  ) {
    throw new Error('Ming Image 0.2 Design accepts at most 1 non-empty context image.');
  }
  if (params.transparentBackground === true && (params.contextImages?.length ?? 0) > 0) {
    throw new Error(
      'Ming Image 0.2 Design edits are opaque; transparent background is text to image only'
    );
  }
  if (params.negativePrompt || params.loras?.length || params.loraStrengths?.length) {
    throw new Error('Ming Image 0.2 Design does not support negative prompts or LoRAs.');
  }
  if (params.steps !== undefined && params.steps !== MING_IMAGE_DESIGN_RECIPE.steps) {
    throw new Error('Ming Image 0.2 Design uses exactly 12 steps.');
  }
  if (params.guidance !== undefined && params.guidance !== MING_IMAGE_DESIGN_RECIPE.guidance) {
    throw new Error('Ming Image 0.2 Design uses fixed guidance of 1.');
  }
  if (params.sampler !== undefined && params.sampler !== MING_IMAGE_DESIGN_RECIPE.sampler) {
    throw new Error('Ming Image 0.2 Design requires the euler sampler.');
  }
  if (params.scheduler !== undefined && params.scheduler !== MING_IMAGE_DESIGN_RECIPE.scheduler) {
    throw new Error('Ming Image 0.2 Design requires the simple scheduler.');
  }

  validateMingImageSize(params);
}

export function validateMingImageSize({
  width,
  height,
  sizePreset
}: Pick<ImageProjectParams, 'width' | 'height' | 'sizePreset'>): void {
  // Named presets come from getSizePresets(). Keep custom 2K sizes disabled
  // until the Ming launch contract's worker 1.0.297 2K gate passes.
  if (sizePreset && sizePreset !== 'custom') return;
  if (width === undefined && height === undefined && sizePreset !== 'custom') return;
  if (
    !width ||
    !height ||
    width % 16 !== 0 ||
    height % 16 !== 0 ||
    width < 512 ||
    height < 512 ||
    width > 1536 ||
    height > 1536 ||
    width * height > 1024 * 1024
  ) {
    throw new Error(
      'Ming Image 0.2 Design needs both sides aligned to 16, 512 to 1536 pixels each and at most 1,048,576 pixels.'
    );
  }
}

const EXTENDED_IMAGE_SIZE_MODEL_IDS = new Set([
  'z_image_bf16',
  'z_image_turbo_bf16',
  'krea2_turbo_fp8_scaled',
  'qwen_image_edit_2511_fp8',
  'qwen_image_edit_2511_fp8_lightning',
  'qwen_image_2512_fp8',
  'qwen_image_2512_fp8_lightning'
]);

const KREA_IDENTITY_EDIT_MODEL_IDS = new Set([
  'krea2_identity_edit_v1_2',
  'dark_beast_krea2_identity_edit_v1_2',
  'krea2_identity_edit_v2',
  'dark_beast_krea2_identity_edit_v2'
]);

const KREA_GENERAL_EDIT_MODEL_IDS = new Set([
  'krea2_general_edit_v2',
  'dark_beast_krea2_general_edit_v2'
]);

const QWEN_IMAGE_MODEL_IDS = new Set([
  'qwen_image_2512_fp8',
  'qwen_image_2512_fp8_lightning',
  'qwen_image_edit_2511_fp8',
  'qwen_image_edit_2511_fp8_lightning'
]);

const QWEN_IMAGE_EDIT_MODEL_IDS = new Set([
  'qwen_image_edit_2511_fp8',
  'qwen_image_edit_2511_fp8_lightning'
]);

export function isQwenImageEditModel(modelId: string): boolean {
  return QWEN_IMAGE_EDIT_MODEL_IDS.has(modelId);
}

export function isKreaIdentityEditModel(modelId: string): boolean {
  return KREA_IDENTITY_EDIT_MODEL_IDS.has(modelId);
}

export function isKreaGeneralEditModel(modelId: string): boolean {
  return KREA_GENERAL_EDIT_MODEL_IDS.has(modelId);
}

export function isKrea2EditModel(modelId: string): boolean {
  return isKreaIdentityEditModel(modelId) || isKreaGeneralEditModel(modelId);
}

/** FLUX 3 Image Klein renders text-to-image, start-image and edits from 1-10 references. */
const FLUX3_IMAGE_KLEIN_MODEL_ID = 'flux3_image_klein_sd_int8_convrot';

export function isFlux3ImageKleinModel(modelId: string): boolean {
  return modelId === FLUX3_IMAGE_KLEIN_MODEL_ID;
}

const RTX_VSR_MAX_EDGE = 15360;

interface ImageSizeValidationOptions {
  modelId?: string;
  propertyName?: string;
}

/**
 * MOSS-Image SFT with a Steppe 2x latent upscale. A separate, opt-in model id:
 * width and height are the DELIVERED size (the base canvas is half of it), and
 * only the two measured square sizes are offered. Existing MOSS ids are unchanged.
 */
export const MOSS_IMAGE_STEPPE_2X_MODEL_ID = 'moss_image_sft_int8_convrot_steppe_2x';
export const MOSS_IMAGE_STEPPE_2X_SIZES: readonly number[] = [1024, 2048];

export function isMossImageModel(modelId?: string): boolean {
  return (
    modelId === 'moss_image_sft_int8_convrot' ||
    modelId === 'moss_image_sft_dmd8_int8_convrot' ||
    modelId === MOSS_IMAGE_STEPPE_2X_MODEL_ID
  );
}

/** Refuse any delivered size other than 1024x1024 or 2048x2048 for the Steppe 2x id. */
export function validateMossImageSteppe2xSize(width: any, height: any): void {
  const w = Number(width);
  const h = Number(height);
  if (w !== h || !MOSS_IMAGE_STEPPE_2X_SIZES.includes(w)) {
    throw new Error(
      `${MOSS_IMAGE_STEPPE_2X_MODEL_ID} delivers 1024x1024 or 2048x2048 (got ${width}x${height})`
    );
  }
}

/**
 * Kandinsky ImageSR 2.0, an opt-in 1x / 2x / 4x tiled image upscaler (x1 enhances at the original size). A separate
 * model id: `startingImage` is required, `width` and `height` are the SOURCE
 * image's pixels (not the output), and `templateVariant` picks the scale (x2
 * when omitted, for this id only). The server refuses a source past 9 tiles
 * at x1, 25 at x2 or 121 at x4 and never clamps; this mirrors that rule locally.
 */
export const KANDINSKY_IMAGESR2_MODEL_ID = 'kandinsky_imagesr2_int8_convrot';
export const KANDINSKY_IMAGESR2_VARIANTS = { x1: 1, x2: 2, x4: 4 } as const;
export type KandinskyImageSr2Variant = keyof typeof KANDINSKY_IMAGESR2_VARIANTS;
export const KANDINSKY_IMAGESR2_DEFAULT_VARIANT: KandinskyImageSr2Variant = 'x2';
export const KANDINSKY_IMAGESR2_MAX_TILES: Record<KandinskyImageSr2Variant, number> = {
  x1: 9,
  x2: 25,
  x4: 121
};
export const KANDINSKY_IMAGESR2_MIN_SOURCE_EDGE = 64;

/** Tiles along one source axis: 1 + max(0, ceil((L - 1024/f) / (768/f))) with f the scale. */
export function kandinskyTilesAlongAxis(length: number, scale: number): number {
  return 1 + Math.max(0, Math.ceil((length - 1024 / scale) / (768 / scale)));
}

export function kandinskyTileCount(
  variant: KandinskyImageSr2Variant,
  width: number,
  height: number
): number {
  const scale = KANDINSKY_IMAGESR2_VARIANTS[variant];
  return kandinskyTilesAlongAxis(width, scale) * kandinskyTilesAlongAxis(height, scale);
}

/** Refuse (never clamp) a source this scale will not render. */
export function validateKandinskyImageSr2Source(
  variant: KandinskyImageSr2Variant,
  width: any,
  height: any
): void {
  const w = Number(width);
  const h = Number(height);
  if (
    !Number.isInteger(w) ||
    !Number.isInteger(h) ||
    w < KANDINSKY_IMAGESR2_MIN_SOURCE_EDGE ||
    h < KANDINSKY_IMAGESR2_MIN_SOURCE_EDGE
  ) {
    throw new Error(
      `${KANDINSKY_IMAGESR2_MODEL_ID} needs the source image's width and height in whole pixels, each at least ${KANDINSKY_IMAGESR2_MIN_SOURCE_EDGE} (got ${width}x${height})`
    );
  }
  const tiles = kandinskyTileCount(variant, w, h);
  const maxTiles = KANDINSKY_IMAGESR2_MAX_TILES[variant];
  if (tiles > maxTiles) {
    throw new Error(
      `${KANDINSKY_IMAGESR2_MODEL_ID} ${variant} accepts sources up to ${maxTiles} tiles (timed up to 2048x2048 at x1, x2 and x4); a ${w}x${h} source is ${tiles} tiles. Resize the source and try again`
    );
  }
}

function getCustomImageSizeBounds(modelId?: string): { min: number; max: number } {
  if (modelId === KANDINSKY_IMAGESR2_MODEL_ID) {
    return { min: KANDINSKY_IMAGESR2_MIN_SOURCE_EDGE, max: Number.MAX_SAFE_INTEGER };
  }
  if (isMossImageModel(modelId)) {
    return { min: 512, max: 2048 };
  }
  if (modelId === 'rtx_vsr_pro') {
    return { min: 512, max: RTX_VSR_MAX_EDGE };
  }
  if (modelId && isKrea2EditModel(modelId)) {
    return { min: 512, max: 2048 };
  }
  if (isGptImageModel(modelId)) {
    return { min: 256, max: 3840 };
  }
  if (isSeedream55Model(modelId)) {
    return { min: 240, max: SEEDREAM_5_5_MAX_EDGE };
  }
  if (isSeedreamModel(modelId)) {
    return { min: 240, max: 8192 };
  }
  if (modelId && isFlux3ImageKleinModel(modelId)) {
    return { min: 256, max: 4096 };
  }
  if (modelId && EXTENDED_IMAGE_SIZE_MODEL_IDS.has(modelId)) {
    return { min: 256, max: 2560 };
  }
  return { min: 256, max: 2048 };
}

export function validateCustomImageSize(
  value: any,
  { modelId, propertyName = 'Width and height' }: ImageSizeValidationOptions = {}
): number {
  const bounds = getCustomImageSizeBounds(modelId);
  return validateNumber(value, {
    min: bounds.min,
    max: bounds.max,
    propertyName
  });
}

/**
 * Validate video dimensions for Wan 2.2 models.
 * Minimum dimension is 480px for both width and height. Not applied to
 * MiniMax H3 or Seedance, whose sizes the server resolves itself.
 */
export function validateVideoSize(value: any, propertyName: 'width' | 'height'): number {
  return validateNumber(value, { min: 480, propertyName: `Video ${propertyName}` });
}

export function validateVideoDuration(value: any, min = 1, max = 10): number {
  return validateNumber(value, { min, max, propertyName: 'Video duration' });
}

interface NumberValidationOptions {
  min?: number;
  max?: number;
  propertyName?: string;
  defaultValue?: number;
}

export function validateNumber(
  value: any,
  { min, max, propertyName, defaultValue }: NumberValidationOptions = {}
): number {
  const number = Number(value);
  const hasDefaultValue = defaultValue !== undefined;
  if (!propertyName) {
    propertyName = 'Value';
  }
  if (isNaN(number)) {
    if (hasDefaultValue) {
      return defaultValue;
    }
    throw new Error(`${propertyName} must be a number, got ${value}`);
  }
  if (min !== undefined && number < min) {
    if (hasDefaultValue) {
      return defaultValue;
    }
    throw new Error(`${propertyName} must greater or equal ${min}, got ${number}`);
  }
  if (max !== undefined && number > max) {
    if (hasDefaultValue) {
      return defaultValue;
    }
    throw new Error(`${propertyName} must be less or equal ${max}, got ${number}`);
  }
  return number;
}

/**
 * Validate the deprecated teacacheThreshold. Range: 0.0-1.0.
 * TeaCache was disabled on the network in December 2026, so the value has no
 * effect; the check stays so existing callers get the same errors as before.
 */
export function validateTeacacheThreshold(value?: number): number | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  const num = Number(value);
  if (isNaN(num)) {
    throw new Error(`teacacheThreshold must be a number, got ${value}`);
  }
  if (num < 0.0 || num > 1.0) {
    throw new Error(`teacacheThreshold must be between 0.0 and 1.0 (got ${num})`);
  }
  return num;
}

export function isComfyModel(modelId: string): boolean {
  if (modelId === MING_IMAGE_DESIGN_MODEL_ID || modelId === MING_LAYER_MODEL_ID) return true;
  const COMFY_PREFIXES = [
    'z_image_',
    'dark_beast_z_image_',
    'krea2_',
    'moss_image_',
    'dark_beast_krea2_',
    'qwen_image_',
    'flux3_',
    'rtx_vsr_',
    'flashvsr_',
    'relayvsr_',
    'wan_',
    'ace_step',
    'minimax_music3',
    'qwen3_tts_'
  ];
  return COMFY_PREFIXES.some((prefix) => modelId.startsWith(prefix));
}

/**
 * Get the maximum number of context images supported by a model.
 * - GPT Image 2: 16 images
 * - Seedream: 10 images
 * - FLUX 3 Image Klein: 10 images (optional)
 * - Qwen Image Edit: 3 images
 * - Krea 2 Identity Edit and General Edit: 2 images
 * - Legacy Flux Kontext matching: 2 images
 * - Ming Image 0.2 Design: 1 image
 * - Default: 3 images
 */
export function getMaxContextImages(modelId: string): number {
  if (modelId === MING_IMAGE_DESIGN_MODEL_ID) return 1;
  if (modelId === MING_LAYER_MODEL_ID) return 0;
  if (isMossImageModel(modelId)) return 0;
  if (isGptImageModel(modelId)) {
    return 16;
  }
  if (isSeedreamModel(modelId)) {
    return SEEDREAM_MAX_CONTEXT_IMAGES;
  }
  if (isFlux3ImageKleinModel(modelId)) {
    return 10;
  }
  if (QWEN_IMAGE_MODEL_IDS.has(modelId)) {
    return 3;
  }
  if (isKrea2EditModel(modelId)) {
    return 2;
  }
  if (modelId.includes('kontext')) {
    return 2;
  }
  // Default fallback for other models that might support context images
  return 3;
}

function validateOption<T = unknown>(value: T, options: T[], errorMessage: string): T {
  if (!options.includes(value)) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: errorMessage
    });
  }
  return value;
}

/**
 * Validate sampler value against allowed options.
 * Returns the validated value unchanged - sogni-socket handles normalization.
 */
export function validateSampler(value: string | undefined, options: ModelOptions) {
  // A model with no sampler at all - a Qwen3-TTS speech model, say - offers no
  // choice to validate, so a value here is dropped rather than rejected.
  const sampler = options.sampler;
  if (!sampler?.allowed.length || !value) {
    return null;
  }
  return validateOption(
    value,
    sampler.allowed,
    `Invalid sampler ${value}. Must be one of "${sampler.allowed.join('", "')}".`
  );
}

/**
 * Validate scheduler value against allowed options.
 * Returns the validated value unchanged - sogni-socket handles normalization.
 */
export function validateScheduler(value: string | undefined, options: ModelOptions) {
  const scheduler = options.scheduler;
  if (!scheduler?.allowed.length || !value) {
    return null;
  }
  return validateOption(
    value,
    scheduler.allowed,
    `Invalid scheduler ${value}. Must be one of "${scheduler.allowed.join('", "')}".`
  );
}

/**
 * Validate a model-specific VAE value against allowed options.
 * Returns the validated value unchanged; sogni-socket passes the filename to ComfyUI.
 */
export function validateVae(value: string | undefined, options: ModelOptions) {
  if (!('vae' in options) || !options.vae?.allowed.length || !value) {
    return null;
  }
  return validateOption(
    value,
    options.vae.allowed,
    `Invalid VAE ${value}. Must be one of "${options.vae.allowed.join('", "')}".`
  );
}

export const FORECAST_CACHE_MODES: readonly ForecastCacheMode[] = ['off', 'conservative', 'standard'];

/**
 * Validate optional MiniMax H3 ForecastCache preset (`'off' | 'conservative' | 'standard'`).
 * Omitted stays `undefined` so existing callers remain byte-for-byte compatible.
 * `'off'` is accepted on every model; `'conservative'` and `'standard'` require a supported
 * MiniMax H3 Standard (20-step) or ControlNet (40-step) model.
 */
export function validateForecastCache(
  value: unknown,
  modelId?: string
): ForecastCacheMode | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !FORECAST_CACHE_MODES.includes(value as ForecastCacheMode)) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: "forecastCache must be 'off', 'conservative', or 'standard'"
    });
  }
  const mode = value as ForecastCacheMode;
  if (mode !== 'off' && modelId && !isMinimaxH3ForecastCacheModel(modelId)) {
    throw new ApiError(400, {
      status: 'error',
      errorCode: 0,
      message: `forecastCache '${mode}' is only supported on MiniMax H3 Standard (20-step) and MiniMax H3 Control (40-step) models`
    });
  }
  return mode;
}
