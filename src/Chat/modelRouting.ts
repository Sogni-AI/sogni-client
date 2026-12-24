import { MING_LAYER_MODEL_ID } from '../Projects/utils/mingLayers.js';
import {
  calculateVideoFrames,
  getVideoWorkflowType,
  isHappyhorseModel,
  isHappywanModel,
  isHappywanUncensoredModel,
  isPixverseModel,
  isExternalApiVideoModel,
  isLtx2Model,
  isMinimaxH3Model,
  isSeedanceModel,
  isSeedance25Model,
  isSeedance26Model,
  isWan3Model
} from '../Projects/utils/index.js';
import {
  isFlux3ImageKleinModel,
  isKrea2EditModel,
  isQwenImageEditModel,
  isSeedreamModel,
  MING_IMAGE_DESIGN_MODEL_ID,
  MOSS_IMAGE_STEPPE_2X_MODEL_ID,
  SEEDREAM_5_PRO_MODEL_ID,
  SEEDREAM_5_5_MODEL_ID,
  SEEDREAM_5_PRO_UNCENSORED_MODEL_ID,
  SEEDREAM_5_5_UNCENSORED_MODEL_ID
} from '../lib/validation.js';

export {
  calculateVideoFrames,
  getVideoWorkflowType,
  isHappyhorseModel,
  isHappywanModel,
  isHappywanUncensoredModel,
  isPixverseModel,
  isExternalApiVideoModel,
  isMinimaxH3Model,
  isWan3Model
};

/**
 * Public SDK-local routing helpers. The hosted-tool argument validator
 * lives in `./hostedToolValidator` — pure JSON-Schema-ish logic with no
 * external dependencies. Schema data (the tool definitions the validator
 * checks against) comes from `@sogni-ai/sogni-protocol`, the
 * language-neutral protocol artifact package.
 */

export type {
  HostedToolSchemaProperty,
  HostedToolSchema,
  HostedToolDefinition,
  ValidateHostedToolArgumentsOptions,
  HostedToolArgumentValidationResult,
  NormalizeHostedToolArgumentsResult
} from './hostedToolValidator.js';
export {
  validateAndNormalizeHostedToolArguments,
  validateHostedToolArguments,
  assertHostedToolArguments
} from './hostedToolValidator.js';

export type BackboneMediaType = 'image' | 'video' | 'audio';

export type VideoWorkflow =
  | 'upscale'
  | 't2v'
  | 'i2v'
  | 'flf2v'
  | 's2v'
  | 'ia2v'
  | 'flfa2v'
  | 'a2v'
  | 'v2v'
  | 'r2v'
  | 'animate-move'
  | 'animate-replace';

export type VideoControlMode =
  | 'animate-move'
  | 'animate-replace'
  | 'seedance-v2v'
  | 'canny'
  | 'pose'
  | 'depth'
  | 'detailer'
  | 'outpaint'
  | 'inpaint';

export interface BackboneAvailableModel {
  id: string;
  media?: string;
  workerCount?: number;
}

export interface SelectBackboneModelInput {
  mediaType: BackboneMediaType;
  requestedModel?: string;
  workflows?: VideoWorkflow[];
  filter?: (modelId: string) => boolean;
  preferredModelIds?: string[];
}

export interface SelectedBackboneModel {
  modelId: string;
  model: BackboneAvailableModel;
  selectedBy: 'requestedModel' | 'preferredModel' | 'workerCount';
}

export const PREFERRED_MODEL_IDS = {
  image: {
    gptImage2: 'gpt-image-2',
    gptImage25Sunburst: 'gpt-image-2.5-sunburst',
    gptImage25Flare: 'gpt-image-2.5-flare',
    gptImage26Flare: 'gpt-image-2.6-flare',
    gptImage26Sunburst: 'gpt-image-2.6-sunburst',
    // Seedream 5.0 Pro Uncensored: requires the one-time agreement Seedance 2.5
    // Uncensored uses, and is only ever chosen by name.
    seedream5ProUncensored: 'seedream-5-0-pro-uncensored',
    // Seedream 5.5 Uncensored: the same agreement, also chosen only by name.
    seedream55Uncensored: 'seedream-5-5-uncensored',
    flux1Schnell: 'flux1-schnell-fp8',
    chromaFlash: 'chroma-v.46-flash_fp8',
    zTurbo: 'z_image_turbo_bf16',
    krea2Turbo: 'krea2_turbo_fp8_scaled',
    mossImage: 'moss_image_sft_int8_convrot',
    mossImage8Step: 'moss_image_sft_dmd8_int8_convrot',
    flux3ImageKlein: 'flux3_image_klein_sd_int8_convrot',
    krea2IdentityEdit: 'krea2_identity_edit_v1_2',
    darkBeastKrea2IdentityEdit: 'dark_beast_krea2_identity_edit_v1_2',
    krea2IdentityEditV2: 'krea2_identity_edit_v2',
    krea2GeneralEditV2: 'krea2_general_edit_v2',
    darkBeastKrea2IdentityEditV2: 'dark_beast_krea2_identity_edit_v2',
    darkBeastKrea2GeneralEditV2: 'dark_beast_krea2_general_edit_v2',
    rtxVsr: 'rtx_vsr_pro'
  },
  video: {
    ltx25T2vDistilled: 'ltx25-22b-int8_t2v_distilled',
    ltx25I2vDistilled: 'ltx25-22b-int8_i2v_distilled',
    ltx25A2vDistilled: 'ltx25-22b-int8_a2v_distilled',
    ltx25Ia2vDistilled: 'ltx25-22b-int8_ia2v_distilled',
    ltx25V2vDistilled: 'ltx25-22b-int8_v2v_distilled',
    ltx25T2vDev: 'ltx25-22b-int8_t2v_dev',
    ltx25I2vDev: 'ltx25-22b-int8_i2v_dev',
    ltx25A2vDev: 'ltx25-22b-int8_a2v_dev',
    ltx25Ia2vDev: 'ltx25-22b-int8_ia2v_dev',
    ltx25V2vDev: 'ltx25-22b-int8_v2v_dev',
    t2v: 'ltx23-22b-fp8_t2v_distilled',
    i2v: 'ltx23-22b-fp8_i2v_distilled',
    a2v: 'ltx23-22b-fp8_a2v_distilled',
    ia2v: 'ltx23-22b-fp8_ia2v_distilled',
    s2v: 'wan_v2.2-14b-fp8_s2v_lightx2v',
    v2v: 'ltx23-22b-fp8_v2v_distilled',
    seedanceT2v: 'seedance-2-0',
    seedanceI2v: 'seedance-2-0',
    seedanceIa2v: 'seedance-2-0',
    seedanceMiniT2v: 'seedance-2-0-mini',
    seedanceMiniI2v: 'seedance-2-0-mini',
    seedanceV2v: 'seedance-2-0',
    seedance25T2v: 'seedance-2-5',
    seedance25FlashT2v: 'seedance-2-5-flash',
    seedance25FlashUncensoredT2v: 'seedance-2-5-flash-uncensored',
    seedance25I2v: 'seedance-2-5',
    seedance25FlashI2v: 'seedance-2-5-flash',
    seedance25FlashUncensoredI2v: 'seedance-2-5-flash-uncensored',
    seedance25Ia2v: 'seedance-2-5',
    seedance25FlashIa2v: 'seedance-2-5-flash',
    seedance25FlashUncensoredIa2v: 'seedance-2-5-flash-uncensored',
    seedance25V2v: 'seedance-2-5',
    seedance25FlashV2v: 'seedance-2-5-flash',
    seedance25FlashUncensoredV2v: 'seedance-2-5-flash-uncensored',
    // Seedance 2.5 Uncensored: the same model as Seedance 2.5 under its own id.
    // Never route it to 'seedance-2-5'.
    seedance25UncensoredT2v: 'seedance-2-5-uncensored',
    seedance25UncensoredI2v: 'seedance-2-5-uncensored',
    seedance25UncensoredIa2v: 'seedance-2-5-uncensored',
    seedance25UncensoredV2v: 'seedance-2-5-uncensored',
    seedance26T2v: 'seedance-2-6',
    seedance26FlashT2v: 'seedance-2-6-flash',
    seedance26FlashUncensoredT2v: 'seedance-2-6-flash-uncensored',
    seedance26I2v: 'seedance-2-6',
    seedance26FlashI2v: 'seedance-2-6-flash',
    seedance26FlashUncensoredI2v: 'seedance-2-6-flash-uncensored',
    seedance26Ia2v: 'seedance-2-6',
    seedance26FlashIa2v: 'seedance-2-6-flash',
    seedance26FlashUncensoredIa2v: 'seedance-2-6-flash-uncensored',
    seedance26V2v: 'seedance-2-6',
    seedance26FlashV2v: 'seedance-2-6-flash',
    seedance26FlashUncensoredV2v: 'seedance-2-6-flash-uncensored',
    // Seedance 2.6 Uncensored: the same model as Seedance 2.6 under its own id.
    // Never route it to 'seedance-2-6'.
    seedance26UncensoredT2v: 'seedance-2-6-uncensored',
    seedance26UncensoredI2v: 'seedance-2-6-uncensored',
    seedance26UncensoredIa2v: 'seedance-2-6-uncensored',
    seedance26UncensoredV2v: 'seedance-2-6-uncensored',
    // Seedance 2.0 Mini Uncensored: the same model as Seedance 2.0 Mini under its
    // own id. Never route it to 'seedance-2-0-mini' or 'seedance-2-0'.
    seedanceMiniUncensoredT2v: 'seedance-2-0-mini-uncensored',
    seedanceMiniUncensoredI2v: 'seedance-2-0-mini-uncensored',
    seedanceMiniUncensoredIa2v: 'seedance-2-0-mini-uncensored',
    seedanceMiniUncensoredV2v: 'seedance-2-0-mini-uncensored',
    happyhorseT2v: 'happyhorse-1.1-t2v',
    happyhorseI2v: 'happyhorse-1.1-i2v',
    happyhorseR2v: 'happyhorse-1.1-r2v',
    wan3: 'wan3.0-video',
    wan3Enhanced: 'wan3.0-spicy-video',
    happywan: 'happywan',
    happywanPrime: 'happywan-prime',
    // HappyWan Uncensored / Prime Uncensored: same capabilities under their own ids.
    // Never route them to 'happywan' or 'happywan-prime'.
    happywanUncensored: 'happywan-uncensored',
    happywanPrimeUncensored: 'happywan-prime-uncensored',
    pixverseV7: 'pixverse-v7',
    minimaxH3T2v: 'minimax-h3-fl2va-fp8_t2v',
    minimaxH3I2v: 'minimax-h3-fl2va-fp8_i2v',
    minimaxH3Flf2v: 'minimax-h3-fl2va-fp8_flf2v',
    minimaxH3R2v: 'minimax-h3-ref2va-fp8_r2v',
    minimaxH3TurboT2v: 'minimax-h3-fl2va-fp8_t2v_turbo',
    minimaxH3TurboI2v: 'minimax-h3-fl2va-fp8_i2v_turbo',
    minimaxH3TurboFlf2v: 'minimax-h3-fl2va-fp8_flf2v_turbo',
    minimaxH3TurboR2v: 'minimax-h3-ref2va-fp8_r2v_turbo',
    minimaxH3FastH3TurboT2v: 'minimax-h3-fastvideo-int8_t2v_turbo',
    minimaxH3FastH3TurboI2v: 'minimax-h3-fastvideo-int8_i2v_turbo',
    minimaxH3FastH3TurboFlf2v: 'minimax-h3-fastvideo-int8_flf2v_turbo',
    minimaxH3FastH3TurboIa2v: 'minimax-h3-fastvideo-int8_ia2v_turbo',
    minimaxH3FastH3TurboFlfa2v: 'minimax-h3-fastvideo-int8_flfa2v_turbo',
    minimaxH3FastH3TurboA2v: 'minimax-h3-fastvideo-int8_a2v_turbo',
    minimaxH3FastH3TwoStageT2v: 'minimax-h3-fastvideo-int8_t2v_turbo_2stage',
    minimaxH3FastH3TwoStageI2v: 'minimax-h3-fastvideo-int8_i2v_turbo_2stage',
    minimaxH3FastH3TwoStageFlf2v: 'minimax-h3-fastvideo-int8_flf2v_turbo_2stage',
    minimaxH3FastH3TwoStageIa2v: 'minimax-h3-fastvideo-int8_ia2v_turbo_2stage',
    minimaxH3FastH3TwoStageFlfa2v: 'minimax-h3-fastvideo-int8_flfa2v_turbo_2stage',
    minimaxH3FastH3TwoStageA2v: 'minimax-h3-fastvideo-int8_a2v_turbo_2stage',
    minimaxH3BalancedT2v: 'minimax-h3-fl2va-fp8_t2v_balanced',
    minimaxH3BalancedI2v: 'minimax-h3-fl2va-fp8_i2v_balanced',
    minimaxH3BalancedFlf2v: 'minimax-h3-fl2va-fp8_flf2v_balanced',
    minimaxH3BalancedR2v: 'minimax-h3-ref2va-fp8_r2v_balanced',
    // Two-stage reference-to-video: the Standard or Balanced R2V request on its
    // own id, rendered on the half canvas and delivered at 2x.
    minimaxH3TwoStageR2v: 'minimax-h3-ref2va-fp8_r2v_2stage',
    minimaxH3BalancedTwoStageR2v: 'minimax-h3-ref2va-fp8_r2v_balanced_2stage',
    // FastH3 Reference: FastVideo's FastH3 Omni, the FastH3 tier's own
    // reference-to-video checkpoint, and its two-stage id.
    minimaxH3FastH3TurboR2v: 'minimax-h3-fastvideo-omni-int8_r2v_turbo',
    minimaxH3FastH3TwoStageR2v: 'minimax-h3-fastvideo-omni-int8_r2v_turbo_2stage',
    animateMove: 'wan_v2.2-14b-fp8_animate-move_lightx2v',
    animateReplace: 'wan_v2.2-14b-fp8_animate-replace_lightx2v'
  },
  audio: {
    // Music, in preference order: MiniMax Music 3 is the default music model;
    // ACE-Step is the explicit draft or legacy choice.
    minimaxMusic3: 'minimax_music3',
    aceStepXlTurbo: 'ace_step_1.5_xl_turbo',
    aceStepXlSft: 'ace_step_1.5_xl_sft',
    aceStepTurbo: 'ace_step_1.5_turbo',
    aceStepSft: 'ace_step_1.5_sft',
    // Speech, not music: the same audio media type, a different job entirely.
    qwen3TtsCustomVoice: 'qwen3_tts_1.7b_custom_voice_bf16',
    qwen3TtsVoiceClone: 'qwen3_tts_1.7b_voice_clone_bf16',
    qwen3TtsVoiceDesign: 'qwen3_tts_1.7b_voice_design_bf16'
  }
} as const;

/**
 * Music models in preference order for a model-less generate_music call:
 * MiniMax Music 3 first, then ACE-Step. Speech models are deliberately absent.
 */
export const MUSIC_MODEL_IDS: string[] = [
  PREFERRED_MODEL_IDS.audio.minimaxMusic3,
  PREFERRED_MODEL_IDS.audio.aceStepXlTurbo,
  PREFERRED_MODEL_IDS.audio.aceStepXlSft,
  PREFERRED_MODEL_IDS.audio.aceStepTurbo,
  PREFERRED_MODEL_IDS.audio.aceStepSft
];

/** MiniMax Music 3's longest track, in seconds (ACE-Step renders up to 600). */
export const MINIMAX_MUSIC3_MAX_DURATION_SECONDS = 300;

const GPT_IMAGE_MODEL_ALIASES = [
  'chatgpt',
  'chatgpt-image',
  'chat-gpt',
  'chat-gpt-image',
  'openai',
  'openai-image',
  'open-ai',
  'open-ai-image',
  'gpt',
  'gpt-image',
  'gpt2',
  'gpt-2',
  'gpt2-image',
  'gpt-2-image',
  'gptimage2',
  'gpt-image2',
  'gpt-image-2.0',
  'gpt-image-2'
];

function normalizeSelectorKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[_\s]+/g, '-');
}

// FLUX 3 Image Klein is one model for text-to-image, start-image and
// 1-10 reference edits, so generate_image and edit_image share its selectors.
const FLUX3_IMAGE_KLEIN_SELECTORS: Record<string, string> = {
  'flux-3-klein': PREFERRED_MODEL_IDS.image.flux3ImageKlein,
  'flux3-klein': PREFERRED_MODEL_IDS.image.flux3ImageKlein,
  'flux-3-image-klein': PREFERRED_MODEL_IDS.image.flux3ImageKlein,
  'flux3-image-klein': PREFERRED_MODEL_IDS.image.flux3ImageKlein
};

const GPT_IMAGE_25_SELECTORS: Record<string, string> = {
  'gpt-image-2.5-sunburst': PREFERRED_MODEL_IDS.image.gptImage25Sunburst,
  'gpt-image-2.5-flare': PREFERRED_MODEL_IDS.image.gptImage25Flare,
  'gpt-image-2.5': PREFERRED_MODEL_IDS.image.gptImage25Flare,
  'gpt-image2.5': PREFERRED_MODEL_IDS.image.gptImage25Flare,
  sunburst: PREFERRED_MODEL_IDS.image.gptImage25Sunburst,
  flare: PREFERRED_MODEL_IDS.image.gptImage25Flare
};

// Seedream uses the same selectors for generation and reference edits.
const SEEDREAM_SELECTORS: Record<string, string> = {
  // A bare "seedream" names the filtered Seedream family's default, 5.5.
  seedream: SEEDREAM_5_5_MODEL_ID,
  'seedream-5.5': SEEDREAM_5_5_UNCENSORED_MODEL_ID,
  'seedream-5.5-standard': SEEDREAM_5_5_MODEL_ID,
  'seedream-5.5-filtered': SEEDREAM_5_5_MODEL_ID,
  'seedream-5.0-pro': SEEDREAM_5_PRO_MODEL_ID,
  'seedream-5-pro': SEEDREAM_5_PRO_MODEL_ID,
  'seedream-5.0-pro-standard': SEEDREAM_5_PRO_MODEL_ID,
  'seedream-5-pro-uncensored': SEEDREAM_5_PRO_UNCENSORED_MODEL_ID,
  'seedream-5.0-pro-uncensored': SEEDREAM_5_PRO_UNCENSORED_MODEL_ID,
  'seedream-uncensored': SEEDREAM_5_PRO_UNCENSORED_MODEL_ID,
  'seedream-5-pro-spicy': SEEDREAM_5_PRO_UNCENSORED_MODEL_ID,
  'seedream-5.0-pro-spicy': SEEDREAM_5_PRO_UNCENSORED_MODEL_ID,
  // Seedream 5.5 Uncensored. "seedream-uncensored" keeps naming 5.0 Pro.
  'seedream-5.5-uncensored': SEEDREAM_5_5_UNCENSORED_MODEL_ID,
  'seedream-5.5-spicy': SEEDREAM_5_5_UNCENSORED_MODEL_ID,
  'seedream-5-5-spicy': SEEDREAM_5_5_UNCENSORED_MODEL_ID
};

const IMAGE_MODEL_SELECTORS: Record<string, string> = {
  ...Object.fromEntries(
    GPT_IMAGE_MODEL_ALIASES.map((alias) => [alias, PREFERRED_MODEL_IDS.image.gptImage2])
  ),
  ...GPT_IMAGE_25_SELECTORS,
  ...SEEDREAM_SELECTORS,
  'z-turbo': 'z_image_turbo_bf16',
  'krea-2-turbo': 'krea2_turbo_fp8_scaled',
  'krea2-turbo': 'krea2_turbo_fp8_scaled',
  'ming-image-design': MING_IMAGE_DESIGN_MODEL_ID,
  'ming-image-design-layer': MING_LAYER_MODEL_ID,
  'moss-image': PREFERRED_MODEL_IDS.image.mossImage,
  'moss-image-sft': PREFERRED_MODEL_IDS.image.mossImage,
  'moss-steppe-2x': MOSS_IMAGE_STEPPE_2X_MODEL_ID,
  'moss-image-8step': PREFERRED_MODEL_IDS.image.mossImage8Step,
  ...FLUX3_IMAGE_KLEIN_SELECTORS,
  'z-image': 'z_image_bf16',
  'chroma-v46-flash': 'chroma-v.46-flash_fp8',
  'chroma-detail': 'chroma-v48-detail-svd_fp8',
  'chroma-hd': 'chroma1-hd_fp8_scaled',
  'chroma1-hd': 'chroma1-hd_fp8_scaled',
  // Community fine-tunes (uncensored). Selectors mirror the sogni-homepage
  // catalog slugs; the raw model ids always pass through regardless.
  'dark-beast-z-image-turbo': 'dark_beast_z_image_turbo_v9_bf16',
  'dark-beast-z-turbo': 'dark_beast_z_image_turbo_v9_bf16',
  'dark-beast-krea-2': 'dark_beast_krea2_fp8',
  'dark-beast-krea2': 'dark_beast_krea2_fp8',
  'one-obsession-v22': 'one_obsession_v22_fp16',
  'one-obsession': 'one_obsession_v22_fp16',
  'pony-v7': 'coreml-cyberrealisticPony_v7',
  'qwen-2512': 'qwen_image_2512_fp8',
  'qwen-2512-lightning': 'qwen_image_2512_fp8_lightning',
  'albedo-xl': 'coreml-albedobaseXL_v31Large',
  'animagine-xl': 'coreml-animagineXL40_v4Opt',
  'anima-pencil-xl': 'coreml-animaPencilXL_v500',
  'art-universe-xl': 'coreml-artUniverse_sdxlV60',
  'hyphoria-real': 'coreml-hyphoriaRealIllu_v05',
  'analog-madness-xl': 'coreml-analogMadnessSDXL_xl2',
  'cyberrealistic-xl': 'coreml-cyberrealisticXL_v60',
  'real-dream-xl': 'coreml-realDream_sdxlPony11',
  'faetastic-xl': 'coreml-sdxlFaetastic_v24',
  'zavychroma-xl': 'coreml-zavychromaxl_v80',
  'pony-faetality': 'coreml-ponyFaetality_v11',
  'dreamshaper-xl': 'coreml-DreamShaper-XL1-Alpha2'
};

const EDIT_IMAGE_MODEL_SELECTORS: Record<string, string> = {
  ...Object.fromEntries(
    GPT_IMAGE_MODEL_ALIASES.map((alias) => [alias, PREFERRED_MODEL_IDS.image.gptImage2])
  ),
  ...GPT_IMAGE_25_SELECTORS,
  ...SEEDREAM_SELECTORS,
  'ming-image-design': MING_IMAGE_DESIGN_MODEL_ID,
  'qwen-lightning': 'qwen_image_edit_2511_fp8_lightning',
  qwen: 'qwen_image_edit_2511_fp8',
  ...FLUX3_IMAGE_KLEIN_SELECTORS,
  'krea-2-identity-edit': PREFERRED_MODEL_IDS.image.krea2IdentityEdit,
  'krea2-identity-edit': PREFERRED_MODEL_IDS.image.krea2IdentityEdit,
  'krea-identity-edit': PREFERRED_MODEL_IDS.image.krea2IdentityEdit,
  'krea-2-identity-edit-lora': PREFERRED_MODEL_IDS.image.krea2IdentityEdit,
  'krea-2-identity-edit-lora-v1-2': PREFERRED_MODEL_IDS.image.krea2IdentityEdit,
  'dark-beast-krea-2-identity-edit': PREFERRED_MODEL_IDS.image.darkBeastKrea2IdentityEdit,
  'dark-beast-krea2-identity-edit': PREFERRED_MODEL_IDS.image.darkBeastKrea2IdentityEdit,
  'dark-beast-krea-2-identity-edit-lora': PREFERRED_MODEL_IDS.image.darkBeastKrea2IdentityEdit,
  'dark-beast-krea-2-identity-edit-lora-v1-2': PREFERRED_MODEL_IDS.image.darkBeastKrea2IdentityEdit,
  'krea-identity-edit-v2': PREFERRED_MODEL_IDS.image.krea2IdentityEditV2,
  'krea-2-identity-edit-v2': PREFERRED_MODEL_IDS.image.krea2IdentityEditV2,
  'krea2-identity-edit-v2': PREFERRED_MODEL_IDS.image.krea2IdentityEditV2,
  'krea-2-identity-edit-lora-v2': PREFERRED_MODEL_IDS.image.krea2IdentityEditV2,
  'krea-general-edit-v2': PREFERRED_MODEL_IDS.image.krea2GeneralEditV2,
  'krea-2-general-edit-v2': PREFERRED_MODEL_IDS.image.krea2GeneralEditV2,
  'krea2-general-edit-v2': PREFERRED_MODEL_IDS.image.krea2GeneralEditV2,
  'krea-general-edit': PREFERRED_MODEL_IDS.image.krea2GeneralEditV2,
  'krea-2-general-edit': PREFERRED_MODEL_IDS.image.krea2GeneralEditV2,
  'krea2-general-edit': PREFERRED_MODEL_IDS.image.krea2GeneralEditV2,
  'krea-2-general-edit-lora-v2': PREFERRED_MODEL_IDS.image.krea2GeneralEditV2,
  'dark-beast-krea2-identity-edit-v2': PREFERRED_MODEL_IDS.image.darkBeastKrea2IdentityEditV2,
  'dark-beast-krea-2-identity-edit-v2': PREFERRED_MODEL_IDS.image.darkBeastKrea2IdentityEditV2,
  'dark-beast-krea-identity-edit-v2': PREFERRED_MODEL_IDS.image.darkBeastKrea2IdentityEditV2,
  'dark-beast-krea-2-identity-edit-lora-v2': PREFERRED_MODEL_IDS.image.darkBeastKrea2IdentityEditV2,
  'dark-beast-krea2-general-edit-v2': PREFERRED_MODEL_IDS.image.darkBeastKrea2GeneralEditV2,
  'dark-beast-krea-2-general-edit-v2': PREFERRED_MODEL_IDS.image.darkBeastKrea2GeneralEditV2,
  'dark-beast-krea-general-edit-v2': PREFERRED_MODEL_IDS.image.darkBeastKrea2GeneralEditV2,
  'dark-beast-krea2-general-edit': PREFERRED_MODEL_IDS.image.darkBeastKrea2GeneralEditV2,
  'dark-beast-krea-2-general-edit': PREFERRED_MODEL_IDS.image.darkBeastKrea2GeneralEditV2,
  'dark-beast-krea-2-general-edit-lora-v2': PREFERRED_MODEL_IDS.image.darkBeastKrea2GeneralEditV2
};

const TEXT_VIDEO_MODEL_SELECTORS: Record<string, string> = {
  ltx25: PREFERRED_MODEL_IDS.video.ltx25T2vDistilled,
  ltx23: PREFERRED_MODEL_IDS.video.t2v,
  wan22: 'wan_v2.2-14b-fp8_t2v_lightx2v',
  seedance2: PREFERRED_MODEL_IDS.video.seedanceT2v,
  'seedance2-mini': PREFERRED_MODEL_IDS.video.seedanceMiniT2v,
  'seedance2-mini-uncensored': PREFERRED_MODEL_IDS.video.seedanceMiniUncensoredT2v,
  // legacy alias: Seedance 2.0 Fast was retired 2026-08; Mini replaced it
  'seedance2-fast': PREFERRED_MODEL_IDS.video.seedanceMiniT2v,
  'seedance2-5': PREFERRED_MODEL_IDS.video.seedance25T2v,
  'seedance2-5-flash': PREFERRED_MODEL_IDS.video.seedance25FlashT2v,
  'seedance2-5-flash-uncensored': PREFERRED_MODEL_IDS.video.seedance25FlashUncensoredT2v,
  'seedance2-5-uncensored': PREFERRED_MODEL_IDS.video.seedance25UncensoredT2v,
  'seedance2-6': PREFERRED_MODEL_IDS.video.seedance26T2v,
  'seedance2-6-flash': PREFERRED_MODEL_IDS.video.seedance26FlashT2v,
  'seedance2-6-flash-uncensored': PREFERRED_MODEL_IDS.video.seedance26FlashUncensoredT2v,
  'seedance2-6-uncensored': PREFERRED_MODEL_IDS.video.seedance26UncensoredT2v,
  'minimax-h3': PREFERRED_MODEL_IDS.video.minimaxH3T2v,
  'minimax-h3-t2v': PREFERRED_MODEL_IDS.video.minimaxH3T2v,
  'minimax-h3-turbo': PREFERRED_MODEL_IDS.video.minimaxH3TurboT2v,
  'minimax-h3-t2v-turbo': PREFERRED_MODEL_IDS.video.minimaxH3TurboT2v,
  'minimax-h3-fasth3-turbo': PREFERRED_MODEL_IDS.video.minimaxH3FastH3TurboT2v,
  'minimax-h3-fasth3-t2v-turbo': PREFERRED_MODEL_IDS.video.minimaxH3FastH3TurboT2v,
  'minimax-h3-fasth3-turbo-2stage': PREFERRED_MODEL_IDS.video.minimaxH3FastH3TwoStageT2v,
  'minimax-h3-fasth3-t2v-turbo-2stage': PREFERRED_MODEL_IDS.video.minimaxH3FastH3TwoStageT2v,
  'minimax-h3-balanced': PREFERRED_MODEL_IDS.video.minimaxH3BalancedT2v,
  'minimax-h3-t2v-balanced': PREFERRED_MODEL_IDS.video.minimaxH3BalancedT2v,
  'minimax-h3-r2v': PREFERRED_MODEL_IDS.video.minimaxH3R2v,
  'minimax-h3-r2v-turbo': PREFERRED_MODEL_IDS.video.minimaxH3TurboR2v,
  'minimax-h3-r2v-balanced': PREFERRED_MODEL_IDS.video.minimaxH3BalancedR2v,
  'minimax-h3-r2v-2stage': PREFERRED_MODEL_IDS.video.minimaxH3TwoStageR2v,
  'minimax-h3-r2v-balanced-2stage': PREFERRED_MODEL_IDS.video.minimaxH3BalancedTwoStageR2v,
  'minimax-h3-fasth3-r2v-turbo': PREFERRED_MODEL_IDS.video.minimaxH3FastH3TurboR2v,
  'minimax-h3-fasth3-r2v-turbo-2stage': PREFERRED_MODEL_IDS.video.minimaxH3FastH3TwoStageR2v,
  wan3: PREFERRED_MODEL_IDS.video.wan3,
  'wan3.0': PREFERRED_MODEL_IDS.video.wan3,
  'wan3-video': PREFERRED_MODEL_IDS.video.wan3,
  happywan: PREFERRED_MODEL_IDS.video.happywan,
  'happy-wan': PREFERRED_MODEL_IDS.video.happywan,
  'happywan-1.0': PREFERRED_MODEL_IDS.video.happywan,
  'happywan-video': PREFERRED_MODEL_IDS.video.happywan,
  'happywan-standard': PREFERRED_MODEL_IDS.video.happywan,
  'happywan-prime': PREFERRED_MODEL_IDS.video.happywanPrime,
  'happy-wan-prime': PREFERRED_MODEL_IDS.video.happywanPrime,
  'happywan-fast': PREFERRED_MODEL_IDS.video.happywanPrime,
  'happywan-1.0-prime': PREFERRED_MODEL_IDS.video.happywanPrime,
  'happywan-uncensored': PREFERRED_MODEL_IDS.video.happywanUncensored,
  'happy-wan-uncensored': PREFERRED_MODEL_IDS.video.happywanUncensored,
  'happywan-1.0-uncensored': PREFERRED_MODEL_IDS.video.happywanUncensored,
  'happywan-spicy': PREFERRED_MODEL_IDS.video.happywanUncensored,
  'happywan-video-uncensored': PREFERRED_MODEL_IDS.video.happywanUncensored,
  'happywan-standard-uncensored': PREFERRED_MODEL_IDS.video.happywanUncensored,
  'happywan-prime-uncensored': PREFERRED_MODEL_IDS.video.happywanPrimeUncensored,
  'happy-wan-prime-uncensored': PREFERRED_MODEL_IDS.video.happywanPrimeUncensored,
  'happywan-fast-uncensored': PREFERRED_MODEL_IDS.video.happywanPrimeUncensored,
  'happywan-turbo-uncensored': PREFERRED_MODEL_IDS.video.happywanPrimeUncensored,
  'happywan-1.0-prime-uncensored': PREFERRED_MODEL_IDS.video.happywanPrimeUncensored,
  'happywan-prime-spicy': PREFERRED_MODEL_IDS.video.happywanPrimeUncensored,
  pixverse: PREFERRED_MODEL_IDS.video.pixverseV7,
  'pixverse-v7': PREFERRED_MODEL_IDS.video.pixverseV7,
  'pixverse-7': PREFERRED_MODEL_IDS.video.pixverseV7,
  pixverse7: PREFERRED_MODEL_IDS.video.pixverseV7,
  'pixverse-video': PREFERRED_MODEL_IDS.video.pixverseV7
};

const IMAGE_VIDEO_MODEL_SELECTORS: Record<string, string> = {
  ltx25: PREFERRED_MODEL_IDS.video.ltx25I2vDistilled,
  ltx23: PREFERRED_MODEL_IDS.video.i2v,
  wan22: 'wan_v2.2-14b-fp8_i2v_lightx2v',
  seedance2: PREFERRED_MODEL_IDS.video.seedanceI2v,
  'seedance2-mini': PREFERRED_MODEL_IDS.video.seedanceMiniI2v,
  'seedance2-mini-uncensored': PREFERRED_MODEL_IDS.video.seedanceMiniUncensoredI2v,
  // legacy alias: Seedance 2.0 Fast was retired 2026-08; Mini replaced it
  'seedance2-fast': PREFERRED_MODEL_IDS.video.seedanceMiniI2v,
  'seedance2-5': PREFERRED_MODEL_IDS.video.seedance25I2v,
  'seedance2-5-flash': PREFERRED_MODEL_IDS.video.seedance25FlashI2v,
  'seedance2-5-flash-uncensored': PREFERRED_MODEL_IDS.video.seedance25FlashUncensoredI2v,
  'seedance2-5-uncensored': PREFERRED_MODEL_IDS.video.seedance25UncensoredI2v,
  'seedance2-6': PREFERRED_MODEL_IDS.video.seedance26I2v,
  'seedance2-6-flash': PREFERRED_MODEL_IDS.video.seedance26FlashI2v,
  'seedance2-6-flash-uncensored': PREFERRED_MODEL_IDS.video.seedance26FlashUncensoredI2v,
  'seedance2-6-uncensored': PREFERRED_MODEL_IDS.video.seedance26UncensoredI2v,
  'minimax-h3': PREFERRED_MODEL_IDS.video.minimaxH3I2v,
  'minimax-h3-i2v': PREFERRED_MODEL_IDS.video.minimaxH3I2v,
  'minimax-h3-flf2v': PREFERRED_MODEL_IDS.video.minimaxH3Flf2v,
  'minimax-h3-turbo': PREFERRED_MODEL_IDS.video.minimaxH3TurboI2v,
  'minimax-h3-i2v-turbo': PREFERRED_MODEL_IDS.video.minimaxH3TurboI2v,
  'minimax-h3-flf2v-turbo': PREFERRED_MODEL_IDS.video.minimaxH3TurboFlf2v,
  'minimax-h3-fasth3-turbo': PREFERRED_MODEL_IDS.video.minimaxH3FastH3TurboI2v,
  'minimax-h3-fasth3-i2v-turbo': PREFERRED_MODEL_IDS.video.minimaxH3FastH3TurboI2v,
  'minimax-h3-fasth3-flf2v-turbo': PREFERRED_MODEL_IDS.video.minimaxH3FastH3TurboFlf2v,
  'minimax-h3-fasth3-turbo-2stage': PREFERRED_MODEL_IDS.video.minimaxH3FastH3TwoStageI2v,
  'minimax-h3-fasth3-i2v-turbo-2stage': PREFERRED_MODEL_IDS.video.minimaxH3FastH3TwoStageI2v,
  'minimax-h3-fasth3-flf2v-turbo-2stage': PREFERRED_MODEL_IDS.video.minimaxH3FastH3TwoStageFlf2v,
  'minimax-h3-balanced': PREFERRED_MODEL_IDS.video.minimaxH3BalancedI2v,
  'minimax-h3-i2v-balanced': PREFERRED_MODEL_IDS.video.minimaxH3BalancedI2v,
  'minimax-h3-flf2v-balanced': PREFERRED_MODEL_IDS.video.minimaxH3BalancedFlf2v,
  'minimax-h3-r2v': PREFERRED_MODEL_IDS.video.minimaxH3R2v,
  'minimax-h3-r2v-turbo': PREFERRED_MODEL_IDS.video.minimaxH3TurboR2v,
  'minimax-h3-r2v-balanced': PREFERRED_MODEL_IDS.video.minimaxH3BalancedR2v,
  'minimax-h3-r2v-2stage': PREFERRED_MODEL_IDS.video.minimaxH3TwoStageR2v,
  'minimax-h3-r2v-balanced-2stage': PREFERRED_MODEL_IDS.video.minimaxH3BalancedTwoStageR2v,
  'minimax-h3-fasth3-r2v-turbo': PREFERRED_MODEL_IDS.video.minimaxH3FastH3TurboR2v,
  'minimax-h3-fasth3-r2v-turbo-2stage': PREFERRED_MODEL_IDS.video.minimaxH3FastH3TwoStageR2v,
  wan3: PREFERRED_MODEL_IDS.video.wan3,
  'wan3.0': PREFERRED_MODEL_IDS.video.wan3,
  'wan3-video': PREFERRED_MODEL_IDS.video.wan3,
  happywan: PREFERRED_MODEL_IDS.video.happywan,
  'happy-wan': PREFERRED_MODEL_IDS.video.happywan,
  'happywan-1.0': PREFERRED_MODEL_IDS.video.happywan,
  'happywan-video': PREFERRED_MODEL_IDS.video.happywan,
  'happywan-standard': PREFERRED_MODEL_IDS.video.happywan,
  'happywan-prime': PREFERRED_MODEL_IDS.video.happywanPrime,
  'happy-wan-prime': PREFERRED_MODEL_IDS.video.happywanPrime,
  'happywan-fast': PREFERRED_MODEL_IDS.video.happywanPrime,
  'happywan-1.0-prime': PREFERRED_MODEL_IDS.video.happywanPrime,
  'happywan-uncensored': PREFERRED_MODEL_IDS.video.happywanUncensored,
  'happy-wan-uncensored': PREFERRED_MODEL_IDS.video.happywanUncensored,
  'happywan-1.0-uncensored': PREFERRED_MODEL_IDS.video.happywanUncensored,
  'happywan-spicy': PREFERRED_MODEL_IDS.video.happywanUncensored,
  'happywan-video-uncensored': PREFERRED_MODEL_IDS.video.happywanUncensored,
  'happywan-standard-uncensored': PREFERRED_MODEL_IDS.video.happywanUncensored,
  'happywan-prime-uncensored': PREFERRED_MODEL_IDS.video.happywanPrimeUncensored,
  'happy-wan-prime-uncensored': PREFERRED_MODEL_IDS.video.happywanPrimeUncensored,
  'happywan-fast-uncensored': PREFERRED_MODEL_IDS.video.happywanPrimeUncensored,
  'happywan-turbo-uncensored': PREFERRED_MODEL_IDS.video.happywanPrimeUncensored,
  'happywan-1.0-prime-uncensored': PREFERRED_MODEL_IDS.video.happywanPrimeUncensored,
  'happywan-prime-spicy': PREFERRED_MODEL_IDS.video.happywanPrimeUncensored,
  pixverse: PREFERRED_MODEL_IDS.video.pixverseV7,
  'pixverse-v7': PREFERRED_MODEL_IDS.video.pixverseV7,
  'pixverse-7': PREFERRED_MODEL_IDS.video.pixverseV7,
  pixverse7: PREFERRED_MODEL_IDS.video.pixverseV7,
  'pixverse-video': PREFERRED_MODEL_IDS.video.pixverseV7
};

const VIDEO_TO_VIDEO_MODEL_SELECTORS: Record<string, string> = {
  ltx25: PREFERRED_MODEL_IDS.video.ltx25V2vDistilled,
  'ltx25-v2v': PREFERRED_MODEL_IDS.video.ltx25V2vDistilled,
  ltx23: PREFERRED_MODEL_IDS.video.v2v,
  'ltx23-v2v': PREFERRED_MODEL_IDS.video.v2v,
  seedance2: PREFERRED_MODEL_IDS.video.seedanceV2v,
  'seedance2-mini-uncensored': PREFERRED_MODEL_IDS.video.seedanceMiniUncensoredV2v,
  'seedance2-5': PREFERRED_MODEL_IDS.video.seedance25V2v,
  'seedance2-5-flash': PREFERRED_MODEL_IDS.video.seedance25FlashV2v,
  'seedance2-5-flash-uncensored': PREFERRED_MODEL_IDS.video.seedance25FlashUncensoredV2v,
  'seedance2-5-uncensored': PREFERRED_MODEL_IDS.video.seedance25UncensoredV2v,
  'seedance2-6': PREFERRED_MODEL_IDS.video.seedance26V2v,
  'seedance2-6-flash': PREFERRED_MODEL_IDS.video.seedance26FlashV2v,
  'seedance2-6-flash-uncensored': PREFERRED_MODEL_IDS.video.seedance26FlashUncensoredV2v,
  'seedance2-6-uncensored': PREFERRED_MODEL_IDS.video.seedance26UncensoredV2v,
  happywan: PREFERRED_MODEL_IDS.video.happywan,
  'happy-wan': PREFERRED_MODEL_IDS.video.happywan,
  'happywan-1.0': PREFERRED_MODEL_IDS.video.happywan,
  'happywan-video': PREFERRED_MODEL_IDS.video.happywan,
  'happywan-standard': PREFERRED_MODEL_IDS.video.happywan,
  'happywan-prime': PREFERRED_MODEL_IDS.video.happywanPrime,
  'happy-wan-prime': PREFERRED_MODEL_IDS.video.happywanPrime,
  'happywan-fast': PREFERRED_MODEL_IDS.video.happywanPrime,
  'happywan-1.0-prime': PREFERRED_MODEL_IDS.video.happywanPrime,
  'happywan-uncensored': PREFERRED_MODEL_IDS.video.happywanUncensored,
  'happy-wan-uncensored': PREFERRED_MODEL_IDS.video.happywanUncensored,
  'happywan-1.0-uncensored': PREFERRED_MODEL_IDS.video.happywanUncensored,
  'happywan-spicy': PREFERRED_MODEL_IDS.video.happywanUncensored,
  'happywan-video-uncensored': PREFERRED_MODEL_IDS.video.happywanUncensored,
  'happywan-standard-uncensored': PREFERRED_MODEL_IDS.video.happywanUncensored,
  'happywan-prime-uncensored': PREFERRED_MODEL_IDS.video.happywanPrimeUncensored,
  'happy-wan-prime-uncensored': PREFERRED_MODEL_IDS.video.happywanPrimeUncensored,
  'happywan-fast-uncensored': PREFERRED_MODEL_IDS.video.happywanPrimeUncensored,
  'happywan-turbo-uncensored': PREFERRED_MODEL_IDS.video.happywanPrimeUncensored,
  'happywan-1.0-prime-uncensored': PREFERRED_MODEL_IDS.video.happywanPrimeUncensored,
  'happywan-prime-spicy': PREFERRED_MODEL_IDS.video.happywanPrimeUncensored,
  pixverse: PREFERRED_MODEL_IDS.video.pixverseV7,
  'pixverse-v7': PREFERRED_MODEL_IDS.video.pixverseV7,
  'pixverse-7': PREFERRED_MODEL_IDS.video.pixverseV7,
  pixverse7: PREFERRED_MODEL_IDS.video.pixverseV7,
  'pixverse-video': PREFERRED_MODEL_IDS.video.pixverseV7
};

const SOUND_TO_VIDEO_MODEL_SELECTORS: Record<string, string> = {
  'wan-s2v': PREFERRED_MODEL_IDS.video.s2v,
  'seedance2-mini': PREFERRED_MODEL_IDS.video.seedanceIa2v,
  'seedance2-mini-uncensored': PREFERRED_MODEL_IDS.video.seedanceMiniUncensoredIa2v,
  // legacy alias: Seedance 2.0 Fast was retired 2026-08; Mini replaced it
  'seedance2-fast': PREFERRED_MODEL_IDS.video.seedanceIa2v,
  'seedance2-5': PREFERRED_MODEL_IDS.video.seedance25Ia2v,
  'seedance2-5-flash': PREFERRED_MODEL_IDS.video.seedance25FlashIa2v,
  'seedance2-5-flash-uncensored': PREFERRED_MODEL_IDS.video.seedance25FlashUncensoredIa2v,
  'seedance2-5-uncensored': PREFERRED_MODEL_IDS.video.seedance25UncensoredIa2v,
  'seedance2-6': PREFERRED_MODEL_IDS.video.seedance26Ia2v,
  'seedance2-6-flash': PREFERRED_MODEL_IDS.video.seedance26FlashIa2v,
  'seedance2-6-flash-uncensored': PREFERRED_MODEL_IDS.video.seedance26FlashUncensoredIa2v,
  'seedance2-6-uncensored': PREFERRED_MODEL_IDS.video.seedance26UncensoredIa2v,
  seedance2: PREFERRED_MODEL_IDS.video.seedanceIa2v,
  'ltx25-ia2v': PREFERRED_MODEL_IDS.video.ltx25Ia2vDistilled,
  'ltx25-a2v': PREFERRED_MODEL_IDS.video.ltx25A2vDistilled,
  'ltx23-ia2v': PREFERRED_MODEL_IDS.video.ia2v,
  'ltx23-a2v': PREFERRED_MODEL_IDS.video.a2v,
  // MiniMax H3 FastH3 audio guide. These live here rather than with the image
  // selectors because only the audio-bearing tool can supply the required
  // referenceAudio. The two-stage selectors mirror the FastH3 two-stage naming.
  'minimax-h3-fasth3-ia2v-turbo': PREFERRED_MODEL_IDS.video.minimaxH3FastH3TurboIa2v,
  'minimax-h3-fasth3-flfa2v-turbo': PREFERRED_MODEL_IDS.video.minimaxH3FastH3TurboFlfa2v,
  'minimax-h3-fasth3-a2v-turbo': PREFERRED_MODEL_IDS.video.minimaxH3FastH3TurboA2v,
  'minimax-h3-fasth3-ia2v-turbo-2stage': PREFERRED_MODEL_IDS.video.minimaxH3FastH3TwoStageIa2v,
  'minimax-h3-fasth3-flfa2v-turbo-2stage': PREFERRED_MODEL_IDS.video.minimaxH3FastH3TwoStageFlfa2v,
  'minimax-h3-fasth3-a2v-turbo-2stage': PREFERRED_MODEL_IDS.video.minimaxH3FastH3TwoStageA2v,
  wan3: PREFERRED_MODEL_IDS.video.wan3,
  'wan3.0': PREFERRED_MODEL_IDS.video.wan3,
  'wan3-video': PREFERRED_MODEL_IDS.video.wan3,
  happywan: PREFERRED_MODEL_IDS.video.happywan,
  'happy-wan': PREFERRED_MODEL_IDS.video.happywan,
  'happywan-1.0': PREFERRED_MODEL_IDS.video.happywan,
  'happywan-video': PREFERRED_MODEL_IDS.video.happywan,
  'happywan-standard': PREFERRED_MODEL_IDS.video.happywan,
  'happywan-prime': PREFERRED_MODEL_IDS.video.happywanPrime,
  'happy-wan-prime': PREFERRED_MODEL_IDS.video.happywanPrime,
  'happywan-fast': PREFERRED_MODEL_IDS.video.happywanPrime,
  'happywan-1.0-prime': PREFERRED_MODEL_IDS.video.happywanPrime,
  'happywan-uncensored': PREFERRED_MODEL_IDS.video.happywanUncensored,
  'happy-wan-uncensored': PREFERRED_MODEL_IDS.video.happywanUncensored,
  'happywan-1.0-uncensored': PREFERRED_MODEL_IDS.video.happywanUncensored,
  'happywan-spicy': PREFERRED_MODEL_IDS.video.happywanUncensored,
  'happywan-video-uncensored': PREFERRED_MODEL_IDS.video.happywanUncensored,
  'happywan-standard-uncensored': PREFERRED_MODEL_IDS.video.happywanUncensored,
  'happywan-prime-uncensored': PREFERRED_MODEL_IDS.video.happywanPrimeUncensored,
  'happy-wan-prime-uncensored': PREFERRED_MODEL_IDS.video.happywanPrimeUncensored,
  'happywan-fast-uncensored': PREFERRED_MODEL_IDS.video.happywanPrimeUncensored,
  'happywan-turbo-uncensored': PREFERRED_MODEL_IDS.video.happywanPrimeUncensored,
  'happywan-1.0-prime-uncensored': PREFERRED_MODEL_IDS.video.happywanPrimeUncensored,
  'happywan-prime-spicy': PREFERRED_MODEL_IDS.video.happywanPrimeUncensored,
  pixverse: PREFERRED_MODEL_IDS.video.pixverseV7,
  'pixverse-v7': PREFERRED_MODEL_IDS.video.pixverseV7,
  'pixverse-7': PREFERRED_MODEL_IDS.video.pixverseV7,
  pixverse7: PREFERRED_MODEL_IDS.video.pixverseV7,
  'pixverse-video': PREFERRED_MODEL_IDS.video.pixverseV7
};

export function clampVariationCount(value: unknown, fallback = 1): number {
  const count = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.max(1, Math.min(16, Math.round(count)));
}

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter(isNonEmptyString);
}

export function asFiniteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

export function asBooleanValue(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

export function normalizeTimeSignature(value: unknown): string | undefined {
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(Math.round(value));
  }
  return undefined;
}

export function normalizeVideoControlMode(value: unknown): VideoControlMode {
  switch (value) {
    case 'animate-replace':
    case 'seedance-v2v':
    case 'canny':
    case 'pose':
    case 'depth':
    case 'detailer':
    case 'outpaint':
    case 'inpaint':
      return value;
    default:
      return 'animate-move';
  }
}

export function getHostedVariationCount(
  args: Record<string, unknown>,
  fallback: unknown = 1
): number {
  if (args.numberOfVariations !== undefined) {
    return clampVariationCount(args.numberOfVariations);
  }
  return clampVariationCount(fallback, 1);
}

export function resolveHostedToolModelSelector(
  toolName: string,
  args: Record<string, unknown>
): string | undefined {
  if (!args || typeof args !== 'object' || Array.isArray(args)) {
    return undefined;
  }

  const usesVideoModel =
    toolName === 'generate_video' ||
    toolName === 'animate_photo' ||
    toolName === 'sound_to_video' ||
    toolName === 'video_to_video';
  const requestedModelValue = usesVideoModel ? args.videoModel : args.model;
  const requestedModel = isNonEmptyString(requestedModelValue) ? requestedModelValue : undefined;
  if (!requestedModel) {
    return undefined;
  }
  if (usesVideoModel && normalizeSelectorKey(requestedModel).startsWith('happyhorse')) {
    throw new Error('HappyHorse has been retired. Select an available video model.');
  }
  let selectors: Record<string, string> | null = null;
  switch (toolName) {
    case 'decompose_image':
      return normalizeSelectorKey(requestedModel) === 'ming-image-design-layer'
        ? MING_LAYER_MODEL_ID
        : requestedModel;
    case 'generate_image':
      selectors = IMAGE_MODEL_SELECTORS;
      break;
    case 'edit_image':
      selectors = EDIT_IMAGE_MODEL_SELECTORS;
      break;
    case 'generate_video':
      selectors =
        Array.isArray(args.referenceImageIndices) && args.referenceImageIndices.length > 0
          ? IMAGE_VIDEO_MODEL_SELECTORS
          : TEXT_VIDEO_MODEL_SELECTORS;
      break;
    case 'animate_photo':
      selectors = IMAGE_VIDEO_MODEL_SELECTORS;
      break;
    case 'sound_to_video':
      selectors = SOUND_TO_VIDEO_MODEL_SELECTORS;
      break;
    case 'video_to_video':
      selectors = VIDEO_TO_VIDEO_MODEL_SELECTORS;
      break;
    default:
      return requestedModel;
  }

  const resolvedModel =
    selectors[requestedModel] ?? selectors[normalizeSelectorKey(requestedModel)] ?? requestedModel;
  if (
    toolName === 'video_to_video' &&
    !getCompatibleVideoWorkflows(resolvedModel).includes('v2v')
  ) {
    return undefined;
  }
  return resolvedModel;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function safeJsonStringify(value: unknown): string | null {
  const seen = new WeakSet<object>();
  try {
    return JSON.stringify(value, (_key, nestedValue: unknown) => {
      if (typeof nestedValue === 'function') {
        return `[Function ${(nestedValue as { name?: string }).name || 'anonymous'}]`;
      }
      if (isObject(nestedValue)) {
        if (seen.has(nestedValue)) {
          return '[Circular]';
        }
        seen.add(nestedValue);
      }
      return nestedValue;
    });
  } catch {
    return null;
  }
}

export function serializeUnknownError(error: unknown, fallback = 'Unknown error'): string {
  if (error instanceof Error) {
    return nonEmptyString(error.message) ?? error.name ?? fallback;
  }

  const directString = nonEmptyString(error);
  if (directString) {
    return directString;
  }

  if (!isObject(error)) {
    return String(error ?? fallback);
  }

  for (const key of ['message', 'errorMessage', 'reason', 'description']) {
    const message = nonEmptyString(error[key]);
    if (message) return message;
  }

  const nestedError = error.error;
  if (nestedError !== undefined && nestedError !== error) {
    const nestedMessage = serializeUnknownError(nestedError, '');
    if (nestedMessage) return nestedMessage;
  }

  const nestedCause = error.cause;
  if (nestedCause !== undefined && nestedCause !== error) {
    const nestedMessage = serializeUnknownError(nestedCause, '');
    if (nestedMessage) return nestedMessage;
  }

  return safeJsonStringify(error) ?? fallback;
}

export function isEditImageModel(modelId: string): boolean {
  return (
    modelId === PREFERRED_MODEL_IDS.image.gptImage2 ||
    modelId === PREFERRED_MODEL_IDS.image.gptImage25Sunburst ||
    modelId === PREFERRED_MODEL_IDS.image.gptImage25Flare ||
    modelId === MING_IMAGE_DESIGN_MODEL_ID ||
    isSeedreamModel(modelId) ||
    isQwenImageEditModel(modelId) ||
    isKrea2EditModel(modelId) ||
    isFlux3ImageKleinModel(modelId)
  );
}

const SEEDANCE_CANONICAL_WORKFLOWS: VideoWorkflow[] = ['t2v', 'i2v', 'ia2v', 'v2v'];

/**
 * Seedance 2.5 (and Seedance 2.5 Uncensored) adds first-and-last-frame
 * conditioning and a true multimodal reference-to-video mode on top of the 2.0
 * workflow set.
 */
const SEEDANCE_2_5_WORKFLOWS: VideoWorkflow[] = ['t2v', 'i2v', 'flf2v', 'r2v', 'ia2v', 'v2v'];
const WAN3_WORKFLOWS: VideoWorkflow[] = ['t2v', 'i2v', 'flf2v', 'r2v', 'a2v', 'ia2v'];
const HAPPYWAN_WORKFLOWS: VideoWorkflow[] = ['t2v', 'i2v', 'flf2v', 'r2v', 'a2v', 'ia2v', 'v2v'];
// PixVerse V7 supports T2V, single-image I2V, and Fusion R2V (images/videos/audio,
// including audio-only), with no end-frame / FLF mode.
const PIXVERSE_WORKFLOWS: VideoWorkflow[] = ['t2v', 'i2v', 'r2v', 'a2v', 'ia2v', 'v2v'];

function getCompatibleVideoWorkflows(modelId: string): VideoWorkflow[] {
  if (isHappywanModel(modelId)) {
    return HAPPYWAN_WORKFLOWS;
  }
  if (isPixverseModel(modelId)) {
    return PIXVERSE_WORKFLOWS;
  }
  if (isWan3Model(modelId)) {
    return WAN3_WORKFLOWS;
  }
  if (isSeedance25Model(modelId) || isSeedance26Model(modelId)) {
    return SEEDANCE_2_5_WORKFLOWS;
  }
  // models/list still reports the retired seedance-2-0-fast id for analytics; classify it like Mini.
  // Seedance 2.0 Mini Uncensored is Mini under its own id.
  if (
    modelId === 'seedance-2-0' ||
    modelId === 'seedance-2-0-mini' ||
    modelId === 'seedance-2-0-mini-uncensored' ||
    modelId === 'seedance-2-0-fast'
  ) {
    return SEEDANCE_CANONICAL_WORKFLOWS;
  }
  const workflow = getVideoWorkflowType(modelId);
  return workflow ? [workflow] : [];
}

export function filterVideoModelsByWorkflow(
  availableModels: Array<{ id: string; media?: string }>,
  workflows: VideoWorkflow[]
): string[] {
  return availableModels
    .filter((model) => model.media === 'video')
    .filter((model) => {
      const compatibleWorkflows = getCompatibleVideoWorkflows(model.id);
      return compatibleWorkflows.some((workflow) => workflows.includes(workflow));
    })
    .map((model) => model.id);
}

export function getVideoDefaults(modelId: string): { width: number; height: number; fps: number } {
  const workflow = getVideoWorkflowType(modelId);
  const isLtx2 = isLtx2Model(modelId);
  const isSeedance = isSeedanceModel(modelId);
  const isHappyhorse = isHappyhorseModel(modelId);

  if (isHappywanModel(modelId)) {
    return { width: 1920, height: 1080, fps: 24 };
  }

  if (isPixverseModel(modelId)) {
    return { width: 1280, height: 720, fps: 24 };
  }

  if (isWan3Model(modelId)) {
    return { width: 1920, height: 1080, fps: 30 };
  }

  if (isMinimaxH3Model(modelId)) {
    if (modelId === PREFERRED_MODEL_IDS.video.minimaxH3TurboR2v) {
      return { width: 960, height: 544, fps: 24 };
    }
    return { width: 1344, height: 768, fps: 24 };
  }

  if (workflow === 's2v' || workflow === 'animate-move' || workflow === 'animate-replace') {
    return { width: 832, height: 480, fps: 16 };
  }
  // Flash, Mini, Mini Uncensored, the retired Fast id, and Seedance 2.6 family
  // default to 720p. Seedance 2.0 and 2.5 default to 1080p.
  if (
    isSeedance26Model(modelId) ||
    modelId === 'seedance-2-5-flash' ||
    modelId === 'seedance-2-5-flash-uncensored' ||
    modelId === 'seedance-2-0-mini' ||
    modelId === 'seedance-2-0-mini-uncensored' ||
    modelId === 'seedance-2-0-fast'
  ) {
    return { width: 1280, height: 720, fps: 24 };
  }
  if (isSeedance || isHappyhorse) {
    return { width: 1920, height: 1080, fps: 24 };
  }
  if (isLtx2) {
    return { width: 1920, height: 1088, fps: 24 };
  }
  return { width: 848, height: 480, fps: 16 };
}

function workerCount(model: BackboneAvailableModel): number {
  return typeof model.workerCount === 'number' && Number.isFinite(model.workerCount)
    ? model.workerCount
    : 0;
}

export function selectBackboneModel(
  models: BackboneAvailableModel[],
  options: SelectBackboneModelInput
): SelectedBackboneModel {
  const byMedia = models.filter((model) => model.media === options.mediaType);
  if (byMedia.length === 0) {
    throw new Error(`No ${options.mediaType} models currently available on the network`);
  }

  const compatible = byMedia.filter((model) => {
    if (options.filter && !options.filter(model.id)) {
      return false;
    }
    if (options.workflows) {
      const compatibleWorkflows = getCompatibleVideoWorkflows(model.id);
      return compatibleWorkflows.some((workflow) => options.workflows?.includes(workflow));
    }
    return true;
  });

  if (options.requestedModel) {
    const requested = compatible.find((model) => model.id === options.requestedModel);
    if (requested) {
      return {
        modelId: requested.id,
        model: requested,
        selectedBy: 'requestedModel'
      };
    }
  }

  if (compatible.length === 0) {
    if (options.workflows) {
      throw new Error(
        `No compatible ${options.mediaType} models available for workflows: ${options.workflows.join(', ')}`
      );
    }
    throw new Error(`No compatible ${options.mediaType} models currently available on the network`);
  }

  if (options.preferredModelIds) {
    for (const preferredId of options.preferredModelIds) {
      const preferred = compatible
        .filter((model) => model.id === preferredId)
        .sort((a, b) => workerCount(b) - workerCount(a))[0];
      if (preferred) {
        return {
          modelId: preferred.id,
          model: preferred,
          selectedBy: 'preferredModel'
        };
      }
    }
  }

  const selected = [...compatible].sort((a, b) => workerCount(b) - workerCount(a))[0];
  return {
    modelId: selected.id,
    model: selected,
    selectedBy: 'workerCount'
  };
}
