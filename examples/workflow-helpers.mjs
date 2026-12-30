/**
 * Shared Helper Functions for Workflow Scripts
 *
 * This module provides common interactive prompts and model configurations
 * for all workflow example scripts.
 */

import * as readline from 'node:readline';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';
import imageSize from 'image-size';
import sharp from 'sharp';
import { SogniClient } from '../dist/index.js';
import { exampleAppId } from './app-id.mjs';

const EXAMPLES_DIR = path.dirname(fileURLToPath(import.meta.url));

export function defaultExamplesOutputDir(...segments) {
  const outputPath = path.join(EXAMPLES_DIR, 'output', ...segments);
  const relativePath = path.relative(process.cwd(), outputPath);
  return relativePath || '.';
}

export const BILLING_MODES = ['auto', 'subscription', 'tokens'];

export function normalizeBillingMode(value = 'auto') {
  const normalized = String(value || 'auto')
    .trim()
    .toLowerCase();
  if (BILLING_MODES.includes(normalized)) {
    return normalized;
  }
  throw new Error(`Invalid billing mode "${value}". Use auto, subscription, or tokens.`);
}

export function defaultBillingMode() {
  return normalizeBillingMode(process.env.SOGNI_BILLING_MODE || 'auto');
}

export function parseBillingModeArg(args, index, options) {
  const arg = args[index];
  if ((arg === '--billing-mode' || arg === '--billing') && args[index + 1]) {
    options.billingMode = normalizeBillingMode(args[index + 1]);
    return index + 1;
  }
  if (arg === '--subscription') {
    options.billingMode = 'subscription';
    return index;
  }
  if (arg === '--tokens') {
    options.billingMode = 'tokens';
    return index;
  }
  return null;
}

export function billingModeHelpText(indent = '  ') {
  return [
    `${indent}--billing-mode <mode>  Billing mode: auto, subscription, or tokens (default: SOGNI_BILLING_MODE or auto)`,
    `${indent}--subscription         Shortcut for --billing-mode subscription`,
    `${indent}--tokens               Shortcut for --billing-mode tokens`
  ].join('\n');
}

export function billingModeLabel(billingMode) {
  if (billingMode === 'subscription') return 'subscription required';
  if (billingMode === 'tokens') return 'tokens only';
  return 'auto';
}

export function shouldCheckTokenBalance(billingMode) {
  return billingMode !== 'subscription';
}

// ============================================
// Video Model FPS/Frame Calculation Helpers
// ============================================

/**
 * Check if a model ID is a WAN 2.2 video model.
 *
 * WAN 2.2 models always generate video at 16fps internally.
 * The fps parameter (16 or 32) only controls post-render frame interpolation:
 * - fps=16: No interpolation, output matches generation
 * - fps=32: Frames are doubled via interpolation after generation
 *
 * Therefore, frame count should always be calculated as: duration * 16 + 1
 *
 * @param {string} modelId - The model ID to check
 * @returns {boolean} True if this is a WAN model
 */
export function isWanModel(modelId) {
  return modelId?.startsWith('wan_') || false;
}

/**
 * Check if a model ID is an LTX-2/LTX-2.3 video model.
 *
 * LTX 2.x models generate video at the actual specified FPS (1-60 fps range).
 * There is no post-render interpolation - fps directly affects generation.
 *
 * Frame count should be calculated as: duration * fps + 1
 * Additionally, LTX 2.x has a frame step constraint where frames must follow
 * the pattern: 1 + n*8 (i.e., 1, 9, 17, 25, 33, 41, ...)
 *
 * Note: `ltx2-` prefix is kept for backwards compatibility (server translates
 * ltx2- model IDs to ltx23- equivalents).
 *
 * @param {string} modelId - The model ID to check
 * @returns {boolean} True if this is an LTX 2.x model
 */
export function isLtx2Model(modelId) {
  return (
    modelId?.startsWith('ltx2-') ||
    modelId?.startsWith('ltx23-') ||
    modelId?.startsWith('ltx25-') ||
    false
  );
}

/**
 * Check if a model ID is a MiniMax H3 video model.
 *
 * H3 generates video and 32kHz stereo audio jointly at a fixed 24fps.
 * Frame counts sit on the 124 + n*17 grid (124-362 frames, 5.167s-15.083s),
 * with no `+1` term, so the generic duration * fps + 1 formula is wrong here.
 *
 * @param {string} modelId - The model ID to check
 * @returns {boolean} True if this is a MiniMax H3 model
 */
export function isMinimaxH3Model(modelId) {
  return modelId?.startsWith('minimax-h3') || false;
}

/**
 * Check if a model ID is a HappyWan or HappyWan Prime video model (including
 * the uncensored variants).
 *
 * `happywan`, `happywan-prime`, `happywan-uncensored`, and
 * `happywan-prime-uncensored` generate at fixed 24fps for 2-45 seconds in 480p,
 * 720p, or 1080p with native audio, MP4/MOV output, and last-frame export.
 *
 * @param {string} modelId - The model ID to check
 * @returns {boolean} True if this is a HappyWan model
 */
export function isHappywanModel(modelId) {
  return (
    modelId === 'happywan' ||
    modelId === 'happywan-prime' ||
    modelId === 'happywan-uncensored' ||
    modelId === 'happywan-prime-uncensored'
  );
}

/**
 * LTX-2.3 frame step constraint.
 * Valid frame counts follow the pattern: 1 + n*8 (i.e., 1, 9, 17, 25, 33, ...)
 */
export const LTX2_FRAME_STEP = 8;

/**
 * MiniMax H3 sampling grid: fixed 24fps, frames = 124 + n*17, 124-362.
 */
export const MINIMAX_H3_FPS = 24;
export const MINIMAX_H3_FRAME_STEP = 17;
export const MINIMAX_H3_BASE_FRAMES = 124;
export const MINIMAX_H3_MIN_FRAMES = 124;
export const MINIMAX_H3_MAX_FRAMES = 362;
export const MINIMAX_H3_MIN_DURATION = MINIMAX_H3_MIN_FRAMES / MINIMAX_H3_FPS;
export const MINIMAX_H3_MAX_DURATION = MINIMAX_H3_MAX_FRAMES / MINIMAX_H3_FPS;
export const MINIMAX_H3_LIGHTX2V_BALANCED_SOURCE_URL =
  'https://huggingface.co/lightx2v/Minimax-h3-Turbo/tree/f3d9da6dac47dcb985684ca150f02893f619a171';
export const MINIMAX_H3_LARRY_BALANCED_SOURCE_URL =
  'https://huggingface.co/larryvrh/MiniMax-H3-Turbo-Lora/tree/7b7ac96b0616100db75ea285090210c3ddf37c04';

/**
 * MiniMax H3 Ref2VA (r2v) reference ceilings: up to 9 reference images, 3
 * reference videos (24fps, 2-15s each), and 3 reference audio clips, with at
 * most 12 reference files in total.
 */
export const MINIMAX_H3_MAX_REFERENCE_IMAGES = 9;
export const MINIMAX_H3_MAX_REFERENCE_VIDEOS = 3;
export const MINIMAX_H3_MAX_REFERENCE_AUDIOS = 3;
export const MINIMAX_H3_MAX_REFERENCE_FILES = 12;

/**
 * Snap a frame count onto the MiniMax H3 grid and clamp it to the trained range.
 *
 * @param {number} requestedFrames - Raw frame count
 * @returns {number} A valid H3 frame count
 */
export function snapMinimaxH3Frames(requestedFrames) {
  const steps = Math.round((requestedFrames - MINIMAX_H3_BASE_FRAMES) / MINIMAX_H3_FRAME_STEP);
  const frames = MINIMAX_H3_BASE_FRAMES + steps * MINIMAX_H3_FRAME_STEP;
  return Math.min(MINIMAX_H3_MAX_FRAMES, Math.max(MINIMAX_H3_MIN_FRAMES, frames));
}

/**
 * Calculate the frame count for a given duration and fps based on the video model.
 *
 * ## WAN 2.2 Models
 * - Always generate at 16fps internally, regardless of the fps parameter
 * - fps=32 is post-render interpolation that doubles frames
 * - Formula: duration * 16 + 1
 *
 * ## LTX-2.3 Models
 * - Generate at the actual specified FPS (no interpolation)
 * - Frame count must follow the pattern: 1 + n*8
 * - Formula: duration * fps + 1, snapped to frame step constraint
 *
 * ## MiniMax H3 Models
 * - Fixed 24fps; the fps argument is ignored
 * - Frame count must follow the pattern: 124 + n*17, clamped to 124-362
 * - Formula: duration * 24 snapped to that grid (note: no `+1` term)
 *
 * @param {string} modelId - The video model ID
 * @param {number} duration - Duration in seconds
 * @param {number} fps - Frames per second (only affects LTX-2.3 models)
 * @param {Object} options - Optional constraints
 * @param {number} options.minFrames - Minimum frame count
 * @param {number} options.maxFrames - Maximum frame count
 * @param {number} options.frameStep - Frame step for LTX-2.3 (default: 8)
 * @returns {number} The calculated frame count
 */
export function calculateVideoFrames(modelId, duration, fps, options = {}) {
  const { minFrames, maxFrames, frameStep = LTX2_FRAME_STEP, roundDown = false } = options;
  const snap = roundDown ? Math.floor : Math.round;
  let frames;

  if (isWanModel(modelId)) {
    // WAN 2.2: Always generates at 16fps, fps param is for post-render interpolation only
    // This is legacy behavior specific to WAN models
    frames = snap(duration * 16) + 1;
  } else if (isMinimaxH3Model(modelId)) {
    // MiniMax H3: fixed 24fps on the 124 + n*17 grid. Returned directly because
    // the caller's generic minFrames/maxFrames would fight the model's own grid.
    return snapMinimaxH3Frames(snap(duration * MINIMAX_H3_FPS));
  } else {
    // LTX-2.3 and future models: Generate at actual fps
    // This is the standard behavior going forward
    frames = snap(duration * fps) + 1;

    // LTX-2.3 specific: snap to frame step constraint (1 + n*frameStep)
    if (isLtx2Model(modelId) && frameStep > 1) {
      const n = snap((frames - 1) / frameStep);
      frames = n * frameStep + 1;
    }
  }

  // Apply min/max constraints if provided
  if (minFrames !== undefined) {
    frames = Math.max(minFrames, frames);
  }
  if (maxFrames !== undefined) {
    frames = Math.min(maxFrames, frames);
  }

  return frames;
}

/**
 * Get video duration using ffprobe
 * @param {string} videoPath - Path to the video file
 * @returns {Promise<number>} Duration in seconds
 */
export async function getVideoDuration(videoPath) {
  return new Promise((resolve) => {
    const command = `ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${videoPath}"`;
    exec(command, (error, stdout) => {
      if (error) {
        log('⚠️', 'Could not auto-detect video duration (install ffmpeg for auto-detection)');
        resolve(null); // Return null to fall back to manual duration input
      } else {
        const duration = parseFloat(stdout.trim());
        resolve(isNaN(duration) ? null : duration);
      }
    });
  });
}

/**
 * Get video dimensions using ffprobe
 * @param {string} videoPath - Path to the video file
 * @returns {Promise<{width: number, height: number}|null>} Video dimensions or null if detection fails
 */
export async function getVideoDimensions(videoPath) {
  return new Promise((resolve) => {
    const command = `ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=s=x:p=0 "${videoPath}"`;
    exec(command, (error, stdout) => {
      if (error) {
        resolve(null); // Return null to fall back to defaults
      } else {
        const parts = stdout.trim().split('x');
        if (parts.length === 2) {
          const width = parseInt(parts[0], 10);
          const height = parseInt(parts[1], 10);
          if (!isNaN(width) && !isNaN(height) && width > 0 && height > 0) {
            resolve({ width, height });
            return;
          }
        }
        resolve(null);
      }
    });
  });
}

/**
 * Get video FPS using ffprobe
 * @param {string} videoPath - Path to the video file
 * @returns {Promise<number|null>} FPS rounded to nearest integer, or null if detection fails
 */
export async function getVideoFps(videoPath) {
  return new Promise((resolve) => {
    // Use r_frame_rate which gives the real frame rate as a fraction (e.g., "30000/1001" for 29.97)
    const command = `ffprobe -v error -select_streams v:0 -show_entries stream=r_frame_rate -of default=noprint_wrappers=1:nokey=1 "${videoPath}"`;
    exec(command, (error, stdout) => {
      if (error) {
        resolve(null);
      } else {
        const output = stdout.trim();
        // Handle fractional format like "30000/1001" or "25/1"
        if (output.includes('/')) {
          const [num, denom] = output.split('/').map(Number);
          if (!isNaN(num) && !isNaN(denom) && denom > 0) {
            const fps = Math.round(num / denom);
            resolve(fps > 0 ? fps : null);
            return;
          }
        } else {
          // Handle decimal format
          const fps = Math.round(parseFloat(output));
          if (!isNaN(fps) && fps > 0) {
            resolve(fps);
            return;
          }
        }
        resolve(null);
      }
    });
  });
}

// ============================================
// Model Configurations
// ============================================

/**
 * Model configurations for all supported workflows.
 * Each model has a display name, internal ID, and workflow-specific settings.
 */
function makeLtx25VideoConfig(workflow, variant) {
  const isDistilled = variant === 'distilled';
  const usesImage = workflow === 'i2v' || workflow === 'ia2v';
  const usesStrength = usesImage || workflow === 'v2v';
  const workflowLabel = workflow.toUpperCase();
  return {
    id: `ltx25-22b-int8_${workflow}_${variant}`,
    name: `LTX-2.5 22B INT8 ${workflowLabel} ${isDistilled ? 'Distilled' : 'Dev + Speed LoRA'}`,
    description: isDistilled
      ? `Official direct distilled checkpoint, fixed 8-step ${workflowLabel} with native audio`
      : `Official Dev checkpoint with required distilled Speed LoRA stage-2 refinement, 30-step ${workflowLabel} with native audio`,
    workflowType: workflow,
    defaultWidth: 1920,
    defaultHeight: 1088,
    minWidth: 640,
    maxWidth: 3840,
    minHeight: 640,
    maxHeight: 3840,
    dimensionStep: 64,
    defaultSteps: isDistilled ? 8 : 30,
    minSteps: isDistilled ? 8 : 15,
    maxSteps: isDistilled ? 8 : 50,
    defaultGuidance: isDistilled ? 1.0 : 3.0,
    minGuidance: isDistilled ? 1.0 : 2.0,
    maxGuidance: isDistilled ? 2.0 : 7.0,
    ...(usesStrength
      ? { defaultStrength: workflow === 'v2v' ? 0.85 : 0.7, minStrength: 0.3, maxStrength: 1.0 }
      : {}),
    defaultComfySampler: 'euler_ancestral',
    allowedComfySamplers: [
      'euler',
      'euler_ancestral',
      'euler_ancestral_cfg_pp',
      'dpmpp_2m',
      'dpmpp_2m_sde',
      'dpmpp_3m_sde',
      'ddim',
      'uni_pc',
      'lcm'
    ],
    defaultComfyScheduler: 'manual_sigmas',
    allowedComfySchedulers: [],
    minFrames: 25,
    maxFrames: 505,
    defaultFrames: 97,
    frameStep: 8,
    defaultFps: 24,
    minFps: 1,
    maxFps: 60,
    isLightning: isDistilled,
    isComfyModel: true,
    hasAudio: true,
    ...(workflow === 'ia2v' ? { requiresReferenceImage: true } : {}),
    ...(workflow === 'a2v' ? { requiresReferenceImage: false } : {}),
    ...(workflow === 'v2v'
      ? { requiresReferenceImage: false, supportsControlNet: true }
      : {})
  };
}

function createMinimaxH3BalancedModel(workflow) {
  const isReference = workflow === 'r2v';
  const workflowLabel = workflow.toUpperCase();
  const id = isReference
    ? 'minimax-h3-ref2va-fp8_r2v_balanced'
    : `minimax-h3-fl2va-fp8_${workflow}_balanced`;
  const description = isReference
    ? 'Eight-step Larry v4 step-600 EMA multi-reference video with jointly generated stereo audio; at least one image or video reference'
    : workflow === 't2v'
      ? 'Eight-step LightX2V text-to-video with jointly generated 32kHz stereo audio'
      : workflow === 'i2v'
        ? 'Eight-step LightX2V first-, last-, or first-and-last-frame video with jointly generated stereo audio'
        : 'Eight-step LightX2V first-and-last-frame video with jointly generated stereo audio; both anchors required';
  return {
    id,
    name: `MiniMax H3 ${isReference ? 'Ref2VA' : 'FL2VA'} FP8 Balanced ${workflowLabel}`,
    description,
    workflowType: workflow,
    defaultWidth: 1344,
    defaultHeight: 768,
    minWidth: 32,
    maxWidth: 1344,
    minHeight: 32,
    maxHeight: 1344,
    dimensionStep: 32,
    maxPixels: 1032192,
    defaultSteps: 8,
    minSteps: 8,
    maxSteps: 8,
    defaultGuidance: 1.0,
    minGuidance: 1.0,
    maxGuidance: 1.0,
    defaultComfySampler: 'euler',
    allowedComfySamplers: ['euler'],
    defaultComfyScheduler: 'simple',
    allowedComfySchedulers: ['simple'],
    minFrames: MINIMAX_H3_MIN_FRAMES,
    maxFrames: MINIMAX_H3_MAX_FRAMES,
    defaultFrames: MINIMAX_H3_BASE_FRAMES,
    frameStep: MINIMAX_H3_FRAME_STEP,
    frameBase: MINIMAX_H3_BASE_FRAMES,
    defaultFps: MINIMAX_H3_FPS,
    allowedFps: [MINIMAX_H3_FPS],
    minDuration: MINIMAX_H3_MIN_DURATION,
    maxDuration: MINIMAX_H3_MAX_DURATION,
    isLightning: true,
    isComfyModel: true,
    hasAudio: true,
    supportsNegativePrompt: false,
    acceleration: isReference ? 'larry-v4-step600-ema' : 'lightx2v-v1.0-8step-768p',
    accelerationSourceUrl: isReference
      ? MINIMAX_H3_LARRY_BALANCED_SOURCE_URL
      : MINIMAX_H3_LIGHTX2V_BALANCED_SOURCE_URL,
    ...(workflow === 'flf2v'
      ? { requiresReferenceImage: true, requiresReferenceImageEnd: true }
      : {}),
    ...(workflow === 'i2v' ? { requiresReferenceImage: false } : {}),
    ...(isReference
      ? {
          requiresVisualReference: true,
          maxReferenceImages: MINIMAX_H3_MAX_REFERENCE_IMAGES,
          maxReferenceVideos: MINIMAX_H3_MAX_REFERENCE_VIDEOS,
          maxReferenceAudios: MINIMAX_H3_MAX_REFERENCE_AUDIOS,
          maxReferenceFiles: MINIMAX_H3_MAX_REFERENCE_FILES
        }
      : {})
  };
}

const MINIMAX_H3_FASTH3_DESCRIPTIONS = {
  t2v: 'FastVideo VSA four-step text-to-video with jointly generated 32kHz stereo audio',
  i2v: 'FastVideo VSA four-step first-, last-, or first-and-last-frame video with jointly generated stereo audio',
  flf2v:
    'FastVideo VSA four-step first-and-last-frame video with jointly generated stereo audio; both anchors required',
  ia2v: 'FastVideo VSA four-step first-frame video driven by your uploaded audio, which the output keeps; no LoRAs',
  flfa2v:
    'FastVideo VSA four-step first-and-last-frame video driven by your uploaded audio, which the output keeps; no LoRAs',
  a2v: 'FastVideo VSA four-step video from your prompt and uploaded audio, which the output keeps; no LoRAs'
};

/**
 * MiniMax H3 two-stage reference-to-video example config: the Standard or
 * Balanced Ref2VA request on its own `_2stage` id, rendered on the half canvas
 * (384, 544 or 768 px short edge) and delivered at twice it.
 */
function createMinimaxH3R2vTwoStageModel(tier) {
  const balanced = tier === 'balanced';
  return {
    id: balanced ? 'minimax-h3-ref2va-fp8_r2v_balanced_2stage' : 'minimax-h3-ref2va-fp8_r2v_2stage',
    name: `MiniMax H3 Ref2VA FP8 ${balanced ? 'Balanced ' : ''}Two-Stage R2V`,
    description: `${balanced ? 'Eight-step Larry v4' : 'Twenty-step'} multi-reference video with jointly generated stereo audio, delivered at twice the canvas; at least one image or video reference`,
    workflowType: 'r2v',
    defaultWidth: 1344,
    defaultHeight: 768,
    minWidth: 32,
    maxWidth: 1344,
    minHeight: 32,
    maxHeight: 1344,
    dimensionStep: 32,
    maxPixels: 1032192,
    defaultSteps: balanced ? 8 : 20,
    minSteps: balanced ? 8 : 20,
    maxSteps: balanced ? 8 : 20,
    defaultGuidance: 1.0,
    minGuidance: 1.0,
    maxGuidance: 1.0,
    defaultComfySampler: balanced ? 'euler' : 'res_multistep',
    allowedComfySamplers: [balanced ? 'euler' : 'res_multistep'],
    defaultComfyScheduler: 'simple',
    allowedComfySchedulers: ['simple'],
    minFrames: MINIMAX_H3_MIN_FRAMES,
    maxFrames: MINIMAX_H3_MAX_FRAMES,
    defaultFrames: MINIMAX_H3_BASE_FRAMES,
    frameStep: MINIMAX_H3_FRAME_STEP,
    frameBase: MINIMAX_H3_BASE_FRAMES,
    defaultFps: MINIMAX_H3_FPS,
    allowedFps: [MINIMAX_H3_FPS],
    minDuration: MINIMAX_H3_MIN_DURATION,
    maxDuration: MINIMAX_H3_MAX_DURATION,
    isLightning: balanced,
    isComfyModel: true,
    hasAudio: true,
    supportsNegativePrompt: false,
    requiresVisualReference: true,
    maxReferenceImages: MINIMAX_H3_MAX_REFERENCE_IMAGES,
    maxReferenceVideos: MINIMAX_H3_MAX_REFERENCE_VIDEOS,
    maxReferenceAudios: MINIMAX_H3_MAX_REFERENCE_AUDIOS,
    maxReferenceFiles: MINIMAX_H3_MAX_REFERENCE_FILES
  };
}

/**
 * MiniMax H3 FastH3 Reference example config: FastVideo's FastH3 Omni, the
 * FastH3 tier's own reference-to-video checkpoint. It runs 8 steps although its
 * id ends in `_turbo`. `twoStage` selects the `_turbo_2stage` id: the same
 * request, delivered at twice the canvas.
 */
function createMinimaxH3FastH3ReferenceModel({ twoStage = false } = {}) {
  return {
    id: `minimax-h3-fastvideo-omni-int8_r2v_turbo${twoStage ? '_2stage' : ''}`,
    name: `MiniMax H3 FastH3 ${twoStage ? 'Two-Stage ' : ''}Reference`,
    description: `FastH3 multi-reference video with jointly generated stereo audio${
      twoStage ? ', delivered at twice the canvas' : ''
    }; at least one image or video reference`,
    workflowType: 'r2v',
    defaultWidth: 1344,
    defaultHeight: 768,
    minWidth: 32,
    maxWidth: 1344,
    minHeight: 32,
    maxHeight: 1344,
    dimensionStep: 32,
    maxPixels: 1032192,
    defaultSteps: 8,
    minSteps: 8,
    maxSteps: 8,
    defaultGuidance: 1.0,
    minGuidance: 1.0,
    maxGuidance: 1.0,
    defaultComfySampler: 'euler',
    allowedComfySamplers: ['euler'],
    defaultComfyScheduler: 'simple',
    allowedComfySchedulers: ['simple'],
    minFrames: MINIMAX_H3_MIN_FRAMES,
    maxFrames: MINIMAX_H3_MAX_FRAMES,
    defaultFrames: MINIMAX_H3_BASE_FRAMES,
    frameStep: MINIMAX_H3_FRAME_STEP,
    frameBase: MINIMAX_H3_BASE_FRAMES,
    defaultFps: MINIMAX_H3_FPS,
    allowedFps: [MINIMAX_H3_FPS],
    minDuration: MINIMAX_H3_MIN_DURATION,
    maxDuration: MINIMAX_H3_MAX_DURATION,
    isLightning: true,
    isComfyModel: true,
    hasAudio: true,
    supportsNegativePrompt: false,
    requiresVisualReference: true,
    maxReferenceImages: MINIMAX_H3_MAX_REFERENCE_IMAGES,
    maxReferenceVideos: MINIMAX_H3_MAX_REFERENCE_VIDEOS,
    maxReferenceAudios: MINIMAX_H3_MAX_REFERENCE_AUDIOS,
    maxReferenceFiles: MINIMAX_H3_MAX_REFERENCE_FILES
  };
}

/**
 * MiniMax H3 Prism example config: an optional reference-to-video model for
 * mature themes, with its recipe fixed on the worker (8 Euler steps, no
 * scheduler or shift choice). One-stage example key (a `_2stage` model ID is
 * also available through `projects.create`). Subject to server authorization
 * and needs the Sensitive Content Filter off, so the example requires
 * --disable-safe-content-filter and a prompt of the creator's own.
 */
function createMinimaxH3PrismModel() {
  return {
    id: 'minimax-h3-prism-int8_r2v',
    name: 'MiniMax H3 Prism R2V',
    description:
      'Optional model for mature themes: eight-step multi-reference video with jointly generated stereo audio; at least one image or video reference; requires explicit safety-filter disablement',
    workflowType: 'r2v',
    defaultWidth: 1344,
    defaultHeight: 768,
    minWidth: 32,
    maxWidth: 1344,
    minHeight: 32,
    maxHeight: 1344,
    dimensionStep: 32,
    maxPixels: 1032192,
    defaultSteps: 8,
    minSteps: 8,
    maxSteps: 8,
    defaultGuidance: 1.0,
    minGuidance: 1.0,
    maxGuidance: 1.0,
    defaultComfySampler: 'euler',
    allowedComfySamplers: ['euler'],
    // The worker fixes the schedule; no scheduler is sent.
    defaultComfyScheduler: undefined,
    allowedComfySchedulers: [],
    minFrames: MINIMAX_H3_MIN_FRAMES,
    maxFrames: MINIMAX_H3_MAX_FRAMES,
    defaultFrames: MINIMAX_H3_BASE_FRAMES,
    frameStep: MINIMAX_H3_FRAME_STEP,
    frameBase: MINIMAX_H3_BASE_FRAMES,
    defaultFps: MINIMAX_H3_FPS,
    allowedFps: [MINIMAX_H3_FPS],
    minDuration: MINIMAX_H3_MIN_DURATION,
    maxDuration: MINIMAX_H3_MAX_DURATION,
    isLightning: true,
    isComfyModel: true,
    hasAudio: true,
    supportsNegativePrompt: false,
    requiresDisabledSafetyFilter: true,
    requiresVisualReference: true,
    maxReferenceImages: MINIMAX_H3_MAX_REFERENCE_IMAGES,
    maxReferenceVideos: MINIMAX_H3_MAX_REFERENCE_VIDEOS,
    maxReferenceAudios: MINIMAX_H3_MAX_REFERENCE_AUDIOS,
    maxReferenceFiles: MINIMAX_H3_MAX_REFERENCE_FILES
  };
}

/**
 * MiniMax H3 Singularity V3 example config: an optional reference-to-video
 * model for mature themes, with its recipe fixed on the worker (8 Euler steps,
 * no scheduler or shift choice). One-stage example key (a `_2stage` model ID is
 * also available through `projects.create`). Subject to server authorization
 * and needs the Sensitive Content Filter off, so the example requires
 * --disable-safe-content-filter and a prompt of the creator's own.
 */
function createMinimaxH3SingularityV3Model() {
  return {
    ...createMinimaxH3PrismModel(),
    id: 'minimax-h3-singularity-v3-int8_r2v',
    name: 'MiniMax H3 Singularity V3 R2V'
  };
}

/**
 * MiniMax H3 FastH3 Turbo example config. `twoStage` selects the matching
 * `_turbo_2stage` id: the same request, delivered at twice the canvas.
 */
function createMinimaxH3FastH3Model(workflow, { twoStage = false } = {}) {
  const workflowLabel = workflow.toUpperCase();
  const isAudioGuide = workflow === 'ia2v' || workflow === 'flfa2v' || workflow === 'a2v';
  return {
    id: `minimax-h3-fastvideo-int8_${workflow}_turbo${twoStage ? '_2stage' : ''}`,
    name: `MiniMax H3 FastH3 ${twoStage ? 'Two-Stage' : 'Turbo'} ${workflowLabel}`,
    description: twoStage
      ? `${MINIMAX_H3_FASTH3_DESCRIPTIONS[workflow]}; delivered at twice the canvas`
      : MINIMAX_H3_FASTH3_DESCRIPTIONS[workflow],
    workflowType: workflow,
    defaultWidth: 1344,
    defaultHeight: 768,
    minWidth: 32,
    maxWidth: 1344,
    minHeight: 32,
    maxHeight: 1344,
    dimensionStep: 32,
    maxPixels: 1032192,
    defaultSteps: 4,
    minSteps: 4,
    maxSteps: 4,
    defaultGuidance: 1.0,
    minGuidance: 1.0,
    maxGuidance: 1.0,
    defaultComfySampler: 'euler',
    allowedComfySamplers: ['euler'],
    defaultComfyScheduler: 'simple',
    allowedComfySchedulers: ['simple'],
    minFrames: MINIMAX_H3_MIN_FRAMES,
    maxFrames: MINIMAX_H3_MAX_FRAMES,
    defaultFrames: MINIMAX_H3_BASE_FRAMES,
    frameStep: MINIMAX_H3_FRAME_STEP,
    frameBase: MINIMAX_H3_BASE_FRAMES,
    defaultFps: MINIMAX_H3_FPS,
    allowedFps: [MINIMAX_H3_FPS],
    minDuration: MINIMAX_H3_MIN_DURATION,
    maxDuration: MINIMAX_H3_MAX_DURATION,
    isLightning: true,
    isComfyModel: true,
    hasAudio: true,
    supportsNegativePrompt: false,
    acceleration: 'fastvideo-vsa-4step',
    ...(workflow === 'flf2v' || workflow === 'flfa2v'
      ? { requiresReferenceImage: true, requiresReferenceImageEnd: true }
      : {}),
    ...(workflow === 'i2v' ? { requiresReferenceImage: false } : {}),
    ...(workflow === 'ia2v' ? { requiresReferenceImage: true } : {}),
    ...(workflow === 'a2v' ? { requiresReferenceImage: false } : {}),
    ...(isAudioGuide ? { requiresReferenceAudio: true, supportsLoras: false } : {})
  };
}

export const MODELS = {
  // Text-to-Image Models (ComfyUI worker)
  image: {
    'z-turbo': {
      id: 'z_image_turbo_bf16',
      name: 'Z-Image Turbo',
      description: 'Fast generation with good quality',
      defaultWidth: 1024,
      defaultHeight: 1024,
      maxWidth: 2048,
      maxHeight: 2048,
      minSteps: 4,
      maxSteps: 10,
      defaultSteps: 8,
      supportsGuidance: true,
      defaultGuidance: 1.0,
      minGuidance: 0.6,
      maxGuidance: 1.6,
      supportsDenoise: true,
      defaultDenoise: 0.7,
      supportsStartingImage: true,
      isComfyModel: true,
      defaultComfySampler: 'res_multistep',
      defaultComfyScheduler: 'simple'
    },
    'moss-image': {
      id: 'moss_image_sft_int8_convrot',
      name: 'MOSS-Image SFT',
      description: 'Full-step text-to-image with natural language, tags and JSON layouts',
      defaultWidth: 1024,
      defaultHeight: 1024,
      maxWidth: 2048,
      maxHeight: 2048,
      minSteps: 50,
      maxSteps: 100,
      defaultSteps: 50,
      supportsGuidance: true,
      defaultGuidance: 3,
      minGuidance: 3,
      maxGuidance: 6,
      supportsDenoise: false,
      supportsStartingImage: false,
      isComfyModel: true,
      defaultComfySampler: 'euler',
      defaultComfyScheduler: 'sgm_uniform'
    },
    'krea-2-turbo': {
      id: 'krea2_turbo_fp8_scaled',
      name: 'Krea 2 Turbo',
      description: 'Fast 8-step generation (distilled)',
      defaultWidth: 1024,
      defaultHeight: 1024,
      maxWidth: 2560,
      maxHeight: 2560,
      minSteps: 4,
      maxSteps: 12,
      defaultSteps: 8,
      supportsGuidance: true,
      defaultGuidance: 1.0,
      minGuidance: 0.6,
      maxGuidance: 1.6,
      supportsDenoise: true,
      defaultDenoise: 0.7,
      supportsStartingImage: true,
      isComfyModel: true,
      defaultComfySampler: 'euler',
      defaultComfyScheduler: 'simple'
    },
    'flux-3-klein': {
      id: 'flux3_image_klein_sd_int8_convrot',
      name: 'FLUX 3 Image Klein',
      description: 'Black Forest Labs distilled 16-step generation; write full scene captions',
      defaultWidth: 1024,
      defaultHeight: 1024,
      maxWidth: 4096,
      maxHeight: 4096,
      minSteps: 4,
      maxSteps: 16,
      defaultSteps: 16,
      supportsGuidance: false,
      supportsDenoise: true,
      defaultDenoise: 0.7,
      supportsStartingImage: true,
      isComfyModel: true,
      defaultComfySampler: 'euler',
      defaultComfyScheduler: 'simple'
    },
    'z-image': {
      id: 'z_image_bf16',
      name: 'Z-Image',
      description: 'High quality generation (20-50 steps)',
      defaultWidth: 1024,
      defaultHeight: 1024,
      maxWidth: 2048,
      maxHeight: 2048,
      minSteps: 20,
      maxSteps: 50,
      defaultSteps: 25,
      supportsGuidance: true,
      defaultGuidance: 4.0,
      minGuidance: 1.0,
      maxGuidance: 7.0,
      supportsDenoise: true,
      defaultDenoise: 0.7,
      supportsStartingImage: true,
      isComfyModel: true,
      defaultComfySampler: 'res_multistep',
      defaultComfyScheduler: 'simple'
    },
    'chroma-v46-flash': {
      id: 'chroma-v.46-flash_fp8',
      name: 'Chroma v.46 Flash',
      description: 'Fast high-quality generation',
      defaultWidth: 1024,
      defaultHeight: 1024,
      maxWidth: 2048,
      maxHeight: 2048,
      minSteps: 10,
      maxSteps: 20,
      defaultSteps: 10,
      supportsGuidance: true,
      defaultGuidance: 1.0,
      minGuidance: 1.0,
      maxGuidance: 2.5,
      supportsDenoise: true,
      defaultDenoise: 0.7,
      supportsStartingImage: true,
      defaultNegativePrompt:
        'malformation, bad anatomy, bad hands, missing fingers, cropped, low quality, bad quality, jpeg artifacts, watermark',
      isComfyModel: true,
      defaultComfySampler: 'euler',
      defaultComfyScheduler: 'simple'
    },
    'chroma-v48-detail-svd': {
      id: 'chroma-v48-detail-svd_fp8',
      name: 'Chroma v48 Detail SVD',
      description: 'High detail generation',
      defaultWidth: 1024,
      defaultHeight: 1024,
      maxWidth: 2048,
      maxHeight: 2048,
      minSteps: 20,
      maxSteps: 40,
      defaultSteps: 25,
      supportsGuidance: true,
      defaultGuidance: 5.0,
      minGuidance: 3.0,
      maxGuidance: 8.0,
      supportsDenoise: true,
      defaultDenoise: 0.7,
      supportsStartingImage: true,
      defaultNegativePrompt:
        'malformation, bad anatomy, bad hands, missing fingers, cropped, low quality, bad quality, jpeg artifacts, watermark',
      isComfyModel: true,
      defaultComfySampler: 'euler',
      defaultComfyScheduler: 'simple'
    },
    'chroma-hd': {
      id: 'chroma1-hd_fp8_scaled',
      name: 'Chroma1-HD',
      description: 'Final high-res Chroma (uncensored, LoRA-capable)',
      defaultWidth: 1024,
      defaultHeight: 1024,
      maxWidth: 2048,
      maxHeight: 2048,
      minSteps: 20,
      maxSteps: 50,
      defaultSteps: 26,
      supportsGuidance: true,
      defaultGuidance: 3.8,
      minGuidance: 1.0,
      maxGuidance: 8.0,
      supportsDenoise: true,
      defaultDenoise: 0.7,
      supportsStartingImage: true,
      defaultNegativePrompt:
        'malformation, bad anatomy, bad hands, missing fingers, cropped, low quality, bad quality, jpeg artifacts, watermark',
      isComfyModel: true,
      defaultComfySampler: 'euler',
      defaultComfyScheduler: 'simple'
    },
    'flux1-schnell': {
      id: 'flux1-schnell-fp8',
      name: 'Flux.1 Schnell',
      description: 'Very fast generation (1-5 steps)',
      defaultWidth: 1024,
      defaultHeight: 1024,
      maxWidth: 1536,
      maxHeight: 1536,
      minSteps: 1,
      maxSteps: 5,
      defaultSteps: 4,
      supportsGuidance: true,
      defaultGuidance: 1.0,
      minGuidance: 0.1,
      maxGuidance: 1.0,
      isComfyModel: false,
      defaultSampler: 'Euler',
      defaultScheduler: 'Simple'
    },
    'qwen-2512-lightning': {
      id: 'qwen_image_2512_fp8_lightning',
      name: 'Qwen Image 2512 Lightning',
      description: 'Fast 4-step generation (recommended)',
      defaultWidth: 1024,
      defaultHeight: 1024,
      maxWidth: 2048,
      maxHeight: 2048,
      minSteps: 4,
      maxSteps: 8,
      defaultSteps: 4,
      supportsGuidance: true,
      defaultGuidance: 1.0,
      minGuidance: 0.6,
      maxGuidance: 1.6,
      supportsStartingImage: true,
      isComfyModel: true,
      defaultComfySampler: 'euler',
      defaultComfyScheduler: 'simple'
    },
    'qwen-2512': {
      id: 'qwen_image_2512_fp8',
      name: 'Qwen Image 2512',
      description: 'High quality generation with native Qwen vision',
      defaultWidth: 1024,
      defaultHeight: 1024,
      maxWidth: 2048,
      maxHeight: 2048,
      minSteps: 20,
      maxSteps: 50,
      defaultSteps: 25,
      supportsGuidance: true,
      defaultGuidance: 4.0,
      minGuidance: 3.0,
      maxGuidance: 6.0,
      supportsStartingImage: true,
      isComfyModel: true,
      defaultComfySampler: 'euler',
      defaultComfyScheduler: 'simple'
    },
    // Community fine-tunes (CivitAI). These are uncensored; 2K output on the
    // Dark Beast models requires a 24GB+ VRAM worker.
    'dark-beast-z-image-turbo': {
      id: 'dark_beast_z_image_turbo_v9_bf16',
      name: 'Dark Beast Z-Image Turbo v9',
      description: 'Community Z-Image Turbo fine-tune (uncensored, fast)',
      defaultWidth: 1024,
      defaultHeight: 1024,
      maxWidth: 2048,
      maxHeight: 2048,
      minSteps: 4,
      maxSteps: 12,
      defaultSteps: 8,
      supportsGuidance: true,
      defaultGuidance: 1.0,
      minGuidance: 1.0,
      maxGuidance: 1.0,
      supportsDenoise: true,
      defaultDenoise: 0.7,
      supportsStartingImage: true,
      isComfyModel: true,
      defaultComfySampler: 'res_multistep',
      defaultComfyScheduler: 'simple'
    },
    'dark-beast-krea-2': {
      id: 'dark_beast_krea2_fp8',
      name: 'Dark Beast KREA 2',
      description: 'Community Krea 2 fine-tune (uncensored)',
      defaultWidth: 1024,
      defaultHeight: 1024,
      maxWidth: 2048,
      maxHeight: 2048,
      minSteps: 8,
      maxSteps: 20,
      defaultSteps: 16,
      supportsGuidance: true,
      defaultGuidance: 1.0,
      minGuidance: 1.0,
      maxGuidance: 1.0,
      supportsDenoise: true,
      defaultDenoise: 0.7,
      supportsStartingImage: true,
      isComfyModel: true,
      defaultComfySampler: 'euler',
      defaultComfyScheduler: 'simple'
    },
    'one-obsession-v22': {
      id: 'one_obsession_v22_fp16',
      name: 'One Obsession v22',
      description: 'Community Illustrious/anime checkpoint (LoRA-capable)',
      defaultWidth: 1024,
      defaultHeight: 1024,
      maxWidth: 1920,
      maxHeight: 1920,
      minSteps: 20,
      maxSteps: 35,
      defaultSteps: 28,
      supportsGuidance: true,
      defaultGuidance: 6.0,
      minGuidance: 3.0,
      maxGuidance: 10.0,
      supportsDenoise: true,
      defaultDenoise: 0.7,
      supportsStartingImage: true,
      isComfyModel: true,
      defaultComfySampler: 'euler',
      defaultComfyScheduler: 'simple'
    },
    'ming-image-design': {
      id: 'ming_image_02_design_int8_convrot',
      name: 'Ming Image 0.2 Design',
      description: 'English design typography, product shots and transparent cutouts',
      defaultWidth: 1024,
      defaultHeight: 1024,
      minWidth: 512,
      minHeight: 512,
      maxWidth: 1536,
      maxHeight: 1536,
      dimensionStep: 16,
      maxPixels: 1048576,
      validateSide(value, min, max) {
        if (!(value >= min && value <= max && value % this.dimensionStep === 0)) {
          throw new Error(`${this.name} needs each side between ${min} and ${max} in multiples of ${this.dimensionStep}.`);
        }
      },
      minSteps: 12,
      maxSteps: 12,
      defaultSteps: 12,
      supportsGuidance: true,
      defaultGuidance: 1,
      minGuidance: 1,
      maxGuidance: 1,
      supportsStartingImage: false,
      supportsNegativePrompt: false,
      supportsTransparentBackground: true,
      isComfyModel: true,
      defaultComfySampler: 'euler',
      defaultComfyScheduler: 'simple'
    }
  },

  imageLayers: {
    'ming-image-design-layer': {
      id: 'ming_image_02_design_layer_int8_convrot',
      name: 'Ming Image 0.2 Design-Layer',
      defaultSteps: 12,
      defaultGuidance: 2
    }
  },

  // Image Edit Models (ComfyUI worker)
  // Note: Optional LoRAs (like Multiple Angles) should be supported through regular workflows
  // by allowing CFG to be specified per-job. Regular editing uses CFG 4.0, LoRA uses CFG 1.0.
  imageEdit: {
    'qwen-lightning': {
      id: 'qwen_image_edit_2511_fp8_lightning',
      name: 'Qwen Image Edit 2511 Lightning',
      description:
        'Fast 4-step general-purpose image editing (recommended default for non-identity edits). Best for transforming photos, editing text, multi-person changes, and combining up to 3 images. To transform a person or character and keep their likeness, use krea-identity-edit instead.',
      maxWidth: 2560,
      maxHeight: 2560,
      defaultSteps: 4,
      minSteps: 4,
      maxSteps: 8,
      supportsContextImages: true,
      maxContextImages: 3,
      isComfyModel: true,
      defaultComfySampler: 'euler',
      defaultComfyScheduler: 'simple',
      defaultGuidance: 1.0,
      minGuidance: 0.6,
      maxGuidance: 1.6
    },
    qwen: {
      id: 'qwen_image_edit_2511_fp8',
      name: 'Qwen Image Edit 2511',
      description:
        'General-purpose image editing, higher quality than Lightning. Best for transforming photos, editing text, multi-person changes, and combining up to 3 images. NOT the identity-preserving choice: to transform a person or character and keep their likeness, use krea-identity-edit.',
      maxWidth: 2560,
      maxHeight: 2560,
      defaultSteps: 20,
      minSteps: 20,
      maxSteps: 50,
      supportsContextImages: true,
      maxContextImages: 3,
      isComfyModel: true,
      defaultComfySampler: 'euler',
      defaultComfyScheduler: 'simple',
      defaultGuidance: 4.0,
      minGuidance: 2.5,
      maxGuidance: 5.0
    },
    'flux-3-klein': {
      id: 'flux3_image_klein_sd_int8_convrot',
      name: 'FLUX 3 Image Klein',
      description:
        'Black Forest Labs model that edits and composes from 1-10 reference images. Describe the whole result as a full scene caption and name references in order (the first image, the second image). Guidance is fixed and a negative prompt has no effect.',
      defaultWidth: 1024,
      defaultHeight: 1024,
      maxWidth: 4096,
      maxHeight: 4096,
      defaultSteps: 16,
      minSteps: 4,
      maxSteps: 16,
      supportsGuidance: false,
      supportsContextImages: true,
      maxContextImages: 10,
      isComfyModel: true,
      defaultComfySampler: 'euler',
      defaultComfyScheduler: 'simple'
    },
    'krea-identity-edit-v2': {
      id: 'krea2_identity_edit_v2',
      name: 'Krea 2 Identity Edit V2',
      description:
        'V2 likeness-preserving Krea 2 edit LoRA (8 steps, guidance 1, 1-2 references, refBoost 2). Best for person restaging, poses, lighting, outfits, character sheets, and 2-ref scene+person compositions.',
      defaultWidth: 1024,
      defaultHeight: 1024,
      minWidth: 512,
      minHeight: 512,
      maxWidth: 2048,
      maxHeight: 2048,
      defaultSteps: 8,
      minSteps: 8,
      maxSteps: 12,
      supportsGuidance: true,
      defaultGuidance: 1.0,
      minGuidance: 1.0,
      maxGuidance: 1.0,
      supportsContextImages: true,
      maxContextImages: 2,
      isComfyModel: true,
      defaultComfySampler: 'euler',
      defaultComfyScheduler: 'simple'
    },
    'krea-general-edit-v2': {
      id: 'krea2_general_edit_v2',
      name: 'Krea 2 General Edit V2',
      description:
        'V2 instruction-based Krea 2 edit LoRA (8 steps, guidance 1, 1-2 references, refBoost 4). Best for removals, recolors, relighting, background/season swaps, restyling, and product shots.',
      defaultWidth: 1024,
      defaultHeight: 1024,
      minWidth: 512,
      minHeight: 512,
      maxWidth: 2048,
      maxHeight: 2048,
      defaultSteps: 8,
      minSteps: 8,
      maxSteps: 12,
      supportsGuidance: true,
      defaultGuidance: 1.0,
      minGuidance: 1.0,
      maxGuidance: 1.0,
      supportsContextImages: true,
      maxContextImages: 2,
      isComfyModel: true,
      defaultComfySampler: 'euler',
      defaultComfyScheduler: 'simple'
    },
    'dark-beast-krea2-identity-edit-v2': {
      id: 'dark_beast_krea2_identity_edit_v2',
      name: 'Dark Beast Krea 2 Identity Edit V2',
      description:
        'Uncensored V2 Dark Beast Krea 2 identity-edit LoRA (8 steps, guidance 1, 1-2 references, refBoost 2). Best for uncensored identity restaging, horror, stylized portraits, and character sheets.',
      defaultWidth: 1024,
      defaultHeight: 1024,
      minWidth: 512,
      minHeight: 512,
      maxWidth: 2048,
      maxHeight: 2048,
      defaultSteps: 8,
      minSteps: 8,
      maxSteps: 12,
      supportsGuidance: true,
      defaultGuidance: 1.0,
      minGuidance: 1.0,
      maxGuidance: 1.0,
      supportsContextImages: true,
      maxContextImages: 2,
      isComfyModel: true,
      defaultComfySampler: 'euler',
      defaultComfyScheduler: 'simple'
    },
    'dark-beast-krea2-general-edit-v2': {
      id: 'dark_beast_krea2_general_edit_v2',
      name: 'Dark Beast Krea 2 General Edit V2',
      description:
        'Uncensored V2 Dark Beast Krea 2 general-edit LoRA (8 steps, guidance 1, 1-2 references, refBoost 4). Best for uncensored instruction edits, wardrobe removal, and dark restyling.',
      defaultWidth: 1024,
      defaultHeight: 1024,
      minWidth: 512,
      minHeight: 512,
      maxWidth: 2048,
      maxHeight: 2048,
      defaultSteps: 8,
      minSteps: 8,
      maxSteps: 12,
      supportsGuidance: true,
      defaultGuidance: 1.0,
      minGuidance: 1.0,
      maxGuidance: 1.0,
      supportsContextImages: true,
      maxContextImages: 2,
      isComfyModel: true,
      defaultComfySampler: 'euler',
      defaultComfyScheduler: 'simple'
    },
    'krea-identity-edit': {
      id: 'krea2_identity_edit_v1_2',
      name: 'Krea 2 Identity Edit LoRA v1.2',
      description:
        'Best for transforming a person or character while keeping their likeness, from 1-2 references: style transfers, makeovers, clothes or person swaps, face swaps, new poses or expressions, and character sheets. Prefer this over a general-purpose editor whenever a likeness has to survive the edit.',
      defaultWidth: 1024,
      defaultHeight: 1024,
      maxWidth: 2048,
      maxHeight: 2048,
      defaultSteps: 10,
      minSteps: 8,
      maxSteps: 12,
      supportsGuidance: true,
      defaultGuidance: 1.0,
      minGuidance: 0.6,
      maxGuidance: 1.6,
      supportsContextImages: true,
      maxContextImages: 2,
      isComfyModel: true,
      defaultComfySampler: 'euler',
      defaultComfyScheduler: 'simple'
    },
    'dark-beast-krea2-identity-edit': {
      id: 'dark_beast_krea2_identity_edit_v1_2',
      name: 'Dark Beast Krea 2 Identity Edit',
      description:
        'Community Krea 2 identity-edit LoRA. Same likeness-preserving strengths as krea-identity-edit (makeovers, wardrobe/person swaps, poses, character sheets), and allows NSFW.',
      defaultWidth: 1024,
      defaultHeight: 1024,
      maxWidth: 2048,
      maxHeight: 2048,
      defaultSteps: 10,
      minSteps: 8,
      maxSteps: 12,
      supportsGuidance: true,
      defaultGuidance: 1.0,
      minGuidance: 0.6,
      maxGuidance: 1.6,
      supportsContextImages: true,
      maxContextImages: 2,
      isComfyModel: true,
      defaultComfySampler: 'euler',
      defaultComfyScheduler: 'simple'
    },
  },

  // Text-to-Video Models (ComfyUI workflow)
  t2v: {
    'wan_v2.2-14b-fp8_t2v_lightx2v': {
      id: 'wan_v2.2-14b-fp8_t2v_lightx2v',
      name: 'WAN 2.2 14B FP8 T2V LightX2V',
      description: 'Fast 4-step generation (1-10s video)',
      defaultWidth: 640,
      defaultHeight: 640,
      minWidth: 480,
      maxWidth: 1536,
      minHeight: 480,
      maxHeight: 1536,
      dimensionStep: 16,
      defaultSteps: 4,
      minSteps: 4,
      maxSteps: 8,
      defaultShift: 5.0,
      minShift: 1.0,
      maxShift: 8.0,
      defaultGuidance: 1.0,
      minGuidance: 0.7,
      maxGuidance: 1.6,
      defaultComfySampler: 'euler',
      allowedComfySamplers: [
        'euler',
        'euler_ancestral',
        'heun',
        'lms',
        'dpm_2',
        'dpm_2_ancestral',
        'dpm_fast',
        'dpm_adaptive',
        'dpmpp_2s_ancestral',
        'dpmpp_sde',
        'dpmpp_sde_gpu',
        'dpmpp_2m',
        'dpmpp_2m_sde',
        'dpmpp_2m_sde_gpu',
        'dpmpp_3m_sde',
        'dpmpp_3m_sde_gpu',
        'ddpm',
        'uni_pc',
        'lcm'
      ],
      defaultComfyScheduler: 'simple',
      allowedComfySchedulers: [
        'simple',
        'normal',
        'karras',
        'exponential',
        'sgm_uniform',
        'ddim_uniform',
        'beta'
      ],
      minFrames: 17,
      maxFrames: 161,
      defaultFrames: 81,
      defaultFps: 16,
      allowedFps: [16, 32],
      isLightning: true,
      isComfyModel: true
    },
    'wan_v2.2-14b-fp8_t2v': {
      id: 'wan_v2.2-14b-fp8_t2v',
      name: 'WAN 2.2 14B FP8 T2V',
      description: 'High quality 20-step generation (1-10s video)',
      defaultWidth: 640,
      defaultHeight: 640,
      minWidth: 480,
      maxWidth: 1536,
      minHeight: 480,
      maxHeight: 1536,
      dimensionStep: 16,
      defaultSteps: 20,
      minSteps: 20,
      maxSteps: 40,
      defaultShift: 8.0,
      minShift: 1.0,
      maxShift: 8.0,
      defaultGuidance: 3.5,
      minGuidance: 1.5,
      maxGuidance: 8.0,
      defaultComfySampler: 'euler',
      allowedComfySamplers: [
        'euler',
        'euler_ancestral',
        'heun',
        'lms',
        'dpm_2',
        'dpm_2_ancestral',
        'dpm_fast',
        'dpm_adaptive',
        'dpmpp_2s_ancestral',
        'dpmpp_sde',
        'dpmpp_sde_gpu',
        'dpmpp_2m',
        'dpmpp_2m_sde',
        'dpmpp_2m_sde_gpu',
        'dpmpp_3m_sde',
        'dpmpp_3m_sde_gpu',
        'ddpm',
        'uni_pc',
        'lcm'
      ],
      defaultComfyScheduler: 'simple',
      allowedComfySchedulers: [
        'simple',
        'normal',
        'karras',
        'exponential',
        'sgm_uniform',
        'ddim_uniform',
        'beta'
      ],
      minFrames: 17,
      maxFrames: 161,
      defaultFrames: 81,
      defaultFps: 16,
      allowedFps: [16, 32],
      isLightning: false,
      isComfyModel: true
    },
    'ltx25-22b-int8_t2v_distilled': makeLtx25VideoConfig('t2v', 'distilled'),
    'ltx25-22b-int8_t2v_dev': makeLtx25VideoConfig('t2v', 'dev'),
    'ltx23-22b-fp8_t2v_distilled': {
      id: 'ltx23-22b-fp8_t2v_distilled',
      name: 'LTX-2.3 22B FP8 T2V Distilled',
      description: 'Fast 8-step generation with audio, 22B model (~4-20s video)',
      defaultWidth: 1920,
      defaultHeight: 1088,
      minWidth: 640,
      maxWidth: 3840,
      minHeight: 640,
      maxHeight: 3840,
      dimensionStep: 64,
      defaultSteps: 8,
      minSteps: 4,
      maxSteps: 12,
      defaultGuidance: 1.0,
      minGuidance: 1.0,
      maxGuidance: 2.0,
      defaultComfySampler: 'euler_ancestral',
      allowedComfySamplers: [
        'euler',
        'euler_ancestral',
        'dpmpp_2m',
        'dpmpp_2m_sde',
        'dpmpp_3m_sde',
        'ddim',
        'uni_pc'
      ],
      defaultComfyScheduler: 'normal',
      allowedComfySchedulers: [],
      minFrames: 25,
      maxFrames: 505,
      defaultFrames: 97,
      frameStep: 8,
      defaultFps: 24,
      minFps: 1,
      maxFps: 60,
      isLightning: true,
      isComfyModel: true,
      hasAudio: true
    },
    'ltx23-22b-fp8_t2v_dev': {
      id: 'ltx23-22b-fp8_t2v_dev',
      name: 'LTX-2.3 22B FP8 T2V Dev',
      description: 'High quality 30-step generation with audio, 22B model (~4-20s video)',
      defaultWidth: 1920,
      defaultHeight: 1088,
      minWidth: 640,
      maxWidth: 3840,
      minHeight: 640,
      maxHeight: 3840,
      dimensionStep: 64,
      defaultSteps: 30,
      minSteps: 15,
      maxSteps: 50,
      defaultGuidance: 3.0,
      minGuidance: 1.0,
      maxGuidance: 10.0,
      defaultComfySampler: 'euler',
      allowedComfySamplers: [
        'euler',
        'euler_ancestral',
        'dpmpp_2m',
        'dpmpp_2m_sde',
        'dpmpp_3m_sde',
        'ddim',
        'uni_pc'
      ],
      defaultComfyScheduler: 'normal',
      allowedComfySchedulers: [],
      minFrames: 25,
      maxFrames: 505,
      defaultFrames: 97,
      frameStep: 8,
      defaultFps: 24,
      minFps: 1,
      maxFps: 60,
      isLightning: false,
      isComfyModel: true,
      hasAudio: true
    },
    'ltx23-22b-10eros-v1.4-fp8mixed_i2v': {
      id: 'ltx23-22b-10eros-v1.4-fp8mixed_i2v',
      name: 'LTX-2.3 10Eros v1.4 FP8Mixed I2V',
      description:
        'Uncensored 9-step image animation with native audio; requires a 30GB+ worker and explicit safety-filter disablement',
      defaultWidth: 1920,
      defaultHeight: 1088,
      minWidth: 640,
      maxWidth: 3840,
      minHeight: 640,
      maxHeight: 3840,
      dimensionStep: 64,
      defaultSteps: 9,
      minSteps: 9,
      maxSteps: 9,
      defaultGuidance: 1.0,
      minGuidance: 1.0,
      maxGuidance: 1.0,
      defaultStrength: 0.75,
      minStrength: 0.3,
      maxStrength: 1.0,
      defaultComfySampler: 'euler_ancestral',
      allowedComfySamplers: ['euler', 'euler_ancestral', 'euler_ancestral_cfg_pp'],
      defaultComfyScheduler: 'manual_sigmas',
      allowedComfySchedulers: [],
      minFrames: 25,
      maxFrames: 505,
      defaultFrames: 97,
      frameStep: 8,
      defaultFps: 24,
      minFps: 1,
      maxFps: 60,
      isLightning: true,
      isComfyModel: true,
      hasAudio: true,
      requiresDisabledSafetyFilter: true
    }
  },

  // Image-to-Video Models (ComfyUI workflow)
  i2v: {
    'wan_v2.2-14b-fp8_i2v_lightx2v': {
      id: 'wan_v2.2-14b-fp8_i2v_lightx2v',
      name: 'WAN 2.2 14B FP8 I2V LightX2V',
      description: 'Fast 4-step generation (1-10s video)',
      defaultWidth: 640,
      defaultHeight: 640,
      minWidth: 480,
      maxWidth: 1536,
      minHeight: 480,
      maxHeight: 1536,
      dimensionStep: 16,
      defaultSteps: 4,
      minSteps: 4,
      maxSteps: 8,
      defaultShift: 5.0,
      minShift: 1.0,
      maxShift: 8.0,
      defaultGuidance: 1.0,
      minGuidance: 0.7,
      maxGuidance: 1.6,
      defaultComfySampler: 'euler',
      allowedComfySamplers: [
        'euler',
        'euler_ancestral',
        'heun',
        'lms',
        'dpm_2',
        'dpm_2_ancestral',
        'dpm_fast',
        'dpm_adaptive',
        'dpmpp_2s_ancestral',
        'dpmpp_sde',
        'dpmpp_sde_gpu',
        'dpmpp_2m',
        'dpmpp_2m_sde',
        'dpmpp_2m_sde_gpu',
        'dpmpp_3m_sde',
        'dpmpp_3m_sde_gpu',
        'ddpm',
        'uni_pc',
        'lcm'
      ],
      defaultComfyScheduler: 'simple',
      allowedComfySchedulers: [
        'simple',
        'normal',
        'karras',
        'exponential',
        'sgm_uniform',
        'ddim_uniform',
        'beta'
      ],
      minFrames: 17,
      maxFrames: 161,
      defaultFrames: 81,
      defaultFps: 16,
      allowedFps: [16, 32],
      isLightning: true,
      isComfyModel: true
    },
    'wan_v2.2-14b-fp8_i2v': {
      id: 'wan_v2.2-14b-fp8_i2v',
      name: 'WAN 2.2 14B FP8 I2V',
      description: 'High quality 20-step generation (1-10s video)',
      defaultWidth: 640,
      defaultHeight: 640,
      minWidth: 480,
      maxWidth: 1536,
      minHeight: 480,
      maxHeight: 1536,
      dimensionStep: 16,
      defaultSteps: 20,
      minSteps: 20,
      maxSteps: 40,
      defaultShift: 8.0,
      minShift: 1.0,
      maxShift: 8.0,
      defaultGuidance: 4.0,
      minGuidance: 1.5,
      maxGuidance: 8.0,
      defaultComfySampler: 'euler',
      allowedComfySamplers: [
        'euler',
        'euler_ancestral',
        'heun',
        'lms',
        'dpm_2',
        'dpm_2_ancestral',
        'dpm_fast',
        'dpm_adaptive',
        'dpmpp_2s_ancestral',
        'dpmpp_sde',
        'dpmpp_sde_gpu',
        'dpmpp_2m',
        'dpmpp_2m_sde',
        'dpmpp_2m_sde_gpu',
        'dpmpp_3m_sde',
        'dpmpp_3m_sde_gpu',
        'ddpm',
        'uni_pc',
        'lcm'
      ],
      defaultComfyScheduler: 'simple',
      allowedComfySchedulers: [
        'simple',
        'normal',
        'karras',
        'exponential',
        'sgm_uniform',
        'ddim_uniform',
        'beta'
      ],
      minFrames: 17,
      maxFrames: 161,
      defaultFrames: 81,
      defaultFps: 16,
      allowedFps: [16, 32],
      isLightning: false,
      isComfyModel: true
    },
    'ltx25-22b-int8_i2v_distilled': makeLtx25VideoConfig('i2v', 'distilled'),
    'ltx25-22b-int8_i2v_dev': makeLtx25VideoConfig('i2v', 'dev'),
    'ltx23-22b-fp8_i2v_distilled': {
      id: 'ltx23-22b-fp8_i2v_distilled',
      name: 'LTX-2.3 22B FP8 I2V Distilled',
      description: 'Fast 8-step image animation with audio, 22B model (~4-20s video)',
      defaultWidth: 1920,
      defaultHeight: 1088,
      minWidth: 640,
      maxWidth: 3840,
      minHeight: 640,
      maxHeight: 3840,
      dimensionStep: 64,
      defaultSteps: 8,
      minSteps: 4,
      maxSteps: 12,
      defaultGuidance: 1.0,
      minGuidance: 1.0,
      maxGuidance: 2.0,
      defaultStrength: 0.7,
      minStrength: 0.3,
      maxStrength: 1.0,
      defaultComfySampler: 'euler',
      allowedComfySamplers: [
        'euler',
        'euler_ancestral',
        'dpmpp_2m',
        'dpmpp_2m_sde',
        'dpmpp_3m_sde',
        'ddim',
        'uni_pc'
      ],
      defaultComfyScheduler: 'normal',
      allowedComfySchedulers: [],
      minFrames: 25,
      maxFrames: 505,
      defaultFrames: 97,
      frameStep: 8,
      defaultFps: 24,
      minFps: 1,
      maxFps: 60,
      isLightning: true,
      isComfyModel: true,
      hasAudio: true
    },
    'ltx23-22b-fp8_i2v_dev': {
      id: 'ltx23-22b-fp8_i2v_dev',
      name: 'LTX-2.3 22B FP8 I2V Dev',
      description: 'High quality 30-step image animation with audio, 22B model (~4-20s video)',
      defaultWidth: 1920,
      defaultHeight: 1088,
      minWidth: 640,
      maxWidth: 3840,
      minHeight: 640,
      maxHeight: 3840,
      dimensionStep: 64,
      defaultSteps: 30,
      minSteps: 15,
      maxSteps: 50,
      defaultGuidance: 3.0,
      minGuidance: 1.0,
      maxGuidance: 10.0,
      defaultStrength: 0.7,
      minStrength: 0.3,
      maxStrength: 1.0,
      defaultComfySampler: 'euler',
      allowedComfySamplers: [
        'euler',
        'euler_ancestral',
        'dpmpp_2m',
        'dpmpp_2m_sde',
        'dpmpp_3m_sde',
        'ddim',
        'uni_pc'
      ],
      defaultComfyScheduler: 'normal',
      allowedComfySchedulers: [],
      minFrames: 25,
      maxFrames: 505,
      defaultFrames: 97,
      frameStep: 8,
      defaultFps: 24,
      minFps: 1,
      maxFps: 60,
      isLightning: false,
      isComfyModel: true,
      hasAudio: true
    }
  },

  // Sound-to-Video Models (ComfyUI workflow)
  s2v: {
    lightx2v: {
      id: 'wan_v2.2-14b-fp8_s2v_lightx2v',
      name: 'WAN 2.2 14B FP8 S2V LightX2V',
      description: 'Fast 4-step generation (recommended)',
      defaultSteps: 4,
      minSteps: 4,
      maxSteps: 8,
      defaultShift: 8.0, // S2V uses 8.0 even for lightx2v
      defaultGuidance: 1.0,
      minGuidance: 0.7,
      maxGuidance: 1.6,
      // ComfyUI format (preferred for video models)
      defaultComfySampler: 'uni_pc', // S2V uses uni_pc
      defaultComfyScheduler: 'simple',
      maxFrames: 321, // S2V supports longer videos
      defaultFps: 16,
      allowedFps: [16, 32],
      isLightning: true,
      isComfyModel: true
    },
    quality: {
      id: 'wan_v2.2-14b-fp8_s2v',
      name: 'WAN 2.2 14B FP8 S2V',
      description: 'High quality 20-step generation',
      defaultSteps: 20,
      minSteps: 20,
      maxSteps: 40,
      defaultShift: 8.0,
      defaultGuidance: 6.0, // S2V quality uses higher guidance
      minGuidance: 1.5,
      maxGuidance: 8.0,
      // ComfyUI format (preferred for video models)
      defaultComfySampler: 'uni_pc', // S2V uses uni_pc
      defaultComfyScheduler: 'simple',
      maxFrames: 321, // S2V supports longer videos
      defaultFps: 16,
      allowedFps: [16, 32],
      isLightning: false,
      isComfyModel: true
    },
    // LTX-2.5 standard audio-driven workflows; LTX-2.3 remains below as rollback.
    'ltx25-22b-int8_ia2v_distilled': makeLtx25VideoConfig('ia2v', 'distilled'),
    'ltx25-22b-int8_ia2v_dev': makeLtx25VideoConfig('ia2v', 'dev'),
    'ltx25-22b-int8_a2v_distilled': makeLtx25VideoConfig('a2v', 'distilled'),
    'ltx25-22b-int8_a2v_dev': makeLtx25VideoConfig('a2v', 'dev'),
    // LTX-2.3 Image+Audio to Video (ia2v) - requires referenceImage + referenceAudio
    'ltx23-ia2v-distilled': {
      id: 'ltx23-22b-fp8_ia2v_distilled',
      name: 'LTX-2.3 22B FP8 IA2V Distilled',
      description: 'Fast 8-step image+audio reactive video; not lip-sync optimized',
      workflowType: 'ia2v',
      defaultWidth: 1920,
      defaultHeight: 1088,
      minWidth: 640,
      maxWidth: 3840,
      minHeight: 640,
      maxHeight: 3840,
      dimensionStep: 64,
      defaultSteps: 8,
      minSteps: 4,
      maxSteps: 12,
      defaultGuidance: 1.0,
      minGuidance: 1.0,
      maxGuidance: 2.0,
      defaultStrength: 0.7,
      minStrength: 0.3,
      maxStrength: 1.0,
      defaultComfySampler: 'euler',
      allowedComfySamplers: [
        'euler',
        'euler_ancestral',
        'dpmpp_2m',
        'dpmpp_2m_sde',
        'dpmpp_3m_sde',
        'ddim',
        'uni_pc'
      ],
      defaultComfyScheduler: 'normal',
      allowedComfySchedulers: [],
      minFrames: 25,
      maxFrames: 505,
      defaultFrames: 97,
      frameStep: 8,
      defaultFps: 24,
      minFps: 1,
      maxFps: 60,
      isLightning: true,
      isComfyModel: true,
      hasAudio: true,
      requiresReferenceImage: true
    },
    // LTX-2.3 Image+Audio to Video Dev (ia2v) - requires referenceImage + referenceAudio
    'ltx23-ia2v-dev': {
      id: 'ltx23-22b-fp8_ia2v_dev',
      name: 'LTX-2.3 22B FP8 IA2V Dev',
      description: 'High quality 30-step image+audio reactive video; not lip-sync optimized',
      workflowType: 'ia2v',
      defaultWidth: 1920,
      defaultHeight: 1088,
      minWidth: 640,
      maxWidth: 3840,
      minHeight: 640,
      maxHeight: 3840,
      dimensionStep: 64,
      defaultSteps: 30,
      minSteps: 15,
      maxSteps: 50,
      defaultGuidance: 3.0,
      minGuidance: 1.0,
      maxGuidance: 10.0,
      defaultStrength: 0.7,
      minStrength: 0.3,
      maxStrength: 1.0,
      defaultComfySampler: 'euler',
      allowedComfySamplers: [
        'euler',
        'euler_ancestral',
        'dpmpp_2m',
        'dpmpp_2m_sde',
        'dpmpp_3m_sde',
        'ddim',
        'uni_pc'
      ],
      defaultComfyScheduler: 'normal',
      allowedComfySchedulers: [],
      minFrames: 25,
      maxFrames: 505,
      defaultFrames: 97,
      frameStep: 8,
      defaultFps: 24,
      minFps: 1,
      maxFps: 60,
      isLightning: false,
      isComfyModel: true,
      hasAudio: true,
      requiresReferenceImage: true
    },
    // LTX-2.3 Audio to Video (a2v) - requires referenceAudio only, no referenceImage
    'ltx23-a2v-distilled': {
      id: 'ltx23-22b-fp8_a2v_distilled',
      name: 'LTX-2.3 22B FP8 A2V Distilled',
      description: 'Fast 8-step audio reactive video; no reference face/lip-sync control',
      workflowType: 'a2v',
      defaultWidth: 1920,
      defaultHeight: 1088,
      minWidth: 640,
      maxWidth: 3840,
      minHeight: 640,
      maxHeight: 3840,
      dimensionStep: 64,
      defaultSteps: 8,
      minSteps: 4,
      maxSteps: 12,
      defaultGuidance: 1.0,
      minGuidance: 1.0,
      maxGuidance: 2.0,
      defaultComfySampler: 'euler_ancestral',
      allowedComfySamplers: [
        'euler',
        'euler_ancestral',
        'dpmpp_2m',
        'dpmpp_2m_sde',
        'dpmpp_3m_sde',
        'ddim',
        'uni_pc'
      ],
      defaultComfyScheduler: 'normal',
      allowedComfySchedulers: [],
      minFrames: 25,
      maxFrames: 505,
      defaultFrames: 97,
      frameStep: 8,
      defaultFps: 24,
      minFps: 1,
      maxFps: 60,
      isLightning: true,
      isComfyModel: true,
      hasAudio: true,
      requiresReferenceImage: false
    },
    // LTX-2.3 Audio to Video Dev (a2v) - requires referenceAudio only, no referenceImage
    'ltx23-a2v-dev': {
      id: 'ltx23-22b-fp8_a2v_dev',
      name: 'LTX-2.3 22B FP8 A2V Dev',
      description: 'High quality 30-step audio reactive video; no reference face/lip-sync control',
      workflowType: 'a2v',
      defaultWidth: 1920,
      defaultHeight: 1088,
      minWidth: 640,
      maxWidth: 3840,
      minHeight: 640,
      maxHeight: 3840,
      dimensionStep: 64,
      defaultSteps: 30,
      minSteps: 15,
      maxSteps: 50,
      defaultGuidance: 3.0,
      minGuidance: 1.0,
      maxGuidance: 10.0,
      defaultComfySampler: 'euler',
      allowedComfySamplers: [
        'euler',
        'euler_ancestral',
        'dpmpp_2m',
        'dpmpp_2m_sde',
        'dpmpp_3m_sde',
        'ddim',
        'uni_pc'
      ],
      defaultComfyScheduler: 'normal',
      allowedComfySchedulers: [],
      minFrames: 25,
      maxFrames: 505,
      defaultFrames: 97,
      frameStep: 8,
      defaultFps: 24,
      minFps: 1,
      maxFps: 60,
      isLightning: false,
      isComfyModel: true,
      hasAudio: true,
      requiresReferenceImage: false
    },
    // MiniMax H3 FastH3 audio guide - the uploaded audio drives the video and is
    // kept in the output. ia2v: first frame; flfa2v: first + last frame; a2v:
    // audio only. The -2stage keys deliver twice the canvas.
    'minimax-h3-fasth3-ia2v-turbo': createMinimaxH3FastH3Model('ia2v'),
    'minimax-h3-fasth3-flfa2v-turbo': createMinimaxH3FastH3Model('flfa2v'),
    'minimax-h3-fasth3-a2v-turbo': createMinimaxH3FastH3Model('a2v'),
    'minimax-h3-fasth3-ia2v-turbo-2stage': createMinimaxH3FastH3Model('ia2v', { twoStage: true }),
    'minimax-h3-fasth3-flfa2v-turbo-2stage': createMinimaxH3FastH3Model('flfa2v', {
      twoStage: true
    }),
    'minimax-h3-fasth3-a2v-turbo-2stage': createMinimaxH3FastH3Model('a2v', { twoStage: true })
  },

  // Video-to-Video Models (ComfyUI workflow)
  // Includes WAN animate models and LTX 2.5/2.3 control models.
  animate: {
    'ltx25-v2v-distilled': {
      ...makeLtx25VideoConfig('v2v', 'distilled'),
      controlNetTypes: ['canny', 'pose', 'depth', 'detailer', 'outpaint', 'inpaint']
    },
    'ltx25-v2v-dev': {
      ...makeLtx25VideoConfig('v2v', 'dev'),
      controlNetTypes: ['canny', 'pose', 'depth', 'detailer']
    },
    // LTX-2.3 V2V ControlNet Models (video only, except pose, which also needs a reference image)
    'ltx23-v2v-distilled': {
      id: 'ltx23-22b-fp8_v2v_distilled',
      name: 'LTX-2.3 V2V ControlNet (Fast)',
      description: 'Fast 8-step with canny/pose/depth/detailer control',
      workflowType: 'v2v-controlnet',
      defaultWidth: 1920,
      defaultHeight: 1088,
      minWidth: 640,
      maxWidth: 3840,
      minHeight: 640,
      maxHeight: 3840,
      dimensionStep: 64,
      defaultSteps: 8,
      minSteps: 4,
      maxSteps: 12,
      defaultGuidance: 1.0,
      minGuidance: 1.0,
      maxGuidance: 2.0,
      defaultStrength: 0.85,
      minStrength: 0.3,
      maxStrength: 1.0,
      defaultComfySampler: 'euler_ancestral',
      allowedComfySamplers: ['euler', 'euler_ancestral', 'euler_ancestral_cfg_pp'],
      defaultComfyScheduler: 'simple',
      allowedComfySchedulers: ['simple'],
      minFrames: 25,
      maxFrames: 505,
      defaultFrames: 97,
      frameStep: 8,
      defaultFps: 25,
      minFps: 1,
      maxFps: 60,
      isLightning: true,
      isComfyModel: true,
      hasAudio: true,
      requiresReferenceImage: false,
      supportsControlNet: true,
      controlNetTypes: ['canny', 'pose', 'depth', 'detailer', 'outpaint', 'inpaint']
    },
    'ltx23-v2v-dev': {
      id: 'ltx23-22b-fp8_v2v_dev',
      name: 'LTX-2.3 V2V ControlNet (Quality)',
      description: 'High quality 30-step with canny/pose/depth/detailer control',
      workflowType: 'v2v-controlnet',
      defaultWidth: 1920,
      defaultHeight: 1088,
      minWidth: 640,
      maxWidth: 3840,
      minHeight: 640,
      maxHeight: 3840,
      dimensionStep: 64,
      defaultSteps: 30,
      minSteps: 10,
      maxSteps: 50,
      defaultGuidance: 3.0,
      minGuidance: 1.0,
      maxGuidance: 7.0,
      defaultStrength: 0.85,
      minStrength: 0.3,
      maxStrength: 1.0,
      defaultComfySampler: 'euler',
      allowedComfySamplers: ['euler', 'euler_ancestral'],
      defaultComfyScheduler: 'simple',
      allowedComfySchedulers: ['simple'],
      minFrames: 25,
      maxFrames: 505,
      defaultFrames: 97,
      frameStep: 8,
      defaultFps: 25,
      minFps: 1,
      maxFps: 60,
      isLightning: false,
      isComfyModel: true,
      hasAudio: true,
      requiresReferenceImage: false,
      supportsControlNet: true,
      controlNetTypes: ['canny', 'pose', 'depth', 'detailer', 'outpaint', 'inpaint']
    },
    // WAN Animate Models (require both reference image and source video)
    'move-lightx2v': {
      id: 'wan_v2.2-14b-fp8_animate-move_lightx2v',
      name: 'WAN 2.2 14B FP8 Animate-Move LightX2V',
      description: 'Fast camera movement animation (recommended)',
      workflowType: 'animate-move',
      defaultSteps: 6, // Animate Lightning uses 6 steps
      minSteps: 4,
      maxSteps: 8,
      defaultShift: 8.0,
      defaultGuidance: 1.0,
      minGuidance: 0.7,
      maxGuidance: 1.6,
      // ComfyUI format (preferred for video models)
      defaultComfySampler: 'euler',
      defaultComfyScheduler: 'simple',
      maxFrames: 321,
      defaultFps: 16,
      allowedFps: [16, 32],
      isLightning: true,
      isComfyModel: true,
      requiresReferenceImage: true
    },
    // NOTE: No official full quality animate-move exists - only lightx2v version available
    'replace-lightx2v': {
      id: 'wan_v2.2-14b-fp8_animate-replace_lightx2v',
      name: 'WAN 2.2 14B FP8 Animate-Replace LightX2V',
      description: 'Fast subject replacement (recommended)',
      workflowType: 'animate-replace',
      defaultSteps: 6, // Animate Lightning uses 6 steps
      minSteps: 4,
      maxSteps: 8,
      defaultShift: 8.0,
      defaultGuidance: 1.0,
      minGuidance: 0.7,
      maxGuidance: 1.6,
      // ComfyUI format (preferred for video models)
      defaultComfySampler: 'euler',
      defaultComfyScheduler: 'simple',
      maxFrames: 321,
      defaultFps: 16,
      allowedFps: [16, 32],
      isLightning: true,
      supportsSam2Coordinates: true,
      isComfyModel: true,
      requiresReferenceImage: true
    }
    // NOTE: No official full quality animate-replace exists - only lightx2v version available
  },

  // MiniMax H3 Models (ComfyUI workflow)
  //
  // One FL2VA checkpoint serves t2v, i2v, and flf2v; a separate Ref2VA
  // checkpoint serves the multi-reference r2v workflow. Standard H3 uses fixed
  // 24fps, 20 steps, guidance 1, and res_multistep/simple. Balanced uses the
  // official LightX2V 8-step 768p FL2VA adapter or Larry v4 step-600 EMA for
  // Ref2VA, both with Euler/simple. FL2VA Turbo uses
  // four steps and its validated sampler set; Ref2VA Turbo uses its dedicated
  // four-step LoRA with Euler/simple at the upstream 960x544 default. Video and
  // 32kHz stereo audio are generated jointly in one pass. Audio is included by
  // default; generateAudio=false returns the completed video without an audio
  // track.
  //
  // Frames follow the 124 + n*17 grid (124-362 = 5.167s-15.083s) and the canvas
  // uses a 32px grid capped at 1032192 total pixels, which is why only the two
  // 1344x768 orientations are exposed.
  //
  // See workflow_minimax_h3_video.mjs for complete authoring examples.
  h3: {
    'minimax-h3-t2v': {
      id: 'minimax-h3-fl2va-fp8_t2v',
      name: 'MiniMax H3 FL2VA FP8 T2V',
      description: 'Text-to-video with jointly generated 32kHz stereo audio (5.2-15.1s)',
      workflowType: 't2v',
      defaultWidth: 1344,
      defaultHeight: 768,
      minWidth: 32,
      maxWidth: 1344,
      minHeight: 32,
      maxHeight: 1344,
      dimensionStep: 32,
      maxPixels: 1032192,
      defaultSteps: 20,
      minSteps: 20,
      maxSteps: 20,
      defaultGuidance: 1.0,
      minGuidance: 1.0,
      maxGuidance: 1.0,
      defaultComfySampler: 'res_multistep',
      allowedComfySamplers: ['res_multistep'],
      defaultComfyScheduler: 'simple',
      allowedComfySchedulers: ['simple'],
      minFrames: MINIMAX_H3_MIN_FRAMES,
      maxFrames: MINIMAX_H3_MAX_FRAMES,
      defaultFrames: MINIMAX_H3_BASE_FRAMES,
      frameStep: MINIMAX_H3_FRAME_STEP,
      frameBase: MINIMAX_H3_BASE_FRAMES,
      defaultFps: MINIMAX_H3_FPS,
      allowedFps: [MINIMAX_H3_FPS],
      minDuration: MINIMAX_H3_MIN_DURATION,
      maxDuration: MINIMAX_H3_MAX_DURATION,
      isLightning: false,
      isComfyModel: true,
      hasAudio: true,
      supportsNegativePrompt: false
    },
    'minimax-h3-i2v': {
      id: 'minimax-h3-fl2va-fp8_i2v',
      name: 'MiniMax H3 FL2VA FP8 I2V',
      description:
        'First-, last-, or first-and-last-frame video with jointly generated stereo audio (5.2-15.1s)',
      workflowType: 'i2v',
      defaultWidth: 1344,
      defaultHeight: 768,
      minWidth: 32,
      maxWidth: 1344,
      minHeight: 32,
      maxHeight: 1344,
      dimensionStep: 32,
      maxPixels: 1032192,
      defaultSteps: 20,
      minSteps: 20,
      maxSteps: 20,
      defaultGuidance: 1.0,
      minGuidance: 1.0,
      maxGuidance: 1.0,
      defaultComfySampler: 'res_multistep',
      allowedComfySamplers: ['res_multistep'],
      defaultComfyScheduler: 'simple',
      allowedComfySchedulers: ['simple'],
      minFrames: MINIMAX_H3_MIN_FRAMES,
      maxFrames: MINIMAX_H3_MAX_FRAMES,
      defaultFrames: MINIMAX_H3_BASE_FRAMES,
      frameStep: MINIMAX_H3_FRAME_STEP,
      frameBase: MINIMAX_H3_BASE_FRAMES,
      defaultFps: MINIMAX_H3_FPS,
      allowedFps: [MINIMAX_H3_FPS],
      minDuration: MINIMAX_H3_MIN_DURATION,
      maxDuration: MINIMAX_H3_MAX_DURATION,
      isLightning: false,
      isComfyModel: true,
      hasAudio: true,
      supportsNegativePrompt: false
    },
    'minimax-h3-flf2v': {
      id: 'minimax-h3-fl2va-fp8_flf2v',
      name: 'MiniMax H3 FL2VA FP8 FLF2V',
      description:
        'First-and-last-frame video with jointly generated stereo audio; both anchors required',
      workflowType: 'flf2v',
      defaultWidth: 1344,
      defaultHeight: 768,
      minWidth: 32,
      maxWidth: 1344,
      minHeight: 32,
      maxHeight: 1344,
      dimensionStep: 32,
      maxPixels: 1032192,
      defaultSteps: 20,
      minSteps: 20,
      maxSteps: 20,
      defaultGuidance: 1.0,
      minGuidance: 1.0,
      maxGuidance: 1.0,
      defaultComfySampler: 'res_multistep',
      allowedComfySamplers: ['res_multistep'],
      defaultComfyScheduler: 'simple',
      allowedComfySchedulers: ['simple'],
      minFrames: MINIMAX_H3_MIN_FRAMES,
      maxFrames: MINIMAX_H3_MAX_FRAMES,
      defaultFrames: MINIMAX_H3_BASE_FRAMES,
      frameStep: MINIMAX_H3_FRAME_STEP,
      frameBase: MINIMAX_H3_BASE_FRAMES,
      defaultFps: MINIMAX_H3_FPS,
      allowedFps: [MINIMAX_H3_FPS],
      minDuration: MINIMAX_H3_MIN_DURATION,
      maxDuration: MINIMAX_H3_MAX_DURATION,
      isLightning: false,
      isComfyModel: true,
      hasAudio: true,
      supportsNegativePrompt: false,
      requiresReferenceImage: true,
      requiresReferenceImageEnd: true
    },
    'minimax-h3-t2v-balanced': createMinimaxH3BalancedModel('t2v'),
    'minimax-h3-i2v-balanced': createMinimaxH3BalancedModel('i2v'),
    'minimax-h3-flf2v-balanced': createMinimaxH3BalancedModel('flf2v'),
    'minimax-h3-fasth3-t2v-turbo': createMinimaxH3FastH3Model('t2v'),
    'minimax-h3-fasth3-i2v-turbo': createMinimaxH3FastH3Model('i2v'),
    'minimax-h3-fasth3-flf2v-turbo': createMinimaxH3FastH3Model('flf2v'),
    // Two-stage FastH3: the same request delivered at twice the canvas (1344x768 -> 2688x1536 2K).
    'minimax-h3-fasth3-t2v-turbo-2stage': createMinimaxH3FastH3Model('t2v', { twoStage: true }),
    'minimax-h3-fasth3-i2v-turbo-2stage': createMinimaxH3FastH3Model('i2v', { twoStage: true }),
    'minimax-h3-fasth3-flf2v-turbo-2stage': createMinimaxH3FastH3Model('flf2v', { twoStage: true }),
    'minimax-h3-t2v-turbo': {
      id: 'minimax-h3-fl2va-fp8_t2v_turbo',
      name: 'MiniMax H3 FL2VA FP8 Turbo T2V',
      description: 'Four-step text-to-video with jointly generated 32kHz stereo audio',
      workflowType: 't2v',
      defaultWidth: 1344,
      defaultHeight: 768,
      minWidth: 32,
      maxWidth: 1344,
      minHeight: 32,
      maxHeight: 1344,
      dimensionStep: 32,
      maxPixels: 1032192,
      defaultSteps: 4,
      minSteps: 4,
      maxSteps: 4,
      defaultGuidance: 1.0,
      minGuidance: 1.0,
      maxGuidance: 1.0,
      allowedComfySamplers: [],
      defaultComfyScheduler: 'simple',
      allowedComfySchedulers: ['simple'],
      minFrames: MINIMAX_H3_MIN_FRAMES,
      maxFrames: MINIMAX_H3_MAX_FRAMES,
      defaultFrames: MINIMAX_H3_BASE_FRAMES,
      frameStep: MINIMAX_H3_FRAME_STEP,
      frameBase: MINIMAX_H3_BASE_FRAMES,
      defaultFps: MINIMAX_H3_FPS,
      allowedFps: [MINIMAX_H3_FPS],
      minDuration: MINIMAX_H3_MIN_DURATION,
      maxDuration: MINIMAX_H3_MAX_DURATION,
      isLightning: true,
      isComfyModel: true,
      hasAudio: true,
      supportsNegativePrompt: false
    },
    'minimax-h3-i2v-turbo': {
      id: 'minimax-h3-fl2va-fp8_i2v_turbo',
      name: 'MiniMax H3 FL2VA FP8 Turbo I2V',
      description:
        'Four-step first-, last-, or first-and-last-frame video with jointly generated stereo audio',
      workflowType: 'i2v',
      defaultWidth: 1344,
      defaultHeight: 768,
      minWidth: 32,
      maxWidth: 1344,
      minHeight: 32,
      maxHeight: 1344,
      dimensionStep: 32,
      maxPixels: 1032192,
      defaultSteps: 4,
      minSteps: 4,
      maxSteps: 4,
      defaultGuidance: 1.0,
      minGuidance: 1.0,
      maxGuidance: 1.0,
      allowedComfySamplers: [],
      defaultComfyScheduler: 'simple',
      allowedComfySchedulers: ['simple'],
      minFrames: MINIMAX_H3_MIN_FRAMES,
      maxFrames: MINIMAX_H3_MAX_FRAMES,
      defaultFrames: MINIMAX_H3_BASE_FRAMES,
      frameStep: MINIMAX_H3_FRAME_STEP,
      frameBase: MINIMAX_H3_BASE_FRAMES,
      defaultFps: MINIMAX_H3_FPS,
      allowedFps: [MINIMAX_H3_FPS],
      minDuration: MINIMAX_H3_MIN_DURATION,
      maxDuration: MINIMAX_H3_MAX_DURATION,
      isLightning: true,
      isComfyModel: true,
      hasAudio: true,
      supportsNegativePrompt: false
    },
    'minimax-h3-flf2v-turbo': {
      id: 'minimax-h3-fl2va-fp8_flf2v_turbo',
      name: 'MiniMax H3 FL2VA FP8 Turbo FLF2V',
      description:
        'Four-step first-and-last-frame video with jointly generated stereo audio; both anchors required',
      workflowType: 'flf2v',
      defaultWidth: 1344,
      defaultHeight: 768,
      minWidth: 32,
      maxWidth: 1344,
      minHeight: 32,
      maxHeight: 1344,
      dimensionStep: 32,
      maxPixels: 1032192,
      defaultSteps: 4,
      minSteps: 4,
      maxSteps: 4,
      defaultGuidance: 1.0,
      minGuidance: 1.0,
      maxGuidance: 1.0,
      allowedComfySamplers: [],
      defaultComfyScheduler: 'simple',
      allowedComfySchedulers: ['simple'],
      minFrames: MINIMAX_H3_MIN_FRAMES,
      maxFrames: MINIMAX_H3_MAX_FRAMES,
      defaultFrames: MINIMAX_H3_BASE_FRAMES,
      frameStep: MINIMAX_H3_FRAME_STEP,
      frameBase: MINIMAX_H3_BASE_FRAMES,
      defaultFps: MINIMAX_H3_FPS,
      allowedFps: [MINIMAX_H3_FPS],
      minDuration: MINIMAX_H3_MIN_DURATION,
      maxDuration: MINIMAX_H3_MAX_DURATION,
      isLightning: true,
      isComfyModel: true,
      hasAudio: true,
      supportsNegativePrompt: false,
      requiresReferenceImage: true,
      requiresReferenceImageEnd: true
    },
    // Ref2VA is a separate checkpoint (minimax_h3_ref2va_pruned_fp8_scaled),
    // not another workflow on the FL2VA weights. It conditions on labelled
    // reference material - up to 9 images, 3 videos, and 3 audio clips, 12
    // reference files in total - instead of frame anchors, so the prompt has to
    // give every reference an explicit job.
    'minimax-h3-r2v': {
      id: 'minimax-h3-ref2va-fp8_r2v',
      name: 'MiniMax H3 Ref2VA FP8 R2V',
      description:
        'Multi-reference video with jointly generated stereo audio; at least one image or video reference',
      workflowType: 'r2v',
      defaultWidth: 1344,
      defaultHeight: 768,
      minWidth: 32,
      maxWidth: 1344,
      minHeight: 32,
      maxHeight: 1344,
      dimensionStep: 32,
      maxPixels: 1032192,
      defaultSteps: 20,
      minSteps: 20,
      maxSteps: 20,
      defaultGuidance: 1.0,
      minGuidance: 1.0,
      maxGuidance: 1.0,
      defaultComfySampler: 'res_multistep',
      allowedComfySamplers: ['res_multistep'],
      defaultComfyScheduler: 'simple',
      allowedComfySchedulers: ['simple'],
      minFrames: MINIMAX_H3_MIN_FRAMES,
      maxFrames: MINIMAX_H3_MAX_FRAMES,
      defaultFrames: MINIMAX_H3_BASE_FRAMES,
      frameStep: MINIMAX_H3_FRAME_STEP,
      frameBase: MINIMAX_H3_BASE_FRAMES,
      defaultFps: MINIMAX_H3_FPS,
      allowedFps: [MINIMAX_H3_FPS],
      minDuration: MINIMAX_H3_MIN_DURATION,
      maxDuration: MINIMAX_H3_MAX_DURATION,
      isLightning: false,
      isComfyModel: true,
      hasAudio: true,
      supportsNegativePrompt: false,
      requiresVisualReference: true,
      maxReferenceImages: MINIMAX_H3_MAX_REFERENCE_IMAGES,
      maxReferenceVideos: MINIMAX_H3_MAX_REFERENCE_VIDEOS,
      maxReferenceAudios: MINIMAX_H3_MAX_REFERENCE_AUDIOS,
      maxReferenceFiles: MINIMAX_H3_MAX_REFERENCE_FILES
    },
    'minimax-h3-r2v-balanced': createMinimaxH3BalancedModel('r2v'),
    'minimax-h3-r2v-2stage': createMinimaxH3R2vTwoStageModel('standard'),
    'minimax-h3-r2v-balanced-2stage': createMinimaxH3R2vTwoStageModel('balanced'),
    'minimax-h3-fasth3-r2v-turbo': createMinimaxH3FastH3ReferenceModel(),
    'minimax-h3-fasth3-r2v-turbo-2stage': createMinimaxH3FastH3ReferenceModel({ twoStage: true }),
    'minimax-h3-r2v-prism': createMinimaxH3PrismModel(),
    'minimax-h3-r2v-singularity-v3': createMinimaxH3SingularityV3Model(),
    'minimax-h3-r2v-turbo': {
      id: 'minimax-h3-ref2va-fp8_r2v_turbo',
      name: 'MiniMax H3 Ref2VA FP8 Turbo R2V',
      description:
        'Four-step multi-reference video with jointly generated stereo audio; at least one image or video reference',
      workflowType: 'r2v',
      defaultWidth: 960,
      defaultHeight: 544,
      minWidth: 32,
      maxWidth: 1344,
      minHeight: 32,
      maxHeight: 1344,
      dimensionStep: 32,
      maxPixels: 522240,
      defaultSteps: 4,
      minSteps: 4,
      maxSteps: 4,
      defaultGuidance: 1.0,
      minGuidance: 1.0,
      maxGuidance: 1.0,
      defaultComfySampler: 'euler',
      allowedComfySamplers: ['euler'],
      defaultComfyScheduler: 'simple',
      allowedComfySchedulers: ['simple'],
      minFrames: MINIMAX_H3_MIN_FRAMES,
      maxFrames: MINIMAX_H3_MAX_FRAMES,
      defaultFrames: MINIMAX_H3_BASE_FRAMES,
      frameStep: MINIMAX_H3_FRAME_STEP,
      frameBase: MINIMAX_H3_BASE_FRAMES,
      defaultFps: MINIMAX_H3_FPS,
      allowedFps: [MINIMAX_H3_FPS],
      minDuration: MINIMAX_H3_MIN_DURATION,
      maxDuration: MINIMAX_H3_MAX_DURATION,
      isLightning: true,
      isComfyModel: true,
      hasAudio: true,
      supportsNegativePrompt: false,
      requiresVisualReference: true,
      maxReferenceImages: MINIMAX_H3_MAX_REFERENCE_IMAGES,
      maxReferenceVideos: MINIMAX_H3_MAX_REFERENCE_VIDEOS,
      maxReferenceAudios: MINIMAX_H3_MAX_REFERENCE_AUDIOS,
      maxReferenceFiles: MINIMAX_H3_MAX_REFERENCE_FILES
    }
  }
};

// ============================================
// Video Parameter Constraints
// ============================================

// Base constraints - note that frames.max may be overridden by model-specific maxFrames
// WAN models use 16/32 fps, LTX-2.3 supports 1-60 fps (native, not interpolated)
// LTX-2.3 supports up to 4K (3840x3840) with VRAM-based restrictions enforced server-side
export const VIDEO_CONSTRAINTS = {
  width: { min: 416, max: 3840, default: 832, step: 16 },
  height: { min: 416, max: 3840, default: 480, step: 16 },
  frames: { min: 17, max: 505, default: 81 }, // WAN max: 161/321, LTX-2.3 max: 257/505
  fps: { min: 1, max: 60, default: 25 }, // LTX-2.3: 1-60, WAN: 16/32 (model-specific overrides)
  shift: { min: 1.0, max: 8.0, default: 8.0, step: 0.1 },
  // Guidance ranges differ by model type:
  // WAN Quality: min: 1.5, max: 8.0
  // WAN Lightning: min: 0.7, max: 1.6
  // LTX-2.3 Quality: min: 2.0, max: 7.0
  // LTX-2.3 Distilled: min: 1.0, max: 2.0
  guidance: {
    quality: { min: 1.5, max: 8.0, step: 0.01 },
    lightning: { min: 0.7, max: 1.6, step: 0.01 }
  }
};

/**
 * Ensure dimensions are divisible by 16 (video encoder requirement).
 * @param {number} width - Input width
 * @param {number} height - Input height
 * @returns {{width: number, height: number}} Adjusted dimensions
 */
export function ensureDimensionsDivisibleBy16(width, height) {
  return {
    width: Math.floor(width / 16) * 16,
    height: Math.floor(height / 16) * 16
  };
}

/**
 * Process image for video generation - auto-resize if needed.
 * Handles dimension requirements (min/max, divisible by 16).
 *
 * @param {string} imagePath - Path to the image file
 * @param {number} frames - Target number of frames (unused, kept for API compatibility)
 * @param {Object} options - Optional overrides
 * @param {number} options.targetWidth - Target width (optional, auto-detected if not provided)
 * @param {number} options.targetHeight - Target height (optional, auto-detected if not provided)
 * @param {number} options.dimensionStep - Dimension alignment step (default: 16, use 64 for LTX-2.3)
 * @returns {Promise<{buffer: Buffer, width: number, height: number, wasResized: boolean, originalWidth: number, originalHeight: number}>}
 */
export async function processImageForVideo(imagePath, frames, options = {}) {
  // Get original dimensions
  const dimensions = imageSize(fs.readFileSync(imagePath));
  if (!dimensions.width || !dimensions.height) {
    throw new Error('Could not read image dimensions');
  }

  const originalWidth = dimensions.width;
  const originalHeight = dimensions.height;

  let targetWidth = options.targetWidth || originalWidth;
  let targetHeight = options.targetHeight || originalHeight;
  let needsResize = false;
  let resizeReason = '';
  const step = options.dimensionStep || 16;

  const maxDimension = VIDEO_CONSTRAINTS.width.max;

  // Check if image exceeds maximum dimensions
  if (targetWidth > maxDimension || targetHeight > maxDimension) {
    needsResize = true;
    resizeReason = 'exceeds max';

    // Calculate scaling factor to fit within max dimensions while maintaining aspect ratio
    const scaleFactor = Math.min(maxDimension / targetWidth, maxDimension / targetHeight);

    targetWidth = Math.floor(targetWidth * scaleFactor);
    targetHeight = Math.floor(targetHeight * scaleFactor);
  }

  // Check if image is below minimum dimensions
  if (targetWidth < VIDEO_CONSTRAINTS.width.min || targetHeight < VIDEO_CONSTRAINTS.height.min) {
    needsResize = true;
    if (!resizeReason) resizeReason = 'below minimum';

    // Calculate scaling factor to meet minimum dimensions while maintaining aspect ratio
    const scaleFactor = Math.max(
      VIDEO_CONSTRAINTS.width.min / targetWidth,
      VIDEO_CONSTRAINTS.height.min / targetHeight
    );

    targetWidth = Math.floor(targetWidth * scaleFactor);
    targetHeight = Math.floor(targetHeight * scaleFactor);

    // Ensure we don't exceed max dimensions after upscaling
    if (targetWidth > maxDimension || targetHeight > maxDimension) {
      const downscaleFactor = Math.min(maxDimension / targetWidth, maxDimension / targetHeight);
      targetWidth = Math.floor(targetWidth * downscaleFactor);
      targetHeight = Math.floor(targetHeight * downscaleFactor);
    }
  }

  // Ensure dimensions are divisible by step (16 for WAN, 64 for LTX-2.3)
  const alignedWidth = Math.floor(targetWidth / step) * step;
  const alignedHeight = Math.floor(targetHeight / step) * step;

  // Check if alignment changed dimensions
  if (alignedWidth !== targetWidth || alignedHeight !== targetHeight) {
    needsResize = true;
    if (!resizeReason) resizeReason = 'alignment';
  }

  targetWidth = alignedWidth;
  targetHeight = alignedHeight;

  // Ensure dimensions don't go below minimum after alignment
  if (targetWidth < VIDEO_CONSTRAINTS.width.min) {
    targetWidth = Math.ceil(VIDEO_CONSTRAINTS.width.min / step) * step;
    needsResize = true;
  }
  if (targetHeight < VIDEO_CONSTRAINTS.height.min) {
    targetHeight = Math.ceil(VIDEO_CONSTRAINTS.height.min / step) * step;
    needsResize = true;
  }

  let imageBuffer;

  if (needsResize || targetWidth !== originalWidth || targetHeight !== originalHeight) {
    log(
      '🔄',
      `Resizing image from ${originalWidth}x${originalHeight} to ${targetWidth}x${targetHeight}`
    );

    // Use sharp to resize the image with "cover" mode (fill target area, crop overflow)
    // This scales the image to cover the entire target dimensions, cropping if needed
    imageBuffer = await sharp(imagePath)
      .resize(targetWidth, targetHeight, {
        fit: 'cover', // Scale to cover entire target area, crop overflow
        position: 'center', // Center the crop
        withoutEnlargement: false // Allow enlargement if needed
      })
      .toBuffer();

    needsResize = true;
  } else {
    // No resize needed, just read the original file
    imageBuffer = fs.readFileSync(imagePath);
  }

  return {
    buffer: imageBuffer,
    width: targetWidth,
    height: targetHeight,
    wasResized: needsResize,
    originalWidth,
    originalHeight
  };
}

// ============================================
// Sampler and Scheduler Options
// ============================================

/**
 * Create a lightweight SDK connection for fetching model options.
 * This can be used early in the workflow before the full SDK is created.
 * @param {Object} credentials - Auth credentials ({ apiKey } or { username, password })
 * @returns {Promise<Object>} SDK instance
 */
export async function createSogniConnection(credentials) {
  // Load optional configuration from environment
  const testnet = process.env.SOGNI_TESTNET === 'true';
  const socketEndpoint = process.env.SOGNI_SOCKET_ENDPOINT;
  const restEndpoint = process.env.SOGNI_REST_ENDPOINT;

  if (testnet) {
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
  }

  const clientConfig = {
    appId: exampleAppId('workflow-options'),
    network: 'fast'
  };

  if (credentials.apiKey) clientConfig.apiKey = credentials.apiKey;
  if (testnet) clientConfig.testnet = testnet;
  if (socketEndpoint) clientConfig.socketEndpoint = socketEndpoint;
  if (restEndpoint) clientConfig.restEndpoint = restEndpoint;

  const sogni = await SogniClient.createInstance(clientConfig);
  if (!credentials.apiKey) {
    await sogni.account.login(credentials.username, credentials.password);
  }
  await sogni.projects.waitForModels();

  return sogni;
}

/**
 * Get sampler options from the SDK's model options API
 * @param {Object} sogni - Sogni SDK instance
 * @param {string} modelId - Model ID to get options for
 * @returns {Promise<Object|null>} Sampler options { allowed: string[], default: string } or null
 */
export async function getSamplerOptions(sogni, modelId) {
  try {
    const modelOptions = await sogni.projects.getModelOptions(modelId);
    return modelOptions.sampler;
  } catch (e) {
    console.warn(`Warning: Could not fetch sampler options for ${modelId}: ${e.message}`);
    return null;
  }
}

/**
 * Get scheduler options from the SDK's model options API
 * @param {Object} sogni - Sogni SDK instance
 * @param {string} modelId - Model ID to get options for
 * @returns {Promise<Object|null>} Scheduler options { allowed: string[], default: string } or null
 */
export async function getSchedulerOptions(sogni, modelId) {
  try {
    const modelOptions = await sogni.projects.getModelOptions(modelId);
    return modelOptions.scheduler;
  } catch (e) {
    console.warn(`Warning: Could not fetch scheduler options for ${modelId}: ${e.message}`);
    return null;
  }
}

/**
 * Get default sampler from SDK's model options API
 * @param {Object} sogni - Sogni SDK instance
 * @param {string} modelId - Model ID to get default for
 * @returns {Promise<string|null>} Default sampler ID or null
 */
export async function getDefaultSampler(sogni, modelId) {
  try {
    const modelOptions = await sogni.projects.getModelOptions(modelId);
    return modelOptions.sampler.default;
  } catch (e) {
    return null;
  }
}

/**
 * Get default scheduler from SDK's model options API
 * @param {Object} sogni - Sogni SDK instance
 * @param {string} modelId - Model ID to get default for
 * @returns {Promise<string|null>} Default scheduler ID or null
 */
export async function getDefaultScheduler(sogni, modelId) {
  try {
    const modelOptions = await sogni.projects.getModelOptions(modelId);
    return modelOptions.scheduler.default;
  } catch (e) {
    return null;
  }
}

// ============================================
// Interactive Prompts
// ============================================

/**
 * Ask a single question and return the answer
 */
export async function askQuestion(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(typeof answer === 'string' ? answer.trim() : '');
    });
  });
}

/**
 * Ask for a multi-line prompt. User can paste text with linebreaks.
 * Input ends when user presses Enter on an empty line (double Enter).
 * @param {string} question - The question/instruction to display
 * @param {string} defaultValue - Default value if user enters nothing
 * @returns {Promise<string>} The collected multi-line text
 */
export async function askMultilinePrompt(
  question,
  defaultValue = '',
  { consecutiveEmptyLinesToEnd = 1 } = {}
) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  console.log(question);
  if (consecutiveEmptyLinesToEnd > 1) {
    console.log(
      `  (Paste or type text. Press Enter ${consecutiveEmptyLinesToEnd} times on a blank line to finish, or Enter once for default)`
    );
  } else {
    console.log(
      '  (Paste or type your prompt. Press Enter twice to finish, or Enter once for default)'
    );
  }
  if (defaultValue) {
    const flat = defaultValue.replace(/\n+/g, ' ').trim();
    console.log(`  Default: "${flat}"`);
  }
  console.log();

  return new Promise((resolve) => {
    const lines = [];
    let emptyLineCount = 0;

    rl.on('line', (line) => {
      if (line === '') {
        emptyLineCount++;
        // If first line is empty and we have no content, use default
        if (lines.length === 0 && emptyLineCount === 1) {
          rl.close();
          resolve(defaultValue);
          return;
        }
        // End input after enough consecutive empty lines
        if (emptyLineCount >= consecutiveEmptyLinesToEnd && lines.length > 0) {
          rl.close();
          const result = lines.join('\n').trim();
          resolve(result || defaultValue);
          return;
        }
      } else {
        // Preserve blank lines that appeared between content
        for (let i = 0; i < emptyLineCount; i++) {
          lines.push('');
        }
        emptyLineCount = 0;
        lines.push(line);
      }
    });

    rl.on('close', () => {
      // Handle Ctrl+D / EOF
      if (lines.length > 0) {
        resolve(lines.join('\n').trim());
      } else {
        resolve(defaultValue);
      }
    });
  });
}

/**
 * Interactively pick an image file from test-assets or images directory
 * @param {string|null} defaultImage - Image path provided via CLI
 * @param {string} label - Label for the image type (e.g., 'input image', 'reference image')
 * @returns {Promise<string>} Selected image path
 */
export async function pickImageFile(defaultImage = null, label = 'input image') {
  // If image was provided via CLI and exists, use it
  if (defaultImage && fs.existsSync(defaultImage)) {
    return defaultImage;
  }

  // If not TTY, error out
  if (!process.stdin.isTTY) {
    throw new Error(
      `No ${label} found. Use --image <path> to specify an image or run interactively.`
    );
  }

  // Scan directories for image files
  const scanDirs = ['./test-assets', './images'];
  let allImages = [];

  for (const scanDir of scanDirs) {
    if (fs.existsSync(scanDir)) {
      const files = fs
        .readdirSync(scanDir)
        .filter((f) => /\.(jpg|jpeg|png|webp)$/i.test(f))
        .map((f) => ({ file: f, dir: scanDir, path: path.join(scanDir, f) }));
      allImages = allImages.concat(files);
    }
  }

  if (allImages.length === 0) {
    throw new Error(
      `No image files found in test-assets or images directories. Please place an image file there or use --image <path>.`
    );
  }

  console.log(`\n🖼️  Select ${label}:\n`);
  allImages.forEach((img, i) => {
    console.log(`  ${i + 1}. ${img.path}`);
  });
  console.log();

  const answer = await askQuestion(`Enter choice [1-${allImages.length}]: `);
  const choice = parseInt(answer, 10);

  if (isNaN(choice) || choice < 1 || choice > allImages.length) {
    // Default to first image
    console.log(`  → Using ${allImages[0].path}\n`);
    return allImages[0].path;
  }

  const selectedPath = allImages[choice - 1].path;
  console.log(`  → Using ${selectedPath}\n`);
  return selectedPath;
}

/**
 * Interactively pick an audio file from test-assets directory
 * @param {string|null} defaultAudio - Audio path provided via CLI
 * @param {string} label - Label for the audio type
 * @returns {Promise<string>} Selected audio path
 */
export async function pickAudioFile(defaultAudio = null, label = 'audio file') {
  // If audio was provided via CLI and exists, use it
  if (defaultAudio && fs.existsSync(defaultAudio)) {
    return defaultAudio;
  }

  // If not TTY, error out
  if (!process.stdin.isTTY) {
    throw new Error(
      `No ${label} found. Use --audio <path> to specify an audio file or run interactively.`
    );
  }

  // Scan test-assets for audio files
  const scanDir = './test-assets';
  if (!fs.existsSync(scanDir)) {
    throw new Error(`Directory ${scanDir} not found. Please create it and add audio files.`);
  }

  const audioFiles = fs
    .readdirSync(scanDir)
    .filter((f) => /\.(mp3|wav|m4a|ogg|flac)$/i.test(f))
    .sort();

  if (audioFiles.length === 0) {
    throw new Error(
      `No audio files found in ${scanDir}. Please add an audio file or use --audio <path>.`
    );
  }

  console.log(`\n🔊 Select ${label}:\n`);
  audioFiles.forEach((file, i) => {
    console.log(`  ${i + 1}. ${path.join(scanDir, file)}`);
  });
  console.log();

  const answer = await askQuestion(`Enter choice [1-${audioFiles.length}]: `);
  const choice = parseInt(answer, 10);

  if (isNaN(choice) || choice < 1 || choice > audioFiles.length) {
    // Default to first audio
    const defaultPath = path.join(scanDir, audioFiles[0]);
    console.log(`  → Using ${defaultPath}\n`);
    return defaultPath;
  }

  const selectedPath = path.join(scanDir, audioFiles[choice - 1]);
  console.log(`  → Using ${selectedPath}\n`);
  return selectedPath;
}

/**
 * Interactively pick a video file from test-assets directory
 * @param {string|null} defaultVideo - Video path provided via CLI
 * @param {string} label - Label for the video type
 * @returns {Promise<string>} Selected video path
 */
export async function pickVideoFile(defaultVideo = null, label = 'video file') {
  // If video was provided via CLI and exists, use it
  if (defaultVideo && fs.existsSync(defaultVideo)) {
    return defaultVideo;
  }

  // If not TTY, error out
  if (!process.stdin.isTTY) {
    throw new Error(
      `No ${label} found. Use --video <path> to specify a video file or run interactively.`
    );
  }

  // Scan test-assets for video files
  const scanDir = './test-assets';
  if (!fs.existsSync(scanDir)) {
    throw new Error(`Directory ${scanDir} not found. Please create it and add video files.`);
  }

  const videoFiles = fs
    .readdirSync(scanDir)
    .filter((f) => /\.(mp4|mov|avi|webm|mkv)$/i.test(f))
    .sort();

  if (videoFiles.length === 0) {
    throw new Error(
      `No video files found in ${scanDir}. Please add a video file or use --video <path>.`
    );
  }

  console.log(`\n🎬 Select ${label}:\n`);
  videoFiles.forEach((file, i) => {
    console.log(`  ${i + 1}. ${path.join(scanDir, file)}`);
  });
  console.log();

  const answer = await askQuestion(`Enter choice [1-${videoFiles.length}]: `);
  const choice = parseInt(answer, 10);

  if (isNaN(choice) || choice < 1 || choice > videoFiles.length) {
    // Default to first video
    const defaultPath = path.join(scanDir, videoFiles[0]);
    console.log(`  → Using ${defaultPath}\n`);
    return defaultPath;
  }

  const selectedPath = path.join(scanDir, videoFiles[choice - 1]);
  console.log(`  → Using ${selectedPath}\n`);
  return selectedPath;
}

/**
 * Display a numbered list of models and prompt user to select one
 * @param {Object} models - Object with model keys and model configs
 * @param {string} defaultKey - Default model key if user presses Enter
 * @returns {Promise<{key: string, config: Object}>} Selected model key and config
 */
export async function selectModel(models, defaultKey = null) {
  const modelKeys = Object.keys(models);
  const defaultIndex = defaultKey ? modelKeys.indexOf(defaultKey) + 1 : 1;

  console.log('\n📦 Select Model:\n');
  modelKeys.forEach((key, index) => {
    const model = models[key];
    const marker = defaultKey && key === defaultKey ? ' (default)' : '';
    console.log(`  ${index + 1}. ${model.name}${marker}`);
    if (model.description) {
      console.log(`     ${model.description}`);
    }
  });
  console.log();

  const choice = await askQuestion(
    `Enter choice [1-${modelKeys.length}] (default: ${defaultIndex}): `
  );
  const choiceNum = parseInt(choice.trim(), 10);

  if (choiceNum >= 1 && choiceNum <= modelKeys.length) {
    const key = modelKeys[choiceNum - 1];
    return { key, config: models[key] };
  }

  // Default selection
  const key = defaultKey || modelKeys[0];
  return { key, config: models[key] };
}

/**
 * Prompt for core options common to all workflows
 * @param {Object} options - Current options object
 * @param {Object} modelConfig - Selected model configuration
 * @param {Object} config - Additional configuration (defaultPrompt, isVideo, etc.)
 * @returns {Promise<Object>} Updated options
 */
export async function promptCoreOptions(options, modelConfig, config = {}) {
  const { defaultPrompt = '', isVideo = false, sourceAspectRatio = null } = config;

  // Prompt - use multi-line input to support pasted prompts with linebreaks
  if (!options.prompt) {
    console.log();
    options.prompt = await askMultilinePrompt('📝 Enter your prompt:', defaultPrompt);
  }

  // Width - use model-specific constraints if available
  const defaultWidth =
    modelConfig.defaultWidth || (isVideo ? VIDEO_CONSTRAINTS.width.default : 1024);
  const minWidth = modelConfig.minWidth || VIDEO_CONSTRAINTS.width.min;
  const maxWidth = modelConfig.maxWidth || VIDEO_CONSTRAINTS.width.max;
  const dimensionStep = modelConfig.dimensionStep || VIDEO_CONSTRAINTS.width.step || 16;
  const widthRange = isVideo
    ? ` (${minWidth}-${maxWidth}, step ${dimensionStep})`
    : maxWidth
      ? ` (max: ${maxWidth})`
      : '';
  const widthInput = await askQuestion(`Width${widthRange} (default: ${defaultWidth}): `);
  let userChangedWidth = false;
  if (widthInput.trim()) {
    const w = parseInt(widthInput.trim(), 10);
    modelConfig.validateSide?.(w, minWidth, maxWidth);
    if (!isNaN(w) && w > 0) {
      // Round to nearest step
      let adjustedWidth = Math.round(w / dimensionStep) * dimensionStep;
      adjustedWidth = Math.max(minWidth, Math.min(maxWidth, adjustedWidth));
      options.width = adjustedWidth;
      userChangedWidth = true;
    }
  }
  if (!options.width) options.width = defaultWidth;

  // Height - use model-specific constraints if available
  // If user changed width and we have source aspect ratio, suggest proportional height
  let defaultHeight =
    modelConfig.defaultHeight || (isVideo ? VIDEO_CONSTRAINTS.height.default : 1024);
  if (userChangedWidth && sourceAspectRatio) {
    // Calculate proportional height based on new width
    let proportionalHeight =
      Math.round(options.width / sourceAspectRatio / dimensionStep) * dimensionStep;
    const minHeight = modelConfig.minHeight || VIDEO_CONSTRAINTS.height.min;
    const maxHeight = modelConfig.maxHeight || VIDEO_CONSTRAINTS.height.max;
    proportionalHeight = Math.max(minHeight, Math.min(maxHeight, proportionalHeight));
    defaultHeight = proportionalHeight;
  }
  const minHeight = modelConfig.minHeight || VIDEO_CONSTRAINTS.height.min;
  const maxHeight = modelConfig.maxHeight || VIDEO_CONSTRAINTS.height.max;
  const heightRange = isVideo
    ? ` (${minHeight}-${maxHeight}, step ${dimensionStep})`
    : maxHeight
      ? ` (max: ${maxHeight})`
      : '';
  const heightInput = await askQuestion(`Height${heightRange} (default: ${defaultHeight}): `);
  if (heightInput.trim()) {
    const h = parseInt(heightInput.trim(), 10);
    modelConfig.validateSide?.(h, minHeight, maxHeight);
    if (!isNaN(h) && h > 0) {
      // Round to nearest step
      let adjustedHeight = Math.round(h / dimensionStep) * dimensionStep;
      adjustedHeight = Math.max(minHeight, Math.min(maxHeight, adjustedHeight));
      options.height = adjustedHeight;
    }
  }
  if (!options.height) options.height = defaultHeight;

  return options;
}

/**
 * Prompt for video FPS selection
 * Should be called before promptVideoDuration so frame calculations use the selected FPS.
 * @param {Object} options - Current options object
 * @param {Object} modelConfig - Selected model configuration
 * @returns {Promise<Object>} Updated options with fps set
 */
export async function promptVideoFps(options, modelConfig = {}) {
  const defaultFps = modelConfig.defaultFps || VIDEO_CONSTRAINTS.fps.default;
  const hasRangeFps = modelConfig.minFps !== undefined && modelConfig.maxFps !== undefined;

  console.log('\n🎞️  Select frame rate (FPS):\n');

  if (hasRangeFps) {
    // Range-based FPS (LTX-2.3 models: 1-60)
    // Build menu with common options, including defaultFps if not already present
    let menuFps = [24, 25, 30, 50, 60].filter(
      (f) => f >= modelConfig.minFps && f <= modelConfig.maxFps
    );

    // If defaultFps (e.g., from source video) isn't in the list, add it and sort
    if (
      defaultFps >= modelConfig.minFps &&
      defaultFps <= modelConfig.maxFps &&
      !menuFps.includes(defaultFps)
    ) {
      menuFps.push(defaultFps);
      menuFps.sort((a, b) => a - b);
    }

    const defaultIndex = menuFps.indexOf(defaultFps);

    menuFps.forEach((f, i) => {
      const marker = f === defaultFps ? ' (recommended from source)' : '';
      console.log(`  ${i + 1}. ${f} fps${marker}`);
    });
    console.log(`  ${menuFps.length + 1}. Custom (${modelConfig.minFps}-${modelConfig.maxFps})`);
    console.log();

    const choice = await askQuestion(
      `Enter choice [1-${menuFps.length + 1}] (default: ${defaultIndex + 1}): `
    );
    const choiceNum = parseInt(choice.trim(), 10);

    if (!isNaN(choiceNum) && choiceNum >= 1 && choiceNum <= menuFps.length) {
      options.fps = menuFps[choiceNum - 1];
    } else if (choiceNum === menuFps.length + 1) {
      // Custom FPS
      const customInput = await askQuestion(
        `Enter FPS (${modelConfig.minFps}-${modelConfig.maxFps}): `
      );
      const customFps = parseInt(customInput.trim(), 10);
      if (!isNaN(customFps) && customFps >= modelConfig.minFps && customFps <= modelConfig.maxFps) {
        options.fps = customFps;
      } else {
        console.log(`    (invalid, using default ${defaultFps})`);
        options.fps = defaultFps;
      }
    } else {
      options.fps = defaultFps;
    }
  } else if (modelConfig.allowedFps) {
    // Array-based FPS (WAN models: 16/32)
    const defaultIndex = modelConfig.allowedFps.indexOf(defaultFps);

    modelConfig.allowedFps.forEach((f, i) => {
      const marker = f === defaultFps ? ' (default)' : '';
      console.log(`  ${i + 1}. ${f} fps${marker}`);
    });
    console.log();

    const choice = await askQuestion(
      `Enter choice [1-${modelConfig.allowedFps.length}] (default: ${defaultIndex + 1}): `
    );
    const choiceNum = parseInt(choice.trim(), 10);

    if (!isNaN(choiceNum) && choiceNum >= 1 && choiceNum <= modelConfig.allowedFps.length) {
      options.fps = modelConfig.allowedFps[choiceNum - 1];
    } else {
      options.fps = defaultFps;
    }
  } else {
    options.fps = defaultFps;
  }

  console.log(`  → Using ${options.fps} fps\n`);
  return options;
}

/**
 * Prompt for video-specific duration with user-friendly menu
 * @param {Object} options - Current options object
 * @param {Object} modelConfig - Selected model configuration (optional)
 * @param {Object} config - Additional configuration
 * @param {number} config.maxDuration - Maximum duration in seconds (default: 20)
 * @returns {Promise<Object>} Updated options with frames calculated
 */
export async function promptVideoDuration(options, modelConfig = {}, config = {}) {
  const fps = options.fps || modelConfig.defaultFps || VIDEO_CONSTRAINTS.fps.default;
  const maxDurationLimit = config.maxDuration || 20; // Default 20s max

  // Use model-specific frame limits if available
  const maxFrames = modelConfig.maxFrames || VIDEO_CONSTRAINTS.frames.max;
  const minFrames = modelConfig.minFrames || VIDEO_CONSTRAINTS.frames.min;
  const frameStep = modelConfig.frameStep || 1;

  // Determine model type for frame calculation
  // WAN models: always generate at 16fps (fps param is for post-render interpolation)
  // LTX-2.3 models: generate at actual fps with frame step constraint
  const modelId = modelConfig.id || '';
  const isWan = isWanModel(modelId);

  // For duration calculations, WAN always uses 16fps internally
  const effectiveFps = isWan ? 16 : fps;

  /**
   * Convert duration to valid frame count.
   *
   * WAN 2.2 Models: Always use 16fps for calculation (fps is interpolation only)
   * LTX-2.3 Models: Use actual fps, snap to frame step constraint (1 + n*8)
   */
  function durationToFrames(durationSec) {
    let frames = Math.round(durationSec * effectiveFps) + 1;
    if (frameStep > 1) {
      // LTX-2.3: Round to nearest n*frameStep + 1
      const n = Math.round((frames - 1) / frameStep);
      frames = n * frameStep + 1;
    }
    return Math.max(minFrames, Math.min(maxFrames, frames));
  }

  // Calculate min/max duration based on valid frame counts
  // Use effectiveFps (16 for WAN, actual for LTX-2.3)
  const minDurationExact = (minFrames - 1) / effectiveFps;
  const maxDurationExact = (maxFrames - 1) / effectiveFps;

  // Apply max duration limit (default 20s)
  const effectiveMaxDuration = Math.min(maxDurationExact, maxDurationLimit);

  // Generate duration options based on model constraints
  // Build options that map to unique frame counts (no duplicates)
  let durationOptions = [];
  let seenFrames = new Set();

  // Start from actual minimum duration (rounded up) to max duration (capped)
  const startDuration = Math.ceil(minDurationExact);
  const endDuration = Math.floor(effectiveMaxDuration);

  // Generate candidates: every second from min to 10s, then every 2s after that
  let candidateDurations = [];
  for (let d = startDuration; d <= Math.min(10, endDuration); d++) {
    candidateDurations.push(d);
  }
  for (let d = 12; d <= endDuration; d += 2) {
    candidateDurations.push(d);
  }

  for (const d of candidateDurations) {
    const frames = durationToFrames(d);
    // Only add if within bounds AND maps to a new frame count
    if (frames >= minFrames && frames <= maxFrames && !seenFrames.has(frames)) {
      seenFrames.add(frames);
      durationOptions.push(d);
    }
  }

  // Default to first option if list is empty
  if (durationOptions.length === 0) {
    durationOptions = [Math.round(minDurationExact)];
  }

  // Find default: audio duration (for audio-driven workflows) > model's defaultFrames > first option
  let defaultDuration;
  if (config.audioDuration) {
    // For audio-driven workflows, default to the closest duration that fits the audio length
    const targetDuration = Math.floor(config.audioDuration);
    // Find the closest available option that doesn't exceed the audio length
    const candidates = durationOptions.filter((d) => d <= targetDuration);
    defaultDuration =
      candidates.length > 0 ? candidates[candidates.length - 1] : durationOptions[0];
  } else if (modelConfig.defaultFrames) {
    defaultDuration = Math.round((modelConfig.defaultFrames - 1) / effectiveFps);
  } else {
    defaultDuration = durationOptions[0];
  }
  const defaultIndex =
    durationOptions.indexOf(defaultDuration) !== -1 ? durationOptions.indexOf(defaultDuration) : 0;

  console.log('\n⏱️  Select video duration:\n');
  durationOptions.forEach((d, i) => {
    const frames = durationToFrames(d);
    // For display, use effectiveFps to show actual duration
    const actualDuration = (frames - 1) / effectiveFps;
    const marker = i === defaultIndex ? ' (default)' : '';
    console.log(
      `  ${i + 1}. ${d}s → ${frames} frames (${actualDuration.toFixed(1)}s actual)${marker}`
    );
  });
  console.log(`  ${durationOptions.length + 1}. Custom duration`);
  console.log();

  const choice = await askQuestion(
    `Enter choice [1-${durationOptions.length + 1}] (default: ${defaultIndex + 1}): `
  );
  let duration;

  const choiceNum = parseInt(choice.trim(), 10);

  if (!isNaN(choiceNum) && choiceNum >= 1 && choiceNum <= durationOptions.length) {
    duration = durationOptions[choiceNum - 1];
  } else if (choiceNum === durationOptions.length + 1) {
    // Custom duration (capped at max duration limit)
    const minDur = Math.floor(minDurationExact);
    const maxDur = Math.floor(effectiveMaxDuration);
    const customInput = await askQuestion(`Enter duration in seconds (${minDur}-${maxDur}): `);
    duration = Math.min(
      maxDur,
      Math.max(minDur, parseFloat(customInput.trim()) || defaultDuration)
    );
  } else {
    // Default selection
    duration = durationOptions[defaultIndex];
  }

  // Convert duration to valid frame count
  const frames = durationToFrames(duration);
  options.frames = frames;
  options.duration = (frames - 1) / effectiveFps; // Store actual duration based on model type

  // Display message explains the model behavior
  if (isWan && fps !== 16) {
    console.log(
      `  → ${options.duration.toFixed(1)} seconds = ${frames} frames (generated at 16fps, output at ${fps}fps via interpolation)\n`
    );
  } else {
    console.log(`  → ${options.duration.toFixed(1)} seconds = ${frames} frames at ${fps} FPS\n`);
  }

  return options;
}

/**
 * Prompt for advanced options
 * @param {Object} options - Current options object
 * @param {Object} modelConfig - Selected model configuration
 * @param {Object} config - Additional configuration (isVideo, sogni, etc.)
 * @returns {Promise<Object>} Updated options
 */
export async function promptAdvancedOptions(options, modelConfig, config = {}) {
  const { isVideo = false, sogni = null } = config;

  console.log('\n🔧 Advanced Options\n');

  // Video-specific advanced options (FPS is now asked before duration via promptVideoFps)
  // Only show shift prompt for models that use it (WAN models have defaultShift, LTX-2.3 models don't)
  if (isVideo && modelConfig.defaultShift !== undefined) {
    // Shift
    const defaultShift = modelConfig.defaultShift || VIDEO_CONSTRAINTS.shift.default;
    const shiftInput = await askQuestion(
      `  Shift (motion intensity, ${VIDEO_CONSTRAINTS.shift.min}-${VIDEO_CONSTRAINTS.shift.max}, default: ${defaultShift}): `
    );
    if (shiftInput.trim()) {
      const s = parseFloat(shiftInput.trim());
      if (s >= VIDEO_CONSTRAINTS.shift.min && s <= VIDEO_CONSTRAINTS.shift.max) {
        options.shift = s;
      }
    }
    if (options.shift === undefined) options.shift = defaultShift;
  }

  if (!modelConfig.isExternalAPI && modelConfig !== MODELS.image['ming-image-design']) {
    // Steps
    const defaultSteps = modelConfig.defaultSteps || 20;
    const minSteps = modelConfig.minSteps || 1;
    const maxSteps = modelConfig.maxSteps || 50;
    const stepsInput = await askQuestion(
      `Steps (${minSteps}-${maxSteps}, default: ${defaultSteps}): `
    );
    if (stepsInput.trim()) {
      const s = parseInt(stepsInput.trim(), 10);
      if (!isNaN(s) && s >= minSteps && s <= maxSteps) {
        options.steps = s;
      } else if (!isNaN(s)) {
        // Clamp to valid range
        options.steps = Math.max(minSteps, Math.min(maxSteps, s));
        console.log(`    (clamped to ${options.steps})`);
      }
    }
    if (options.steps === undefined) options.steps = defaultSteps;

    // Guidance (if supported by model)
    if (modelConfig.supportsGuidance !== false) {
      // Use model-specific guidance ranges
      const defaultGuidance = modelConfig.defaultGuidance || 4.0;
      const minGuidance = modelConfig.minGuidance || 1.5;
      const maxGuidance = modelConfig.maxGuidance || 8.0;
      const guidanceInput = await askQuestion(
        `Guidance scale (${minGuidance}-${maxGuidance}, default: ${defaultGuidance}): `
      );
      if (guidanceInput.trim()) {
        const g = parseFloat(guidanceInput.trim());
        if (!isNaN(g) && g >= minGuidance && g <= maxGuidance) {
          options.guidance = g;
        } else if (!isNaN(g)) {
          // Clamp to valid range
          options.guidance = Math.max(minGuidance, Math.min(maxGuidance, g));
          console.log(`    (clamped to ${options.guidance})`);
        }
      }
      if (options.guidance === undefined) options.guidance = defaultGuidance;
    }

    // Sampler - fetch dynamic options from SDK if available, fall back to model config
    let samplerData = null;
    if (sogni && modelConfig.id) {
      samplerData = await getSamplerOptions(sogni, modelConfig.id);
    }

    // Use dynamic options, then model config, then empty
    const availableSamplers = samplerData?.allowed || modelConfig.allowedComfySamplers || [];
    const defaultSampler =
      samplerData?.default ||
      modelConfig.defaultComfySampler ||
      modelConfig.defaultSampler ||
      'euler';

    if (availableSamplers.length > 0) {
      const defaultSamplerIdx = availableSamplers.indexOf(defaultSampler) + 1;

      console.log('\n  Samplers:');
      availableSamplers.forEach((sampler, i) => {
        const marker = sampler === defaultSampler ? ' (default)' : '';
        console.log(`    ${i + 1}. ${sampler}${marker}`);
      });
      const samplerInput = await askQuestion(
        `  Select sampler (default: ${defaultSamplerIdx || 1} - ${defaultSampler}): `
      );
      if (samplerInput.trim()) {
        const idx = parseInt(samplerInput.trim(), 10) - 1;
        if (idx >= 0 && idx < availableSamplers.length) {
          options.sampler = availableSamplers[idx];
        }
      }
    }
    // Set default if not selected
    if (!options.sampler) {
      options.sampler = defaultSampler;
    }

    // Scheduler - fetch dynamic options from SDK if available, fall back to model config
    let schedulerData = null;
    if (sogni && modelConfig.id) {
      schedulerData = await getSchedulerOptions(sogni, modelConfig.id);
    }

    // Use dynamic options, then model config, then empty
    const availableSchedulers = schedulerData?.allowed || modelConfig.allowedComfySchedulers || [];
    const defaultScheduler =
      schedulerData?.default ||
      modelConfig.defaultComfyScheduler ||
      modelConfig.defaultScheduler ||
      'simple';

    if (availableSchedulers.length > 0) {
      const defaultSchedulerIdx = availableSchedulers.indexOf(defaultScheduler) + 1;

      console.log('\n  Schedulers:');
      availableSchedulers.forEach((scheduler, i) => {
        const marker = scheduler === defaultScheduler ? ' (default)' : '';
        console.log(`    ${i + 1}. ${scheduler}${marker}`);
      });
      const schedulerInput = await askQuestion(
        `  Select scheduler (default: ${defaultSchedulerIdx || 1} - ${defaultScheduler}): `
      );
      if (schedulerInput.trim()) {
        const idx = parseInt(schedulerInput.trim(), 10) - 1;
        if (idx >= 0 && idx < availableSchedulers.length) {
          options.scheduler = availableSchedulers[idx];
        }
      }
    }
    // Set default if not selected
    if (!options.scheduler) {
      options.scheduler = defaultScheduler;
    }
  }

  // Negative prompt
  if (isVideo || modelConfig.supportsNegativePrompt !== false) {
    const negativeInput = await askMultilinePrompt('\nNegative prompt (optional):', '');
    if (negativeInput.trim()) {
      options.negative = negativeInput.trim();
    }
  }

  // Seed
  console.log('\n  Seed (-1 for random, or specify a number for reproducible results)');
  const seedInput = await askQuestion('  Seed (default: -1): ');
  if (seedInput.trim()) {
    const seed = parseInt(seedInput.trim(), 10);
    if (!isNaN(seed)) {
      options.seed = seed;
    }
  }
  if (options.seed === undefined || options.seed === null) options.seed = -1;

  // Preview thumbnails (image workflows only)
  if (!isVideo) {
    console.log('\n  Preview thumbnails show generation progress (0 to disable)');
    const previewsInput = await askQuestion('  Number of preview thumbnails (default: 0): ');
    if (previewsInput.trim()) {
      const p = parseInt(previewsInput.trim(), 10);
      if (!isNaN(p) && p >= 0 && p <= 20) {
        options.previews = p;
      }
    }
    if (options.previews === undefined) options.previews = 0;
  }

  // Output format (image workflows only)
  if (!isVideo && !options.transparentBackground) {
    console.log('\n  Output Format:');
    console.log('    1. JPG - smaller files, lossy (default)');
    console.log('    2. PNG - larger files, lossless');
    const formatInput = await askQuestion('  Select output format (default: 1 - JPG): ');
    if (formatInput.trim() === '2' || formatInput.trim().toLowerCase() === 'png') {
      options.outputFormat = 'png';
    } else {
      options.outputFormat = 'jpg';
    }
  }

  return options;
}

/**
 * Prompt for batch count (number of images/videos to generate)
 * This should be called as the last question before job confirmation.
 * @param {Object} options - Current options object
 * @param {Object} config - Configuration options
 * @param {boolean} config.isVideo - Whether this is for video generation
 * @returns {Promise<Object>} Updated options
 */
/**
 * Prompt for ID-LoRA speaker identity audio (LTX-2.3 only).
 * Asks if the user wants to provide a ~5s reference audio clip for speaker identity transfer,
 * then prompts for the audio file and identity strength.
 *
 * Only applicable to LTX-2.3 models that are NOT a2v or ia2v workflows
 * (those already use referenceAudio for a different purpose).
 *
 * @param {Object} options - The options object to modify (sets identityAudio and audioIdentityStrength)
 * @param {Object} modelConfig - The model configuration object
 */
export async function promptIdentityAudio(options, modelConfig) {
  // Only offer for LTX-2.3 models, excluding a2v/ia2v (which already use referenceAudio)
  if (
    !modelConfig.id?.startsWith('ltx23-') ||
    modelConfig.id?.includes('_a2v') ||
    modelConfig.id?.includes('_ia2v')
  ) {
    return;
  }

  if (!options.interactive || options.identityAudio) {
    return;
  }

  const useIdentity = await askQuestion(
    '\nProvide reference audio for speaker identity (ID-LoRA)? [y/N]: '
  );
  if (useIdentity.toLowerCase() === 'y' || useIdentity.toLowerCase() === 'yes') {
    try {
      options.identityAudio = await pickAudioFile(
        null,
        'identity reference audio (~5s voice clip)'
      );
    } catch (error) {
      log('⚠️', `Could not select identity audio: ${error.message}`);
      return;
    }
    if (options.identityAudio && options.audioIdentityStrength === null) {
      const strengthInput = await askQuestion(
        '  Audio identity strength (0-10, default: 3.0, 0=disabled): '
      );
      if (strengthInput.trim()) {
        const s = parseFloat(strengthInput.trim());
        if (!isNaN(s) && s >= 0 && s <= 10) {
          options.audioIdentityStrength = s;
        }
      }
    }
  }
}

export async function promptBatchCount(options, config = {}) {
  const { isVideo = false } = config;
  const maxBatch = 512;
  const mediaType = isVideo ? 'videos' : 'images';

  console.log(`\n📦 Batch Size\n`);
  const batchInput = await askQuestion(
    `  Number of ${mediaType} to generate (1-${maxBatch}, default: 1): `
  );
  if (batchInput.trim()) {
    const b = parseInt(batchInput.trim(), 10);
    if (b >= 1 && b <= maxBatch) {
      options.batch = b;
    }
  }
  if (!options.batch) options.batch = 1;

  return options;
}

/**
 * Prompt for S2V-specific options (audio start, duration)
 * @param {Object} options - Current options object
 * @param {number} audioDuration - Detected audio duration in seconds
 * @returns {Promise<Object>} Updated options
 */
export async function promptS2VOptions(options, audioDuration) {
  console.log('\n🎵 Sound-to-Video Options\n');
  console.log(`  Detected audio duration: ${audioDuration.toFixed(1)}s`);

  // Audio start position
  const audioStartInput = await askQuestion(
    `  Audio start position in seconds (0-${audioDuration.toFixed(1)}s, default: 0): `
  );
  if (audioStartInput.trim()) {
    const s = parseFloat(audioStartInput.trim());
    if (!isNaN(s) && s >= 0 && s < audioDuration) {
      options.audioStart = s;
    }
  }
  if (options.audioStart === undefined) options.audioStart = 0;

  // Audio duration (how much of the audio to use)
  const maxAudioDuration = audioDuration - options.audioStart;
  const audioLengthInput = await askQuestion(
    `  Audio duration to use (0-${maxAudioDuration.toFixed(1)}s, default: auto from video length): `
  );
  if (audioLengthInput.trim()) {
    const d = parseFloat(audioLengthInput.trim());
    if (!isNaN(d) && d > 0 && d <= maxAudioDuration) {
      options.audioDuration = d;
    }
  }

  return options;
}

/**
 * Prompt for animate-replace specific options (SAM2 coordinates)
 * @param {Object} options - Current options object
 * @returns {Promise<Object>} Updated options
 */
export async function promptAnimateReplaceOptions(options) {
  console.log('\n🎯 Subject Selection (SAM2 Coordinates)\n');
  console.log('  Click coordinates tell SAM2 which subject to replace.');
  console.log('  NOTE: Coordinates are in PIXELS at workflow resolution (832x1216).');
  console.log('  Leave empty to use workflow default (center of frame).');

  const coordsInput = await askQuestion('  Subject coordinates in pixels (default: center): ');
  if (coordsInput.trim()) {
    const parts = coordsInput.trim().split(',');
    if (parts.length >= 2) {
      const x = parseFloat(parts[0]);
      const y = parseFloat(parts[1]);
      if (!isNaN(x) && !isNaN(y) && x >= 0 && y >= 0) {
        options.sam2Coordinates = JSON.stringify([{ x, y }]);
      }
    }
  }
  // Don't set default - let workflow use its pixel-based center coordinates
  // The workflow template has hardcoded pixel coords (e.g., [416, 608] for 832x1216)

  return options;
}

/**
 * Control type descriptions for LTX-2.3 V2V ControlNet
 */
export const CONTROL_NET_TYPES = {
  canny: {
    name: 'Canny Edge Detection',
    description: 'Uses edge detection to preserve structure and outlines'
  },
  pose: {
    name: 'Pose/Skeleton Control',
    description: 'Uses pose estimation to preserve body movements'
  },
  depth: {
    name: 'Depth Control (MiDaS)',
    description: 'Uses depth maps to preserve spatial relationships'
  },
  detailer: {
    name: 'Detailer (Quality Enhancement)',
    description: 'Enhances quality without preprocessing - uses raw video frames'
  },
  outpaint: {
    name: 'Outpaint (Canvas Extension)',
    description: 'Extends the video canvas using a positional anchor (requires --outpaint-position)'
  },
  inpaint: {
    name: 'Inpaint (Region Regeneration)',
    description: 'Regenerates a masked region of the video (requires --mask IMAGE)'
  }
};

/**
 * Prompt for ControlNet type selection (LTX-2.3 V2V)
 * @param {Object} options - Current options object
 * @param {Object} modelConfig - Selected model configuration
 * @returns {Promise<Object>} Updated options
 */
export async function promptControlNetType(options, modelConfig) {
  if (!modelConfig.supportsControlNet || !modelConfig.controlNetTypes) {
    return options;
  }

  console.log('\n🎛️  Select Control Type:\n');
  const controlTypes = modelConfig.controlNetTypes;
  controlTypes.forEach((key, i) => {
    const ct = CONTROL_NET_TYPES[key];
    const marker = i === 0 ? ' (default)' : '';
    console.log(`  ${i + 1}. ${ct.name}${marker}`);
    console.log(`     ${ct.description}`);
  });
  console.log();

  const choice = await askQuestion(`Enter choice [1-${controlTypes.length}] (default: 1): `);
  const choiceNum = parseInt(choice.trim(), 10);

  if (choiceNum >= 1 && choiceNum <= controlTypes.length) {
    options.controlNetType = controlTypes[choiceNum - 1];
  } else {
    options.controlNetType = controlTypes[0];
  }

  const selectedType = CONTROL_NET_TYPES[options.controlNetType];
  console.log(`  → Using ${selectedType.name}\n`);

  return options;
}

/**
 * Prompt for context images (Qwen Image Edit and Krea 2 Identity/General Edit)
 * @param {Object} options - Current options object
 * @param {number} maxImages - Maximum number of context images supported
 * @returns {Promise<Object>} Updated options
 */
export async function promptContextImages(options, maxImages = 3) {
  console.log(`\n📸 Context/Reference Images (up to ${maxImages})\n`);
  console.log('  These provide additional style or content reference for the generation.');

  options.contextImages = options.contextImages || [];

  for (let i = 0; i < maxImages; i++) {
    const ordinal = i === 0 ? '1st' : i === 1 ? '2nd' : '3rd';
    const addMore = await askQuestion(`\n  Add ${ordinal} context image? [y/N]: `);

    if (addMore.toLowerCase() !== 'y' && addMore.toLowerCase() !== 'yes') {
      break;
    }

    try {
      const imagePath = await pickImageFile(null, `context image ${i + 1}`);
      options.contextImages.push(imagePath);
      log('✓', `Added context image ${i + 1}: ${imagePath}`);
    } catch (error) {
      log('⚠️', `Could not add context image: ${error.message}`);
      break;
    }
  }

  return options;
}

/**
 * Display a formatted safe content filter message.
 * Used when NSFW/sensitive content is detected by the worker.
 *
 * @param {Object} options
 * @param {boolean} [options.showDisableHint=true] - Whether to show the --disable-safe-content-filter hint
 */
export function displaySafeContentFilterMessage({ showDisableHint = true } = {}) {
  console.log('\n' + '─'.repeat(60));
  console.log('ℹ️  Safe Content Filter Triggered');
  console.log('─'.repeat(60));
  console.log('Your prompt or generated image was flagged by the content filter.');
  if (showDisableHint) {
    console.log('To disable, add: --disable-safe-content-filter');
  }
  console.log('─'.repeat(60) + '\n');
}

/**
 * Check if an error event represents a sensitive content / NSFW detection.
 * The server sends sensitiveContent as the originalCode when the worker
 * detects content that violates safety policies.
 *
 * @param {Object} event - The error event from the SDK
 * @returns {boolean} True if this is a sensitive content error
 */
export function isSensitiveContentError(event) {
  if (!event?.error) return false;
  const { originalCode, message } = event.error;
  return (
    originalCode === 'sensitiveContent' ||
    (typeof message === 'string' && message.toLowerCase().includes('sensitive content'))
  );
}

/**
 * Log helper function with icon
 */
export function log(icon, message) {
  console.log(`${icon} ${message}`);
}

/**
 * Format duration as mm:ss
 */
export function formatDuration(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Display configuration summary
 */
export function displayConfig(title, config) {
  const boxInnerWidth = 58;
  const labelWidth = 16;
  const valueWidth = boxInnerWidth - labelWidth;

  console.log();
  console.log('┌' + '─'.repeat(boxInnerWidth) + '┐');
  console.log('│ ' + title.padEnd(boxInnerWidth - 2) + ' │');
  console.log('├' + '─'.repeat(boxInnerWidth) + '┤');

  for (const [label, value] of Object.entries(config)) {
    if (value !== undefined && value !== null && value !== '') {
      const labelStr = (label + ':').padEnd(labelWidth);
      const valueStr = String(value);

      // For longer values (like prompts), wrap them
      if (valueStr.length > valueWidth - 2) {
        // First line with label
        const firstChunk = valueStr.substring(0, valueWidth - 2);
        console.log('│ ' + labelStr + ' ' + firstChunk.padEnd(valueWidth - 3) + ' │');
        // Continuation lines
        let remaining = valueStr.substring(valueWidth - 2);
        while (remaining.length > 0) {
          const chunk = remaining.substring(0, valueWidth - 2);
          console.log('│ ' + ' '.repeat(labelWidth) + ' ' + chunk.padEnd(valueWidth - 3) + ' │');
          remaining = remaining.substring(valueWidth - 2);
        }
      } else {
        console.log('│ ' + labelStr + ' ' + valueStr.padEnd(valueWidth - 3) + ' │');
      }
    }
  }

  console.log('└' + '─'.repeat(boxInnerWidth) + '┘');
}

/**
 * Display prompts summary
 */
export function displayPrompts(prompts) {
  console.log();
  console.log('📝 Prompts:');
  if (prompts.positive) {
    console.log(`   Positive: ${prompts.positive}`);
  }
  if (prompts.negative) {
    console.log(`   Negative: ${prompts.negative}`);
  }
  if (prompts.style) {
    console.log(`   Style: ${prompts.style}`);
  }
  console.log();
}

// ============================================
// File Reading for SDK Upload
// ============================================

const LOCAL_FILE_CONTENT_TYPES = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.flac': 'audio/flac',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm'
};

function getLocalFileContentType(filePath) {
  return LOCAL_FILE_CONTENT_TYPES[path.extname(filePath).toLowerCase()];
}

/**
 * Read a file from disk as a typed Blob for SDK upload.
 * The SDK requires File/Buffer/Blob objects, NOT string paths.
 * Passing a string path will silently fail and corrupt the upload.
 *
 * The Blob type matters for worker-side downloads. Without it, audio uploads can
 * be stored under a generic object key and later 404 when the worker requests the
 * model-specific audio MIME type.
 *
 * @param {string} filePath - Path to the file
 * @returns {Blob} File contents as a typed Blob
 */
export function readFileAsBuffer(filePath) {
  if (!filePath) {
    throw new Error('File path is required');
  }
  if (!fs.existsSync(filePath)) {
    throw new Error(`File not found: ${filePath}`);
  }
  // Read file as Buffer
  const buffer = fs.readFileSync(filePath);

  // CRITICAL: Node.js Buffer may be backed by a pooled ArrayBuffer.
  // We must slice to get ONLY our file's data, not the entire pool.
  const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  const contentType = getLocalFileContentType(filePath);

  // Return as Blob - this is what the SDK's toFetchBody() expects
  return contentType ? new Blob([arrayBuffer], { type: contentType }) : new Blob([arrayBuffer]);
}

/**
 * Read multiple files from disk as typed Blobs for SDK upload.
 *
 * @param {string[]} filePaths - Array of file paths
 * @returns {Blob[]} Array of file contents as typed Blobs
 */
export function readFilesAsBuffers(filePaths) {
  return filePaths.filter(Boolean).map(readFileAsBuffer);
}

/**
 * Convert text to kebab-case, keeping only alphanumeric characters and hyphens.
 * @param {string} text - Text to convert
 * @param {number} maxLength - Maximum length of output (default: 30)
 * @returns {string} Kebab-case string
 */
export function toKebabCase(text, maxLength = 30) {
  if (!text) return '';
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '') // Remove non-alphanumeric except spaces and hyphens
    .replace(/\s+/g, '-') // Replace spaces with hyphens
    .replace(/-+/g, '-') // Collapse multiple hyphens
    .replace(/^-|-$/g, '') // Trim leading/trailing hyphens
    .substring(0, maxLength) // Limit length
    .replace(/-$/, ''); // Remove trailing hyphen after truncation
}

/**
 * Generate a random seed for reproducible generation.
 * @returns {number} Random seed between 0 and 2147483647 (max 32-bit signed int)
 */
export function generateRandomSeed() {
  return Math.floor(Math.random() * 2147483647);
}

/**
 * Generate a descriptive video filename based on generation parameters.
 * Format: ${modelId}-${seconds}s-${width}x${height}-${fps}fps-${seed}-${genTime}s-${prompt}.mp4
 *
 * @param {Object} params - Generation parameters
 * @param {string} params.modelId - Model identifier (will be kebab-cased)
 * @param {number} params.frames - Number of frames
 * @param {number} params.fps - Frames per second
 * @param {number} params.width - Video width
 * @param {number} params.height - Video height
 * @param {number} params.seed - Random seed (should be actual seed, not -1)
 * @param {string} params.prompt - Generation prompt
 * @param {number} [params.generationTime] - Generation time in seconds
 * @param {string} [params.outputDir] - Output directory (default: examples/output)
 * @returns {string} Generated filename path
 *
 * @example
 * generateVideoFilename({
 *   modelId: 'ltx23-22b-fp8_t2v_distilled',
 *   frames: 505,
 *   fps: 25,
 *   width: 1920,
 *   height: 1088,
 *   seed: 12345,
 *   prompt: 'A futuristic city at night with neon lights',
 *   generationTime: 45.2,
 *   outputDir: './output'
 * })
 * // => './output/ltx23-22b-fp8-t2v-distilled-20s-1920x1088-25fps-12345-45s-a-futuristic-city-at-night-with-neon-lights.mp4'
 */
export function generateVideoFilename(params) {
  const {
    modelId,
    frames,
    fps,
    width,
    height,
    seed,
    prompt,
    generationTime,
    outputDir = defaultExamplesOutputDir()
  } = params;

  // Convert model ID to kebab-case (replace underscores with hyphens)
  const modelSlug = modelId.replace(/_/g, '-').replace(/\./g, '-').toLowerCase();

  // Calculate duration in seconds from frames and fps
  const durationSeconds = Math.round((frames - 1) / fps);

  // Format seed (use actual value)
  const seedStr = seed !== undefined && seed !== null ? String(seed) : 'unknown';

  // Format generation time if provided
  const genTimeStr = generationTime !== undefined ? `${Math.round(generationTime)}s` : null;

  // Convert prompt to kebab-case (first 54 chars)
  const promptSlug = toKebabCase(prompt, 72);

  // Build filename with optional generation time
  const parts = [modelSlug, `${durationSeconds}s`, `${width}x${height}`, `${fps}fps`, seedStr];
  if (genTimeStr) {
    parts.push(genTimeStr);
  }
  parts.push(promptSlug);

  const filename = `${parts.join('-')}.mp4`;

  return path.join(outputDir, filename);
}

/**
 * Generate a descriptive image filename based on generation parameters.
 * Format: ${modelId}-${width}x${height}-${seed}-${genTime}s-${prompt}.${ext}
 *
 * @param {Object} params - Generation parameters
 * @param {string} params.modelId - Model identifier (will be kebab-cased)
 * @param {number} params.width - Image width
 * @param {number} params.height - Image height
 * @param {number} params.seed - Random seed (should be actual seed, not -1)
 * @param {string} params.prompt - Generation prompt
 * @param {number} [params.generationTime] - Generation time in seconds
 * @param {string} [params.outputFormat] - Output format (default: 'jpg')
 * @param {string} [params.outputDir] - Output directory (default: examples/output)
 * @returns {string} Generated filename path
 *
 * @example
 * generateImageFilename({
 *   modelId: 'chroma-v46-flash',
 *   width: 1024,
 *   height: 1024,
 *   seed: 12345,
 *   prompt: 'A beautiful sunset over mountains',
 *   generationTime: 3.5,
 *   outputDir: './output'
 * })
 * // => './output/chroma-v46-flash-1024x1024-12345-4s-a-beautiful-sunset-over-mountains.jpg'
 */
export function generateImageFilename(params) {
  const {
    modelId,
    width,
    height,
    seed,
    prompt,
    generationTime,
    outputFormat = 'jpg',
    outputDir = defaultExamplesOutputDir()
  } = params;

  // Convert model ID to kebab-case (replace underscores with hyphens)
  const modelSlug = modelId.replace(/_/g, '-').replace(/\./g, '-').toLowerCase();

  // Format seed (use actual value)
  const seedStr = seed !== undefined && seed !== null ? String(seed) : 'unknown';

  // Format generation time if provided
  const genTimeStr = generationTime !== undefined ? `${Math.round(generationTime)}s` : null;

  // Convert prompt to kebab-case (first 54 chars)
  const promptSlug = toKebabCase(prompt, 72);

  // Build filename with optional generation time
  const parts = [modelSlug, `${width}x${height}`, seedStr];
  if (genTimeStr) {
    parts.push(genTimeStr);
  }
  parts.push(promptSlug);

  const ext = outputFormat === 'png' ? 'png' : 'jpg';
  const filename = `${parts.join('-')}.${ext}`;

  return path.join(outputDir, filename);
}

/**
 * Generate a unique filename by incrementing a counter if the file already exists.
 * If the file doesn't exist, returns the original path.
 * If it does exist, appends _1, _2, _3, etc. before the extension.
 *
 * @param {string} outputPath - Desired output path (e.g., "./output/myfile.jpg")
 * @returns {string} Unique output path that doesn't conflict with existing files
 *
 * @example
 * // If output/test.jpg doesn't exist:
 * getUniqueFilename('./output/test.jpg') // => './output/test.jpg'
 *
 * // If output/test.jpg exists but output/test_1.jpg doesn't:
 * getUniqueFilename('./output/test.jpg') // => './output/test_1.jpg'
 *
 * // If output/test.jpg and output/test_1.jpg exist:
 * getUniqueFilename('./output/test.jpg') // => './output/test_2.jpg'
 */
export function getUniqueFilename(outputPath) {
  if (!fs.existsSync(outputPath)) {
    return outputPath;
  }

  const parsedPath = path.parse(outputPath);
  let counter = 1;
  let uniquePath;

  do {
    const newName = `${parsedPath.name}_${counter}${parsedPath.ext}`;
    uniquePath = path.join(parsedPath.dir, newName);
    counter++;
  } while (fs.existsSync(uniquePath));

  return uniquePath;
}
