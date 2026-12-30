import { SupernetType } from '../../ApiClient/WebSocketClient/types.js';
import { ControlNetParams, VideoControlNetParams } from './ControlNetParams.js';
import { TokenType } from '../../types/token.js';
import type { WorkloadAttributionInput } from '../../types/attribution.js';

/** Existing receipt wire contract. Recipe selection belongs to the calling application. */
export type WorldGenerationReceiptRequest =
  | {
      stage: 'target_still';
      sourceImageSha256: string;
      selectionHash: string;
    }
  | {
      stage: 'transition';
      firstFrameSha256: string;
      lastFrameSha256: string;
    };

export interface SupportedModel {
  id: string;
  name: string;
  SID: number;
  tier: string;
  /**
   * Media type produced by this model: image, video, audio, or a 3D model artifact.
   */
  media: 'image' | 'video' | 'audio' | 'model';
  /** Whether projects for this model can be created with `mediaEncryption`. */
  supportsMediaEncryption?: boolean;
  /**
   * `false` when an encrypted project on this model takes its inputs as they
   * are: the project is encrypted and its inputs are uploaded unencrypted.
   */
  mediaEncryptionInputs?: boolean;
}

export interface AvailableModel {
  id: string;
  name: string;
  workerCount: number;
  /**
   * Media type produced by this model: image, video, audio, or a 3D model artifact.
   */
  media: 'image' | 'video' | 'audio' | 'model';
}

export interface SizePreset {
  label: string;
  id: string;
  width: number;
  height: number;
  ratio: string;
  aspect: string;
}

export type ImageOutputFormat = 'png' | 'jpg' | 'webp' | 'gif';
/**
 * GPT Image quality preset. `xhigh` and `max` need GPT Image 2.5.
 *
 * `'auto'` is retired and rejected at the SDK boundary: Sogni never lets the
 * provider settle quality after the quote, so every request names the concrete
 * value it is quoted, charged and rendered at. It stays in this union only
 * because removing it would be a breaking type change for every consumer.
 */
export type GptImageQuality =
  | 'low'
  | 'medium'
  | 'high'
  | 'xhigh'
  | 'max'
  | 'auto'
  | 'standard'
  | 'hd';
export type GptImageBackground = 'opaque' | 'auto' | 'transparent';
/**
 * Seedream 5.5 background mode (`seedreamBackground`). `'opaque'`
 * is the default; `'transparent'` returns an RGBA image and `'auto'` lets the
 * model decide from the prompt.
 */
export type SeedreamBackground = 'opaque' | 'transparent' | 'auto';
/** Resolution tier of a Seedream layer decomposition's base and layers. */
export type SeedreamLayerSize = '1K' | '1.5K' | '2K';
/** A box on the base image of a Seedream layer decomposition. */
export interface ImageLayerBoundingBox {
  /** `[left, top, right, bottom]` in pixels of the base image. */
  absolute: [number, number, number, number];
  /** `[left, top, right, bottom]` on a 0-1000 grid over the base image. */
  normalized: [number, number, number, number];
}
/** The approximate visual style of one run of recognised text. */
export interface ImageLayerTextStyle {
  /** The closest matching font family, or `'unknown'`. */
  similarFontFamily: string;
  /** Text color as `#RRGGBB`. */
  foregroundColor: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strikethrough: boolean;
  shadow: boolean;
  translucent: boolean;
}
/** One stretch of a text line that shares a single style. */
export interface ImageLayerTextRun {
  text: string;
  style: ImageLayerTextStyle;
}
/** One line of recognised text, in base-image coordinates. */
export interface ImageLayerTextLine {
  boundingBox: ImageLayerBoundingBox;
  runs: ImageLayerTextRun[];
}
/**
 * Rich-text recognition of a regular text layer (Seedream 5.5 with
 * `seedreamLayerTextRecognition`). Present only on layers the model classes as
 * regular text; artistic text, handwriting and non-text layers have none.
 */
export interface ImageLayerTextRecognition {
  /** The layer's full text, top to bottom and left to right, lines separated by `\n`. */
  text: string;
  lines: ImageLayerTextLine[];
}
/**
 * One layer of a Seedream layer decomposition (`seedreamLayerDecomposition`).
 * Layers are RGBA PNG images; the job's `resultUrl` is the base image.
 */
export interface ImageLayer {
  url: string;
  width: number;
  height: number;
  /** Stacking order, 1-99: 1 is the lowest layer above the base (the base is 0). */
  zIndex: number;
  /** Where the layer sits on the base image. A layer image can be larger than its box. */
  boundingBox: ImageLayerBoundingBox;
  name?: string;
  description?: string;
  /** Seedream 5.5 text recognition, when asked for and the layer is regular text. */
  textRecognition?: ImageLayerTextRecognition;
}
/** One editable part, in front-to-back order. Boxes use integer xyxy coordinates from 0 to 999. */
export interface MingLayerPart {
  description: string;
  name?: string;
  box?: [number, number, number, number];
}

export interface MingLayerOptions {
  mode?: 'general' | 'rigging' | 'boxes';
  bucket?: 512 | 1024;
  layerCount?: number;
  layers?: MingLayerPart[];
}

export interface MingLayerPlanRequest {
  /** An accessible image URL or image data URI. */
  source_image_url: string;
  mode: 'rigging' | 'general';
  layerCount?: number;
}

export interface MingLayerSet {
  primaryRole: 'composite';
  width: number;
  height: number;
  /** Frame order is front to back. zIndex 1 is the bottom editable layer. */
  layers: Array<{ index: number; zIndex: number; name?: string }>;
}

export type VideoOutputFormat = 'mp4' | 'mov';
export type AudioOutputFormat = 'mp3' | 'flac' | 'wav' | 'ogg';
export type BillingMode = 'auto' | 'subscription' | 'tokens';

export interface BaseProjectParams {
  /** Whether the submitted prompt was expanded; omitted means unknown. */
  promptExpanded?: boolean;
  /**
   * ID of the model to use, available models are available in the `availableModels` property of the `ProjectsApi` instance.
   */
  modelId: string;
  /**
   * Number of media files to generate. Depending on project type, this can be number of images or number of videos.
   */
  numberOfMedia: number;
  /**
   * Prompt for what to be created
   */
  positivePrompt: string;
  /**
   * Prompt for what to be avoided. LTX 2.5, LTX 2.3, and WAN video workflows
   * accept this field; provider workflows such as MiniMax H3 and Seedance do not.
   * If not provided, the server or workflow default is used.
   */
  negativePrompt?: string;
  /**
   * Image style prompt. If not provided, server default is used.
   */
  stylePrompt?: string;
  /**
   * Number of steps. For most Stable Diffusion models, optimal value is 20.
   */
  steps?: number;
  /**
   * Guidance scale. For most Stable Diffusion models, optimal value is 7.5.
   * For video models: Regular models range 0.7-8.0, LoRA version (lightx2v) range 0.7-1.6, step 0.01.
   * This maps to `guidanceScale` in the keyFrame for both image and video models.
   */
  guidance?: number;
  /**
   * Override current network type. Default value can be read from `sogni.account.currentAccount.network`
   */
  network?: SupernetType;
  /** Requested content-filter policy. The server remains authoritative. */
  disableNSFWFilter?: boolean;
  /**
   * Seed for one of images in project. Other will get random seed. Must be Uint32
   */
  seed?: number;
  /**
   * Select which tokens to use for the project.
   * If not specified, the Sogni token will be used.
   */
  tokenType?: TokenType;
  /**
   * Select how eligible jobs should be billed.
   * - auto: use Unlimited subscription coverage when available, otherwise use tokens.
   * - subscription: require Unlimited subscription coverage; fail if unavailable.
   * - tokens: opt out of Unlimited coverage and use Spark/SOGNI tokens.
   */
  billingMode?: BillingMode;
  /**
   * Opt in to Priority mode for this generation. Paid Unlimited plans on Fast
   * only, with plan billing; excludes third-party vendor models. Uses 1.5× daily
   * and monthly usage credits for
   * earlier queue placement, behind Premium Spark. Does not change render speed.
   * @default false
   */
  priorityMode?: boolean;
  /**
   * Keep the public subscription refusal message with this project's owner-visible terminal status.
   * Wait for an authenticated socket before submitting. If the server repeatedly confirms the
   * project is absent, the SDK may reconnect and resend the same request once.
   */
  retainFailureMessage?: boolean;
  /**
   * Encrypt this project's media. Read results with
   * {@link Job.getResultData} or {@link MediaEncryptionApi.fetchDecrypted},
   * which return the media; for seekable video/audio playback,
   * {@link MediaEncryptionApi.openDecrypted} reads byte ranges without
   * downloading the entire file.
   *
   * - unset: follow the client. A client created with `mediaEncryption: 'auto'`
   *   encrypts every project it can and sends the rest unencrypted; any other
   *   client encrypts nothing.
   * - `true`: encrypt, or fail before anything is uploaded. Needs the account's
   *   media key ({@link MediaEncryptionApi.isUnlocked}), a model that supports it
   *   ({@link ProjectsApi.supportsMediaEncryption}), the Fast network and the
   *   media itself for every input (not `true`).
   * - `false`: never encrypt this project.
   */
  mediaEncryption?: boolean;
  /**
   * Override the client's `savedUploads` setting for this project. Set to
   * `false` to skip the saved-uploads library and upload this project's inputs
   * directly via one-off presigned URLs, or `true` to re-enable saved uploads
   * when the client default is `false`.
   */
  savedUploads?: boolean;
  /**
   * Optional client app/source label to attach to the project request for server-side attribution.
   */
  appSource?: string;
  /**
   * Optional input-hash receipt for compatible services. The SDK validates
   * and serializes its shape; model eligibility and application authorization
   * are decided by the service. Retains its existing wire name for compatibility.
   */
  worldGenerationReceipt?: WorldGenerationReceiptRequest;
  /**
   * Optional workload attribution for this project. Fields override the
   * immutable defaults configured on SogniClient.
   */
  attribution?: WorkloadAttributionInput;
  /**
   * LoRA IDs to apply, in the order they should be chained.
   *
   * Which LoRAs are available depends on the model; the Krea 2 family carries
   * the largest set. Workers download a LoRA on first use, so the first render
   * with an uncached one takes longer to start.
   *
   * Order is significant. The LoRAs are applied in sequence and the same set in
   * a different order produces a measurably different image, because these
   * models run fp8-quantized and the patches do not commute.
   *
   * Up to 8 per render. IDs are resolved to filenames by the worker.
   * Example: ['krea2-detail-enhancer', 'krea2-amateur']
   */
  loras?: string[];
  /**
   * Strength for each entry in `loras`, positionally matched. Defaults to 1.0.
   *
   * Not restricted to positive values. Most Krea 2 LoRAs are bipolar sliders
   * where a negative strength applies the inverse effect and 0 does nothing -
   * Warm Light warms at 2 and cools at -2. Each LoRA has its own valid range
   * and its author's recommended band; values outside the valid range are
   * clamped server-side, and pushing past the recommended band usually costs
   * detail rather than adding effect.
   *
   * Example: [3, -2]
   */
  loraStrengths?: number[];
}

export type InputMedia = File | Buffer | Blob | boolean;

/**
 * One MiniMax H3 intermediate keyframe: a still image pinned at a chosen frame
 * between the first and last frame. See `VideoProjectParams.keyframes`.
 */
export interface MinimaxH3Keyframe {
  /**
   * The still image the video passes through at `frameIndex`. The prompt names
   * it `<Picture N>` and describes what it shows at that time: H3's text
   * encoder never sees the image, which only pins the frame.
   */
  image: InputMedia;
  /**
   * 0-based pixel frame where `image` is pinned; convert seconds with
   * `Math.round(seconds * 24)`. An integer from 1 to `frames - 2` of the job's
   * frame count (pass `frames` so that count is exact). Frame 0 and the last
   * frame are never keyframes: where a workflow can set them, they are
   * `referenceImage` and `referenceImageEnd`.
   */
  frameIndex: number;
}

/**
 * Video-specific parameters for video workflows (t2v, i2v, s2v, ia2v, a2v, animate).
 * Only applicable when using video models like wan_v2.2-14b-fp8_t2v or ltx25-22b-int8_t2v_distilled.
 * Includes frame count, fps, shift, and reference assets (image, audio, video).
 *
 * ## Important: FPS and Frame Count Behavior Differs by Model
 *
 * ### WAN 2.2 Models (wan_v2.2-*)
 * - Always generate video at 16fps internally
 * - The `fps` parameter (16 or 32) only controls post-render frame interpolation
 * - fps=32 doubles the frames via interpolation after generation
 * - Frame count is always calculated as: `duration * 16 + 1`
 * - Example: 5 seconds at 32fps = 81 frames generated, then interpolated to 161 output frames
 *
 * ### LTX 2.x Models (ltx2-*, ltx23-*, ltx25-*)
 * - Generate video at the actual specified FPS (1-60 fps range)
 * - No post-render interpolation - fps directly affects generation
 * - Frame count is calculated as: `duration * fps + 1`
 * - Frame count must follow the pattern: `1 + n*8` (i.e., 1, 9, 17, 25, 33, ...)
 * - Example: 5 seconds at 24fps = 121 frames (since 121 = 1 + 15*8)
 *
 * ### Seedance 2.0 Models (seedance-2-0*)
 * - External API-backed video models for text-to-video, image-to-video,
 *   multimodal reference generation, image+audio-to-video, and video-to-video
 * - Generate at fixed 24fps
 * - Full tier supports up to 4K output; Fast caps at 720p
 * - Direct SDK project duration range is 4 to 15 seconds
 * - Frame count is calculated as: `duration * 24 + 1`
 * - Vendor reference limits are 9 images, 3 videos, 3 audios, and 12 asset files total
 *
 * ### HappyHorse 1.1 Models (happyhorse-1.1-*)
 * - External API-backed (Alibaba) video models with native audio
 * - `happyhorse-1.1-t2v` (text-to-video), `happyhorse-1.1-i2v` (single
 *   first-frame image-to-video), and `happyhorse-1.1-r2v` (1-9 reference
 *   images-to-video)
 * - Generate at fixed 24fps; output up to 720P/1080P
 * - Direct SDK project duration range is 3 to 15 seconds
 * - Frame count is calculated as: `duration * 24 + 1`
 * - Image-only reference context: no reference video or reference audio assets
 *
 * ### MiniMax H3 Models (minimax-h3-*)
 * - Text-to-video, endpoint-conditioned image-to-video (first frame, last
 *   frame, or both), first-and-last-frame video, and multi-reference video.
 *   Two checkpoints ship: FL2VA
 *   (`minimax-h3-fl2va-fp8_t2v` / `_i2v` / `_flf2v`) and Ref2VA
 *   (`minimax-h3-ref2va-fp8_r2v`).
 * - Turbo adds `_turbo` to the FL2VA t2v/i2v/flf2v IDs and to Ref2VA r2v.
 *   Ref2VA Turbo is `minimax-h3-ref2va-fp8_r2v_turbo`; it uses its dedicated
 *   LightX2V v0.1 LoRA, not the FL2VA Turbo LoRA.
 * - Balanced adds `_balanced` to the same four workflow IDs and uses the
 *   qualified LightX2V FL2VA or Larry v4 Ref2VA adapter.
 * - Video and 32kHz stereo audio are generated jointly. Audio is included by
 *   default; set `generateAudio: false` to return a video without an audio track.
 * - There is no separate negative-prompt input.
 * - Frames follow `124 + n*17` from 124 through 362. Dimensions use a 32px
 *   grid, with a 1344px per-axis limit and a 1032192-pixel canvas limit.
 * - FastH3 Two-Stage
 *   (`minimax-h3-fastvideo-int8_{t2v,i2v,flf2v,ia2v,flfa2v,a2v}_turbo_2stage`)
 *   takes exactly the request of the matching FastH3 Turbo ID
 *   (`minimax-h3-fastvideo-int8_*_turbo`) and delivers the clip at twice the
 *   canvas width and height with the same length and audio. Send the chosen
 *   aspect at a 384px short edge for 720p (672x384 delivers 1344x768), at a
 *   544px short edge for 1080p (960x544 delivers 1920x1088), or the 768p canvas
 *   for 2K (1344x768 delivers 2688x1536). Quote it with `estimateVideoCost`
 *   using the `_2stage` model id and that canvas.
 * - Ref2VA Two-Stage (`minimax-h3-ref2va-fp8_r2v_2stage`, Standard, and
 *   `minimax-h3-ref2va-fp8_r2v_balanced_2stage`, Balanced) takes exactly the
 *   request of its one-stage `r2v` ID (references, steps, sampling, LoRAs) and
 *   delivers the clip at twice the canvas, with the same 384/544/768 px canvas
 *   choices as the FastH3 Two-Stage IDs. Quote it with `estimateVideoCost`
 *   using the `_2stage` model id and that canvas.
 * - FastH3 Reference (`minimax-h3-fastvideo-omni-int8_r2v_turbo`) is
 *   FastVideo's FastH3 Omni, its own distilled `r2v` checkpoint, with the same
 *   references, catalog and Personal LoRAs, frame grid and canvas as the other
 *   `r2v` IDs. Its
 *   two-stage ID (`minimax-h3-fastvideo-omni-int8_r2v_turbo_2stage`) takes the
 *   same request and delivers twice the canvas, with the same 384/544/768 px
 *   canvas choices as the other Two-Stage IDs.
 * - Prism (`minimax-h3-prism-int8_r2v`) is an optional `r2v` model for mature
 *   themes with its recipe fixed at 8 Euler steps. It takes the same
 *   references, keyframes, catalog LoRAs, frame grid and canvas as the other
 *   `r2v` IDs. Its optional `minimax-h3-prism-int8_r2v_2stage` ID delivers
 *   twice the canvas, using the same size choices as the other two-stage IDs. It is
 *   subject to server authorization and needs `disableNSFWFilter: true`.
 * - Singularity V3 (`minimax-h3-singularity-v3-int8_r2v`) is an optional `r2v`
 *   model for mature themes with its recipe fixed at 8 Euler steps. It takes the
 *   same references, keyframes, catalog LoRAs, frame grid and canvas as the
 *   other `r2v` IDs. Its optional `minimax-h3-singularity-v3-int8_r2v_2stage`
 *   ID delivers twice the canvas, using the same size choices as the other
 *   two-stage IDs. It is subject to server authorization and needs
 *   `disableNSFWFilter: true`.
 * - The `i2v` model accepts `referenceImage`, `referenceImageEnd`, or both, and
 *   requires at least one of them. The `flf2v` model requires both.
 *
 * #### MiniMax H3 intermediate keyframes (every workflow except `t2v` and MiniMax H3 Control)
 * - `keyframes` pins up to 8 still images at chosen frames between the first
 *   and last frame. 27 ids accept it (`isMinimaxH3KeyframeModel()`): `i2v` and
 *   `flf2v` on every tier (Standard, Balanced, LightX2V Turbo, FastH3 Turbo and
 *   FastH3 Two-Stage), the six FastH3 Sound to Video ids (`ia2v`, `flfa2v`,
 *   `a2v`, one- and two-stage) and the 11 `r2v` ids. Text-to-video and
 *   every other model reject a non-empty list.
 * - Each entry is `{ image, frameIndex }`. `frameIndex` is the 0-based pixel
 *   frame (`Math.round(seconds * 24)`): an integer from 1 to
 *   `frames - 2` of the job's frame count, with no frame used twice.
 * - Pass `frames` from the grid (124, 141, 158, ... 362) so that count is
 *   exact. `duration` also works but snaps to the grid (`duration: 6` renders
 *   141 frames, not 144); `calculateVideoFrames(modelId, seconds, 24)` returns
 *   the count a duration resolves to.
 * - Frame 0 and the last frame are never keyframes. `i2v`, `flf2v` and `flfa2v`
 *   set them with `referenceImage` / `referenceImageEnd` under the rules above,
 *   `ia2v` sets frame 0 with `referenceImage`, and `a2v` and `r2v` cannot pin
 *   them. Each workflow keeps its own uploads, and `contextImages` stays
 *   r2v-only.
 * - The prompt names each keyframe `<Picture N>` (MiniMax's keyframe format),
 *   numbered in time order after the workflow's own pictures: after the first
 *   frame on `i2v` and `ia2v` (after the last frame on a last-frame-only `i2v`
 *   job), after the first and last frames on `flf2v` and `flfa2v`, from
 *   `<Picture 1>` on `a2v`, and after the reference images on `r2v`.
 *   Keyframes still never count as references.
 * - `i2v`, `flf2v` and Sound to Video prompts open with one alignment line
 *   listing every picture at its mark, in time order: `How the reference
 *   pictures align with the target video — Picture 1 (from Shot 1) aligns with
 *   the 0.00-second mark of the target video; Picture 2 (from Shot 2) aligns
 *   with the 2.88-second mark of the target video.` The shot where a keyframe
 *   lands says "the shot's keyframe corresponds to `<Picture N>`". `r2v` adds
 *   `<Picture N> is the keyframe of [Shot M], showing ...` to
 *   `subject_definitions`, `keyframe completion` to the summary tasks and
 *   `<Picture N> ([Shot M] keyframe): fully_preserved - ...` to
 *   `retention_analysis`.
 * - H3's text encoder never sees the keyframe images, so the prompt must still
 *   describe what each keyframe shows at its time. On Sound to Video the audio
 *   drives the performance, and keyframes pin how it looks at their times.
 * - When a keyframe changes the framing, camera angle, location or light, the
 *   prompt must start a new shot (a hard cut, `[Shot N] At MM:SS.mmm, the
 *   camera cuts to ..., whose keyframe corresponds to <Picture N>.`) at its
 *   time, `frameIndex / 24` seconds. Two differently framed or lit stills
 *   inside one continuous shot cross-fade into each other, and a shot described
 *   differently from its still can flash the still for a single frame.
 * - `keyframes[i].image` uploads to its own `keyframeImage<i+1>` slot and the
 *   request carries `keyframeFrameIndices` in the same order; `r2v` references
 *   keep their `referenceImage` / `contextImage<n>` slots in the same request.
 *   If no worker serving the model can pin keyframes yet, the job is refused
 *   with error code 4100.
 *
 * #### MiniMax H3 FastH3 audio guide (`ia2v`, `flfa2v`, `a2v`)
 * - An uploaded `referenceAudio` drives the video from frame 0 in three modes:
 *   `minimax-h3-fastvideo-int8_ia2v_turbo` (plus a first-frame
 *   `referenceImage`), `..._flfa2v_turbo` (plus `referenceImage` and
 *   `referenceImageEnd`) and `..._a2v_turbo` (audio and prompt only). Each
 *   mode requires exactly its uploads and rejects any other.
 * - Each has a two-stage id (`..._turbo_2stage`) that takes the same request
 *   and delivers twice the canvas, like the other FastH3 two-stage ids.
 * - The output always carries the uploaded audio, so `generateAudio: false` is
 *   rejected. `audioStart` (seconds, 0 or greater) offsets the audio window; the
 *   window length is always the video length, so `audioDuration` is rejected.
 * - The same frame and canvas grids as the other H3 ids. LoRAs are not
 *   supported: `loras` / `loraStrengths` are rejected.
 * - Size a request to its audio with `getMinimaxH3FramesForAudioDuration()`.
 * - Every other H3 id rejects `referenceAudio` except `r2v`, where it is a
 *   labelled reference rather than a driving track, and rejects `audioStart`.
 *
 * #### MiniMax H3 `r2v` (Ref2VA) multi-reference video
 * - `minimax-h3-ref2va-fp8_r2v` (standard) and
 *   `minimax-h3-ref2va-fp8_r2v_turbo` (Turbo), and
 *   `minimax-h3-ref2va-fp8_r2v_balanced` (Larry v4 Balanced) condition on labelled reference material
 *   rather than on frame anchors, as do FastH3 Reference
 *   (`minimax-h3-fastvideo-omni-int8_r2v_turbo`), Prism
 *   (`minimax-h3-prism-int8_r2v`) and Singularity V3
 *   (`minimax-h3-singularity-v3-int8_r2v`) (plus their `_2stage` IDs). The
 *   checkpoint accepts up to 9 reference
 *   images, 3 reference videos (24fps, 2-15 seconds each), and 3 reference
 *   audio clips, with at most 12 reference files in total.
 * - All of those ceilings apply, and at least one visual reference (image or
 *   video) is required. Audio-only reference sets are rejected.
 * - r2v is the only reference workflow that runs on Sogni's own workers rather
 *   than at a vendor, so every reference is uploaded to S3 before the request is
 *   sent. Images use `referenceImage` plus `contextImages`; videos use
 *   `referenceVideo` plus `referenceVideos`; audio uses `referenceAudio` plus
 *   `referenceAudios`.
 * - Upload order is preserved, so a prompt ordinal refers to a predictable file.
 * - References are presented to the model in a fixed order - images, then
 *   videos (each video's own soundtrack immediately before it), then standalone
 *   audio - and are numbered from 1 per type. The H3 text encoder splices a
 *   literal label in front of each one before your prompt text
 *   (`comfy/text_encoders/minimax.py` emits `"<Picture %d>: "`, `"<Video %d>: "`
 *   and `"<Audio %d>: "`), so write the SAME form in the prompt - `<Picture 1>`,
 *   `<Video 1>`, `<Audio 1>`, angle brackets included - and the reference and
 *   the sentence about it share one token sequence. Prose aliases like "Image 1"
 *   or "the second photo" do not.
 * - Give every reference an explicit job, or the model averages them. Separate
 *   identity from style, motion from appearance, and voice character from
 *   spoken words, and state the priority when two references conflict: "Use
 *   `<Picture 1>` for the character's face and hairstyle. Use `<Picture 2>`
 *   only for environment and lighting. When `<Picture 1>` and `<Picture 2>`
 *   disagree, `<Picture 1>` wins."
 * - Reference resolution has a real cost/quality tradeoff. The workflow's
 *   `ref_image_size` is `match` by default, which scales references down to the
 *   generation pixel area. `max` uses a 2048px short edge for the best identity
 *   fidelity, but its reference tokens ride through every sampling step, making
 *   the render several times slower. `match` is what Sogni ships; `max` is not
 *   exposed as an SDK parameter.
 * - r2v has no frame anchors, so `referenceImageEnd` is rejected. There is no
 *   closing frame to pin.
 *
 * - See the repository's authoring examples:
 *   https://github.com/Sogni-AI/sogni-client/blob/alpha/examples/workflow_minimax_h3_video.mjs
 */
/**
 * Seedance 2.5 and 2.6 multimodal-reference operation.
 *
 * Omit this for text-to-video and first/last-frame generation. `reference`
 * creates a new video from loose media references, `edit` transforms a source
 * video, and `extend` continues a source video. Loose-reference requests must
 * use one of these explicit operation values.
 */
export type SeedanceTaskType = 'reference' | 'edit' | 'extend';

/**
 * @deprecated Wan 3 has no provider-backed edit/extend task selector. This
 * compatibility type is retained so older callers still compile; the SDK
 * ignores `wan3TaskType` and sends video inputs as loose references.
 */
export type Wan3TaskType = 'create' | 'edit' | 'extend';

/**
 * HappyWan / HappyWan Prime multimodal-reference operation.
 *
 * Omit this for text-to-video and first/last-frame generation. `reference`
 * creates a new video from loose media references (also the default when loose
 * references are passed without `referenceTaskType`), `edit` transforms a
 * source video (requires at least one reference video), and `extend` continues
 * a source video (requires at least one reference video and accepts reference
 * videos only — no reference images or audio).
 */
export type HappywanTaskType = 'reference' | 'edit' | 'extend';

/** Alias for HappyWan / HappyWan Prime loose-reference task type. */
export type ReferenceTaskType = HappywanTaskType;

export type ForecastCacheMode = 'off' | 'conservative' | 'standard';

/** Aspect ratios accepted by the unified Wan 3 provider endpoints. */
export type Wan3Ratio = 'adaptive' | '16:9' | '4:3' | '1:1' | '3:4' | '9:16';

/** Aspect ratios accepted by HappyWan and HappyWan Prime. */
export type HappywanRatio = Wan3Ratio | '21:9';

/** Aspect ratios accepted by PixVerse V7. */
export type PixverseRatio = HappywanRatio | '3:2' | '2:3';

/** Opt-in seamless edge-wrapping for supported ComfyUI DiT models (`true` for both axes, or `{ x, y }`). */
export type SeamlessTilingOption = boolean | { x?: boolean; y?: boolean };

export interface VideoProjectParams extends BaseProjectParams {
  type: 'video';
  /** MiniMax H3 only (1-stage): opt-in seamless edge-wrapping along X/Y. Omitted/false preserves existing behavior. */
  seamlessTiling?: SeamlessTilingOption;
  /** Track one selected object across an uploaded video, preserving every source frame. */
  sam3VideoPrompt?: Sam3VideoPrompt;
  /**
   * FlashVSR or RelayVSR delivery resolution on the shorter edge; 2160 is RelayVSR only. Source
   * timing and audio are preserved. With an upscale `referenceVideo`, `frames`, `fps`, `width` and
   * `height` may be omitted: the server adopts the verified source's values. Values that are sent
   * must match the source.
   */
  upscaleResolution?: 1080 | 1440 | 2160;
  /** FlashVSR detail preference. Defaults to stable (More Stable). RelayVSR refuses it. */
  detailPreference?: 'stable' | 'sharper';
  /** FlashVSR processing speed. Defaults to stable (More Stable). RelayVSR refuses it. */
  processingSpeed?: 'stable' | 'faster';
  /**
   * Number of frames to generate. Most requests pass `duration` instead and let
   * the SDK calculate the model-correct count (`calculateVideoFrames()` returns
   * it). Pass `frames` when positions inside the clip must be exact, as with
   * MiniMax H3 `keyframes`, whose `frameIndex` values must fit the count; H3
   * takes `124 + n*17` (124, 141, 158, ... 362). When both are passed,
   * `duration` wins, except on video upscales.
   */
  frames?: number;
  /**
   * Duration of the video in seconds. Supported range 1 to 10 (WAN), 2 to 20 (LTX 2.5), 4 to 20 (LTX 2.3),
   * 4 to 15 (Seedance 2.0), 4 to 30 (Seedance 2.5 and 2.6), 3 to 15 (HappyHorse),
   * 2 to 30 (Wan 3), 2 to 45 (HappyWan / HappyWan Prime), 3 to 60 whole seconds (PixVerse V7),
   * or 5.17 to 15.08 seconds (MiniMax H3; 124 to 362 frames).
   *
   * The SDK automatically calculates the correct frame count based on the model:
   * - WAN 2.2: `duration * 16 + 1` (always 16fps generation)
   * - LTX 2.x: `duration * fps + 1`, snapped to frame step constraint
   * - Seedance: `duration * 24 + 1`
   * - HappyHorse: `duration * 24 + 1`
   * - Wan 3: `duration * 30 + 1`
   * - HappyWan / HappyWan Prime: `duration * 24 + 1`
   * - PixVerse V7: `duration * 24 + 1` (whole-integer seconds 3-60, default 5)
   * - MiniMax H3: `duration * 24` snapped to the `124 + n*17` grid and clamped
   *   to 124-362 frames (no `+1` term), so
   *   `duration: 6` renders 141 frames. Pass `frames` instead when MiniMax H3
   *   `keyframes` need an exact count.
   */
  duration?: number;
  /**
   * @deprecated Retired — sending this throws. Use `duration` instead, which
   * covers the same 2-30 second range for Wan 3.
   *
   * This let Wan 3 pick the output length after the job was admitted, so the
   * quote had to reserve the 30-second maximum and the artist was held at a
   * price the render rarely reached.
   */
  smartDuration?: boolean;
  /**
   * Frames per second for output video.
   *
   * **WAN 2.2 Models:** Only 16 or 32 fps allowed. The 32fps option is post-render
   * frame interpolation that doubles the output frames. Internal generation is always 16fps.
   *
   * **LTX 2.x Models:** Any value from 1-60 fps. This directly controls the generation
   * frame rate - there is no post-render interpolation.
   *
   * **Seedance Models:** Fixed 24fps external API generation.
   *
   * **HappyHorse Models:** Fixed 24fps external API generation.
   *
   * **Wan 3:** Fixed 30fps external API output.
   *
   * **HappyWan / HappyWan Prime:** Fixed 24fps external API output.
   *
   * **PixVerse V7:** Fixed 24fps external API output.
   *
   * **MiniMax H3 Models:** Omit this field.
   */
  fps?: number;
  /**
   * Explicit Seedance 2.5 or 2.6 multimodal-reference operation.
   *
   * This is serialized as routing metadata and validated again by the service
   * that dispatches the vendor request; it is not sent to GPU workers. `edit`
   * and `extend` require at least one reference video. `reference` requires at
   * least one loose image, video, or audio reference. Do not set this for
   * first/last-frame generation.
   */
  seedanceTaskType?: SeedanceTaskType;
  /**
   * Seedance 2.5 only: render this job as a 480p draft that can later be
   * finalized at 1080p or 4K with `seedanceDraftJobId`. Every normal Seedance 2.5
   * input is accepted (prompt, references, frames, duration, seed, audio,
   * `seedanceTaskType`), the size must be the 480p class, and the price is the
   * same as the same 480p job. A normal job can never be finalized, so choose
   * draft mode when submitting.
   *
   * A completed draft job reports `job.seedanceDraft` and
   * `job.seedanceDraftExpiresAt`, the time after which it can no longer be
   * finalized. Mutually exclusive with `seedanceDraftJobId`.
   */
  seedanceDraft?: boolean;
  /**
   * Seedance 2.5 only: finalize a completed draft at 1080p by default, or 4K
   * with `seedanceDraftFinalResolution`. This is the draft's
   * Sogni job id (`job.id` of a job created with `seedanceDraft: true`), on the
   * same `modelId`, by the account that created the draft, before
   * `seedanceDraftExpiresAt`.
   *
   * The final inherits the draft's prompt, media, duration, aspect ratio, seed
   * and audio setting: omit references, first/last frames, audio, `duration`,
   * `frames`, `ratio`, `seed`, `generateAudio` and `seedanceTaskType`, and pass
   * an empty `positivePrompt` (it is not used). `numberOfMedia` must be 1. The
   * output keeps the draft's aspect ratio and is priced at the selected final
   * resolution for its duration. `outputFormat` and `returnLastFrame` may still
   * be set. The completed final reports the draft it came from as `job.seedanceDraftJobId`.
   * Mutually exclusive with `seedanceDraft`.
   */
  seedanceDraftJobId?: string;
  /**
   * Seedance 2.5 draft finalization only: explicitly choose 1080p or 4K.
   * Requires `seedanceDraftJobId`. Omit to keep the existing 1080p final.
   * The server retains the draft's aspect ratio and prices the requested class.
   */
  seedanceDraftFinalResolution?: '1080p' | '4k';
  /**
   * @deprecated Ignored. Alibaba's Wan 3 API does not expose edit or extend
   * task modes. Pass `referenceVideo`/`referenceVideoUrls` for loose reference
   * conditioning; this does not guarantee source-video editing or extension.
   */
  wan3TaskType?: Wan3TaskType;
  /**
   * Optional HappyWan / HappyWan Prime loose-reference operation: `'reference'`,
   * `'edit'`, or `'extend'`.
   *
   * Omit for text-to-video and first/last-frame requests. Loose references
   * without `referenceTaskType` default to `'reference'`. `'edit'` requires at
   * least one reference video; `'extend'` requires at least one reference video
   * and accepts reference videos only (no reference images or audio).
   */
  referenceTaskType?: ReferenceTaskType;
  /**
   * Wan 3, HappyWan / HappyWan Prime, and PixVerse V7 output ratio. `adaptive` lets the
   * provider derive the canvas from the input media. `'21:9'` is supported by
   * HappyWan / HappyWan Prime and PixVerse V7 (`'3:2'` and `'2:3'` on PixVerse V7).
   */
  ratio?: Wan3Ratio | HappywanRatio | PixverseRatio;
  /**
   * Shift parameter for video diffusion models.
   * Controls motion intensity. Range: 1.0-8.0, step 0.1.
   * Default: 8.0 for regular models, 5.0 for speed lora (lightx2v) except s2v and animate which use 8.0
   */
  shift?: number;
  /**
   * @deprecated Accepted but has no effect. TeaCache was disabled on the Sogni
   * network in December 2026: the server never sends this value to a worker and
   * it never lowers the price. Leave it unset in new requests.
   *
   * The type and the range check (0.0-1.0) stay so existing callers keep
   * compiling and get the same errors as before. Models that already refused
   * it (MiniMax H3, video upscalers, video selection) still refuse it.
   */
  teacacheThreshold?: number;
  /**
   * Reference image for video workflows.
   * Maps to: startImage (i2v), characterImage (animate), referenceImage (s2v, ia2v)
   *
   * MiniMax H3 `i2v` accepts this first-frame anchor by itself, together with
   * `referenceImageEnd`, or can omit it when `referenceImageEnd` is supplied.
   *
   * On the MiniMax H3 `r2v` workflow (`minimax-h3-ref2va-fp8_r2v`) this is
   * reference image 1 (`<Picture 1>`) rather than a frame anchor, and it is
   * optional: the same slot can be filled from `contextImages` instead.
   */
  referenceImage?: InputMedia;
  /**
   * Loose image context references for Seedance, HappyHorse, Wan 3, and
   * HappyWan / HappyWan Prime. These must be publicly accessible HTTPS URLs
   * and are handed to the external vendor. Use referenceImage / referenceImageEnd
   * when the image should lock the first or last frame. HappyWan accepts up to
   * 50 reference images here.
   *
   * MiniMax H3 r2v does not accept URL references; use `referenceImage` and
   * `contextImages`, which the SDK uploads through Sogni's asset path.
   */
  referenceImageUrls?: string[];
  /**
   * Uploaded reference images for the MiniMax H3 `r2v` multi-reference workflow
   * (`minimax-h3-ref2va-fp8_r2v`), in the order the model is shown them.
   *
   * This is the video counterpart of `ImageProjectParams.contextImages`, and it
   * uses the same `contextImage1`..`contextImage9` upload slots used by Qwen
   * Image Edit and GPT Image. It exists because H3 is Comfy-native: the
   * worker builds the ComfyUI graph locally from Sogni-hosted assets.
   *
   * The uploaded reference set is `[referenceImage, ...contextImages]`. Both
   * fields count against the same 9-image ceiling. Images are optional when at
   * least one reference video is supplied. Prompt ordinals follow that
   * order: with `referenceImage` set, `contextImages[0]` is `<Picture 2>`;
   * without it, `contextImages[0]` is `<Picture 1>`. Entries must not be empty -
   * a hole would renumber every reference after it.
   *
   * Any other video model rejects this field.
   */
  contextImages?: InputMedia[];
  /**
   * Optional end image for i2v workflows. It can be provided alone for
   * last-frame-only generation, or with `referenceImage` to interpolate
   * between two images.
   *
   * MiniMax H3 `i2v` accepts either endpoint independently or both together,
   * with at least one required.
   *
   * Required, together with `referenceImage`, for the MiniMax H3 `flf2v`
   * workflow (`minimax-h3-fl2va-fp8_flf2v`), which always interpolates between
   * two anchor frames, and for the FastH3 audio-guide `flfa2v` workflow
   * (`minimax-h3-fastvideo-int8_flfa2v_turbo`), which adds a driving audio.
   *
   * Rejected by the MiniMax H3 `r2v` workflow, which has no closing frame to
   * pin. Its second reference image is the next entry in `contextImages`.
   */
  referenceImageEnd?: InputMedia;
  /**
   * MiniMax H3 intermediate keyframes: up to 8 still images, each pinned at a
   * chosen frame between the first and last frame. Accepted by every MiniMax H3
   * workflow except text-to-video and MiniMax H3 Control, 27 ids (`isMinimaxH3KeyframeModel()`):
   * image-to-video (`i2v`), first/last-frame (`flf2v`), Sound to Video (`ia2v`,
   * `flfa2v`, `a2v`) and Reference to Video (`r2v`). Any other model rejects a
   * non-empty list, and an empty list is the same as omitting the field.
   *
   * `frameIndex` is the 0-based pixel frame (`Math.round(seconds * 24)`),
   * an integer from 1 to `frames - 2` of the job's frame count, and every entry
   * needs its own frame and an image. Pass `frames` from the H3 grid (124, 141,
   * 158, ... 362) so that count is exact: `duration` snaps to the grid
   * (`duration: 6` renders 141 frames, not 144), and
   * `calculateVideoFrames(modelId, seconds, 24)` returns the count a duration
   * resolves to. Frame 0 and the last frame are never keyframes: `i2v`, `flf2v`
   * and `flfa2v` set them with `referenceImage` / `referenceImageEnd`, `ia2v`
   * sets frame 0 with `referenceImage`, and `a2v` and `r2v` cannot pin them.
   * Every workflow keeps its own upload rules.
   *
   * The prompt names each keyframe `<Picture N>`, numbered in time order after
   * the workflow's own pictures (the first and last frames, or the `r2v`
   * reference images), lists it in the alignment line (`r2v`: a keyframe entry,
   * the `keyframe completion` task and a retention entry), and describes what
   * it shows at its time, since H3's text encoder never sees the keyframe
   * images. Keyframes still never count as references. On Sound to Video the
   * audio drives the performance, and keyframes pin how it looks at their
   * times. When a keyframe changes the framing, camera angle, location or
   * light, start a new shot (a hard cut) at its time, `frameIndex / 24` seconds:
   * two differently framed or lit stills inside one continuous shot cross-fade
   * into each other, and a shot described differently from its still can flash
   * the still for a single frame.
   *
   * `keyframes[i].image` uploads to its own `keyframeImage<i+1>` slot, in array
   * order, so an `r2v` request carries its references (`referenceImage`,
   * `contextImages`) and its keyframes together. If no worker serving the model
   * can pin keyframes yet, the job is refused with error code 4100.
   */
  keyframes?: MinimaxH3Keyframe[];
  /**
   * Reference audio for audio-driven video workflows (s2v, ia2v, flfa2v, a2v).
   *
   * Required by the MiniMax H3 FastH3 audio-guide workflows (`ia2v`, `flfa2v`,
   * `a2v`; `minimax-h3-fastvideo-int8_*_turbo` and `..._turbo_2stage`), whose
   * output carries this audio trimmed to the video length.
   *
   * On the MiniMax H3 `r2v` workflow this is standalone reference audio 1 - a
   * voice or soundtrack the prompt assigns a job to, not a track the video is
   * driven by. It is the first item in `[referenceAudio, ...referenceAudios]`.
   */
  referenceAudio?: InputMedia;
  /**
   * Additional uploaded standalone audio references for MiniMax H3 r2v.
   * Together with `referenceAudio`, at most three clips are accepted. Entries
   * are uploaded to distinct S3 objects and retain array order.
   */
  referenceAudios?: InputMedia[];
  /**
   * Audio context references for Seedance. These must be publicly accessible
   * HTTPS URLs. Seedance 2.0 requires at least one image or video alongside
   * audio; Seedance 2.5 and 2.6 also support audio-only loose-reference requests.
   * MiniMax H3 r2v uses uploaded `referenceAudios` instead.
   */
  referenceAudioUrls?: string[];
  /**
   * One public Wan 3 document URL (DOCX, DOC, XLSX, XLS, PPTX, PPT, PDF, TXT,
   * KEY, PAGES, NUMBERS, or Markdown; up to 100 MB). PDF, DOCX, DOC, PPTX,
   * PPT, KEY, and PAGES inputs are limited to 50 pages. Mutually exclusive
   * with `referenceLinkUrl` and with first/last-frame anchors.
   */
  referenceFileUrl?: string;
  /**
   * One public webpage URL for Wan 3 context. Mutually exclusive with
   * `referenceFileUrl` and with first/last-frame anchors.
   */
  referenceLinkUrl?: string;
  /**
   * Expand the video prompt server-side before rendering.
   *
   * Supported across all generative video models:
   * - Wan 3 / Wan 3 Uncensored default to `true` when omitted (preserving
   *   existing integrations). Pass `false` for literal prompts or after
   *   client-side Screenwriter expansion.
   * - All other video models (HappyWan, Seedance, MiniMax H3, LTX, Wan 2.2)
   *   default to `false` when omitted. Pass `true` to opt into Sogni's AI
   *   Screenwriter prompt expansion.
   */
  promptExtend?: boolean;
  /**
   * Selects who performs prompt expansion when `promptExtend` is enabled:
   * - `'sogni'` (default): Sogni's model-aware AI Screenwriter.
   * - `'vendor'`: The upstream provider's native prompt expander, available
   *   only on models whose provider supports it (currently Wan 3 / Wan 3
   *   Uncensored). Rejected on models without a native vendor expander.
   * - Any non-empty Sogni LLM model ID to override the Screenwriter model.
   */
  promptExtendModel?: 'sogni' | 'vendor' | (string & {});
  /** Opt into checked image bindings and incomplete-script review for Wan 3 expansion. */
  referenceFidelity?: boolean;
  /** @internal Server-issued render session for an admitted hosted operation. */
  renderSession?: string;
  /** Source fields joined by the first-party Wan writer host. */
  referenceFidelitySource?: { source: string; negative: string };
  /** @deprecated Ignored by Wan 3. */
  watermark?: boolean;
  /**
   * Include the model's generated/native audio track when supported. Audio is
   * enabled by default; set to false to return a video without an audio track.
   */
  generateAudio?: boolean;
  /**
   * MiniMax H3 video extension delivery (a `referenceVideo` on a model
   * `isMinimaxH3ExtendModel` accepts): `'extended'`, the default on text-to-video
   * extend models, delivers the source and the new footage as one video, its
   * audio crossfaded at the join; `'continuation'` delivers the new footage
   * alone.
   *
   * On MiniMax H3 Prism (`minimax-h3-prism-int8_r2v`,
   * `minimax-h3-prism-int8_r2v_2stage`) and Singularity V3
   * (`minimax-h3-singularity-v3-int8_r2v`,
   * `minimax-h3-singularity-v3-int8_r2v_2stage`), setting `extendOutput`
   * alongside `referenceVideo` explicitly opts into video extension (unnumbered
   * `referenceVideo` with optional `contextImages` 1..9, `referenceAudio`/
   * `referenceAudios` 1..3, and `loras`), while omitting `extendOutput` keeps
   * `referenceVideo` as the first numbered R2V reference video.
   */
  extendOutput?: 'extended' | 'continuation';
  /**
   * Optional ForecastCache step-caching preset for MiniMax H3 Standard (20-step,
   * including `_2stage`) and MiniMax H3 Control (40-step) models.
   *
   * - Omitted or `'off'`: full denoising steps at 1.00x price (default for backward compatibility).
   * - `'conservative'`: modest Stage-1 speedup (`reuse_threshold=0.12`) with discounted Stage-1 price.
   * - `'standard'`: stronger Stage-1 speedup (`reuse_threshold=0.20`) with larger Stage-1 discount.
   *
   * Only `'off'` or omitted is valid on Balanced, Turbo, FastH3, Prism, Singularity V3, Omni, or non-H3 models.
   */
  forecastCache?: ForecastCacheMode;
  /**
   * Reference audio for ID-LoRA speaker identity transfer (LTX-2.3 only).
   * Provide a ~5 second audio clip of the target speaker's voice.
   * The model uses this to transfer vocal identity into the generated video.
   * Available on t2v, i2v, and v2v LTX-2.3 workflows.
   * Not compatible with audio-driven workflows (s2v, ia2v, a2v).
   */
  referenceAudioIdentity?: InputMedia;
  /**
   * Controls how strongly the speaker's vocal identity is applied.
   * Uses an extra forward pass per denoising step to amplify identity features.
   * Range: 0-10. Default: 3.0. Set to 0 to disable (skips extra forward pass).
   * Only used when referenceAudioIdentity is provided.
   */
  audioIdentityStrength?: number;
  /**
   * Audio start position in seconds for audio-driven workflows (s2v, ia2v, flfa2v, a2v).
   * Specifies where to begin reading from the audio file.
   * Default: 0
   */
  audioStart?: number;
  /**
   * Audio duration in seconds for audio-driven workflows (s2v, ia2v, a2v).
   * Specifies how many seconds of audio to use.
   * If not provided, defaults to 30 seconds on the server.
   */
  audioDuration?: number;
  /**
   * Reference video for animate and v2v (ControlNet) workflows.
   * Maps to: drivingVideo (animate-move), sourceVideo (animate-replace), referenceVideo (v2v)
   *
   * On the MiniMax H3 `r2v` workflow this is reference video 1 (`<Video 1>`,
   * read as 24fps) that the prompt assigns a job to - camera movement,
   * blocking, or subject motion - rather than a source clip to transform. Its
   * own soundtrack is also presented to the model, numbered before any
   * standalone reference audio. It is the first item in
   * `[referenceVideo, ...referenceVideos]`.
   */
  referenceVideo?: InputMedia;
  /**
   * Additional uploaded video references for MiniMax H3 r2v. Together with
   * `referenceVideo`, at most three clips are accepted. Entries are uploaded to
   * distinct S3 objects and retain array order.
   */
  referenceVideos?: InputMedia[];
  /**
   * Optional duration hints, in seconds, for uploaded MiniMax H3 r2v videos in
   * `[referenceVideo, ...referenceVideos]` order.
   *
   * When supplied, the array must have the same length as that list; each clip
   * must be 2-15 seconds and all clips together may total at most 15 seconds.
   * These values enable early client-side validation only. Socket probes the
   * uploaded files, overwrites caller claims, and uses measured durations for
   * pricing and job admission. Omit this field when duration is unavailable.
   */
  referenceVideoDurations?: number[];
  /**
   * Preserve the start time of each paired MiniMax H3 r2v reference soundtrack
   * during encoding (requires an uploaded numbered r2v reference video; not
   * supported on Prism or Singularity V3 video extension).
   */
  alignReferenceVideoAudio?: boolean;
  /**
   * Legacy MiniMax H3 reference-video preference, retained for compatibility.
   * @deprecated Current services select compression automatically. Leave unset for new requests.
   */
  referenceVideoCompression?: 'none' | 'vpack';
  /**
   * Inpaint mask IMAGE for distilled LTX 2.5 or LTX 2.3 v2v inpaint workflows.
   * White pixels mark the region to regenerate. Maps to jobKey 'referenceMask'.
   * Used by the 'inpaint' control type. MiniMax H3 Control reads it with any
   * control type, as a still mask over the source `referenceVideo`.
   */
  referenceMask?: InputMedia;
  /**
   * MiniMax H3 Control only; other models ignore it. A moving black-and-white mask
   * video: paint white over what you want to replace. Use it or `referenceMask`,
   * not both, together with the source `referenceVideo`. The whole clip is redrawn
   * with the same layout and motion, so faces and lettering outside the mask can
   * change; `controlNet.preserveUnmasked` needs a still `referenceMask`.
   */
  referenceMaskVideo?: InputMedia;
  /**
   * MiniMax H3 Control only; other models ignore it. A prepared control-map video
   * (depth, pose or edges) for the chosen type. The worker skips map extraction
   * for it. It can replace `referenceVideo` when no mask is used.
   */
  controlVideo?: InputMedia;
  /**
   * Video context references for Seedance. These must be
   * publicly accessible HTTPS URLs, and map to Seedance reference_video assets.
   * MiniMax H3 r2v uses uploaded `referenceVideos` instead.
   */
  referenceVideoUrls?: string[];
  /**
   * Control parameters for LTX 2.5 or LTX 2.3 v2v workflows.
   * Specifies which control signal to extract from the reference video.
   */
  controlNet?: VideoControlNetParams;
  /**
   * Detailer LoRA strength for LTX 2.5 or LTX 2.3 v2v IC-Control workflows.
   * The detailer LoRA is always loaded alongside the control LoRA (canny/pose/depth).
   * Range: 0.0-1.0, default 0.6.
   */
  detailerStrength?: number;
  /**
   * Video start position in seconds for animate workflows (animate-move, animate-replace).
   * Specifies where to begin reading from the reference video file.
   * Default: 0
   */
  videoStart?: number;
  /**
   * Trim the last frame from the generated video.
   * Used for seamless stitching of transition videos where the last frame
   * duplicates the end reference image.
   * Default: false
   */
  trimEndFrame?: boolean;
  /**
   * Output video width. Only used if `sizePreset` is "custom"
   */
  width?: number;
  /**
   * Output video height. Only used if `sizePreset` is "custom"
   */
  height?: number;
  /**
   * Sampler, available options depend on the model. Use `sogni.projects.getModelOptions(modelId)`
   * to get the list of available samplers.
   */
  sampler?: string;
  /**
   * Scheduler, available options depend on the model. Use `sogni.projects.getModelOptions(modelId)`
   * to get the list of available schedulers.
   */
  scheduler?: string;
  /**
   * First frame strength for LTX-2.3 keyframe interpolation (when referenceImageEnd is provided).
   * Controls how strictly the first frame is matched.
   * Range: 0.0-1.0, default 0.6. Set to 0 to disable first frame (last-frame-only mode).
   */
  firstFrameStrength?: number;
  /**
   * Last frame strength for LTX-2.3 keyframe interpolation (when referenceImageEnd is provided).
   * Controls how strictly the last frame is matched.
   * Range: 0.0-1.0, default 0.6.
   */
  lastFrameStrength?: number;
  /**
   * Output video format. Defaults to 'mp4'; 'mov' is supported by Seedance 2.5,
   * Seedance 2.6, and HappyWan / HappyWan Prime.
   */
  outputFormat?: VideoOutputFormat;
  /**
   * Seedance 2.5 / Seedance 2.6 / MiniMax H3 / HappyWan: export a final-frame
   * image; refresh with job.getLastFrameUrl().
   */
  returnLastFrame?: boolean;
  /**
   * SAM2 click coordinates for subject detection in animate-replace workflows.
   * Array of {x, y} coordinate objects indicating where the subject is located
   * in the reference image.
   *
   * Coordinates can be normalized (0.0-1.0) or absolute pixel values.
   * Normalized coordinates are automatically converted to pixel values by the server.
   * If not provided, the server defaults to the center of the frame.
   *
   * Example: [{ x: 0.5, y: 0.5 }] for center of frame
   */
  sam2Coordinates?: Array<{ x: number; y: number }>;
  /**
   * Outpaint canvas anchor for distilled LTX 2.5 or LTX 2.3 v2v outpaint workflows.
   * Determines where the original frame is placed within the expanded canvas.
   * Default: 'center'.
   */
  outpaintPosition?: 'center' | 'top' | 'bottom' | 'left' | 'right';
}

export interface Sam3PromptPoint {
  /** Horizontal coordinate normalized to the original source image width. */
  x: number;
  /** Vertical coordinate normalized to the original source image height. */
  y: number;
  label: 'positive' | 'negative';
}

export interface Sam3PromptBox {
  /** Normalized top-left and bottom-right coordinates. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /**
   * `positive` (the default) is an example of the thing to select. `negative`
   * excludes one instance of a text-prompted concept — "every dog but this
   * one" — and requires `text`, since the point path cannot express it.
   */
  label?: 'positive' | 'negative';
}

/**
 * A selection made from a drawn region instead of clicks, boxes or text. The
 * region starts the tracker on the prompt frame, as a click does, so that
 * frame's mask is the tracker's own shape for the region rather than the exact
 * drawing, consistent with the frames around it. Draw it tight: background or
 * a foreground object inside the region stays in the mask for several frames.
 */
export interface Sam3PromptMask {
  /**
   * 1 to 64 rings of `[x, y]` points, each 3 to 2048 points and 4096 points in
   * total; a whole prompt holds at most 4096 across its objects and frames.
   * Coordinates are normalized to the source frame (0 to 1, origin top
   * left). Rings fill even-odd: a ring inside another ring is a hole.
   */
  polygons: Array<Array<[number, number]>>;
}

/**
 * One object to select in a video: exactly one of `points` (with at most one
 * box), `boxes`, `text` (with optional signed boxes) or `mask`.
 */
export interface Sam3VideoSelection extends Pick<
  Sam3ImagePrompt,
  'points' | 'boxes' | 'text' | 'threshold' | 'multimask'
> {
  /**
   * Select this drawn region. Not combinable with `points`, `boxes`, `text`,
   * `threshold` or `multimask`; `objectIndex` must be 0 or absent.
   */
  mask?: Sam3PromptMask;
  /** Zero-based candidate in confidence order. Defaults to the best match. */
  objectIndex?: number;
}

/** One prompted frame of `Sam3VideoPrompt.frames`: a selection plus the source frame it refers to. */
export type Sam3VideoFramePrompt = Sam3VideoSelection & {
  /** Zero-based source frame. Each entry names a different frame. */
  frameIndex: number;
};

/**
 * A bounded prompt for SAM 3 video selection. Output is one hard binary mask
 * video. By default it selects one object (`points`, `boxes` or `text`) on one
 * frame and tracks it through the clip.
 *
 * `mask`, `objects`, `frames` and `memory` are optional and absent by default;
 * a prompt without them behaves exactly as before.
 */
export interface Sam3VideoPrompt extends Omit<Sam3ImagePrompt, 'applyMask' | 'maxInstances'> {
  /**
   * Zero-based source frame the selection refers to. Defaults to 0. Not used
   * with `frames`, where each entry carries its own.
   */
  frameIndex?: number;
  /** Zero-based text candidate or supplied box. Point prompts require 0. Defaults to 0. */
  objectIndex?: number;
  output?: 'mask';
  edges?: 'hard';
  /**
   * Select a drawn region on the prompt frame instead of `points`, `boxes` or
   * `text`. Not combinable with them, nor with `threshold` or `multimask`;
   * `objectIndex` must be 0 or absent.
   */
  mask?: Sam3PromptMask;
  /**
   * Track 2 to 16 objects together and merge them into one mask: a crowd, a
   * figure plus the prop it holds, a monitor plus the webcam on it. Every
   * object is selected on `frameIndex` and tracked jointly; every output frame
   * is the union of their masks. Requires `combine: 'union'`. Put each object's
   * selection inside its entry: the top-level `points`, `boxes`, `text`,
   * `mask`, `threshold`, `multimask` and `objectIndex` are rejected alongside
   * `objects`, and so is `frames`.
   */
  objects?: Sam3VideoSelection[];
  /** How `objects` combine into the output. Required with `objects`; `'union'` is the only value. */
  combine?: 'union';
  /**
   * Prompt the same object on 2 to 8 different source frames. Each output frame
   * takes the track from the nearest prompted frame (ties go to the earlier
   * one), so the whole clip is still tracked about once. Use it for a loop
   * whose last frame repeats its first (prompt frame 0 and the last frame with
   * the same selection), or to correct drift mid-clip. Rejected together with
   * the top-level `frameIndex`, the top-level selection fields and `objects`.
   */
  frames?: Sam3VideoFramePrompt[];
  /**
   * How tracking carries from one 32-frame chunk to the next. `'chunk'` (the
   * default, the original behaviour) seeds each chunk from the previous chunk's
   * last mask; an object lost at the end of a chunk is not found again.
   * `'anchor'` tracks every chunk from the prompt frame and its selection
   * instead, so tracking errors do not carry from chunk to chunk and a lost
   * object can be picked up again, but the mask can shift where a chunk starts.
   */
  memory?: 'chunk' | 'anchor';
}

export interface Sam3ImagePrompt {
  points?: Sam3PromptPoint[];
  boxes?: Sam3PromptBox[];
  text?: string;
  /**
   * With `points`, a pass/fail gate: the job fails if the best candidate scores
   * below it. With `text`, the detection filter applied to concept matches.
   * Defaults to 0.5.
   */
  threshold?: number;
  /**
   * Choose among SAM's whole/part/subpart candidates for one ambiguous click.
   * Point prompts only — supplying it with `text` is rejected.
   */
  multimask?: boolean;
  /**
   * Return the selection cut out of the source as an RGBA PNG, with the mask
   * carried in alpha, instead of the bare black-and-white mask. Defaults to
   * false so existing callers keep receiving a mask.
   */
  applyMask?: boolean;
  /**
   * Keep only the highest-scoring N selections, 1 to 16. With `text` those are
   * distinct instances of the concept, so `maxInstances: 1` returns just the
   * strongest match instead of every match merged together; with `points` they
   * are SAM's whole/part/subpart candidates for the one clicked object.
   * Defaults to keeping every selection above `threshold`.
   */
  maxInstances?: number;
}

/**
 * Which Pixal3D reconstruction graph to run.
 *
 * ComfyUI registers one graph under the single-view workflow id
 * (`pixal3d_int8_i23d`). `i23d-birefnet` isolates the subject with BiRefNet and
 * takes no prompt. Leave it unset to let the worker choose that shipped default.
 * The multi-view id (`pixal3d_multiview_int8_i23d`) has no selector.
 */
export type Pixal3dTemplateVariant = 'i23d-birefnet';

/**
 * Scale of the opt-in Kandinsky ImageSR 2.0 upscaler (`kandinsky_imagesr2_int8_convrot`):
 * `x1` (the original size), `x2` (the default when omitted) or `x4`.
 */
export type KandinskyImageSr2Variant = 'x1' | 'x2' | 'x4';

/**
 * Pixal3D image-to-3D generation options, accepted by both `pixal3d_int8_i23d`
 * and `pixal3d_multiview_int8_i23d`. `textureSize`, `meshTargetFaces`,
 * `normalMapSize` and `ambientOcclusionSize` may only REDUCE work: each maximum
 * is the shipped default, so a smaller value simply costs less to produce.
 * `shapeResolution` defaults to 1024; 1536 is a priced step up.
 *
 * `meshTargetFaces` is the one most worth setting. The 700,000-triangle default
 * is far heavier than a real-time engine wants, so asking for less yields a
 * more useful asset.
 */
export interface Pixal3dGenerationOptions {
  /**
   * Which reconstruction graph to run. Unset means the worker's own default.
   * Only `pixal3d_int8_i23d` accepts it.
   */
  templateVariant?: Pixal3dTemplateVariant;
  /** Base-colour bake and UV atlas resolution, 1024 to 4096. Default 4096. */
  textureSize?: number;
  /** Decimation target in triangles, 5000 to 700000. Default 700000. */
  meshTargetFaces?: number;
  /** Normal map resolution, 512 to 2048. Default 2048. */
  normalMapSize?: number;
  /** Ambient occlusion map resolution, 256 to 1024. Default 1024. */
  ambientOcclusionSize?: number;
  /** Sparse-latent upsampling resolution, 1024 or 1536. Default 1024; 1536 costs more. */
  shapeResolution?: number;
}

/**
 * Orbit views for Pixal3D multi-view reconstruction
 * (`pixal3d_multiview_int8_i23d`). `startingImage` is the FRONT view and is
 * required; each orbit view is optional and any subset may be sent. Every view
 * must show the same object at the same height, 90 degrees apart around it at
 * eye level, like a character turnaround sheet.
 *
 * Views are named from the subject's own point of view, not the viewer's:
 *
 * - `leftViewImage`: the subject turned so ITS OWN LEFT SIDE faces the camera
 *   (the subject faces screen-left). Uploaded as `contextImage1`.
 * - `backViewImage`: the subject seen from behind. Uploaded as `contextImage2`.
 * - `rightViewImage`: the subject turned so ITS OWN RIGHT SIDE faces the camera
 *   (the subject faces screen-right). Uploaded as `contextImage3`.
 *
 * Swapping left and right builds a model turned 180 degrees. Some turnaround
 * templates label the photo of the subject's right side "left"; follow the
 * definitions above, not those labels. `pixal3d_int8_i23d` and every other
 * model refuse these fields, and both Pixal3D ids refuse `contextImages`.
 */
export interface Pixal3dMultiViewImages {
  /** Subject's own left side toward the camera (subject faces screen-left). */
  leftViewImage?: InputMedia;
  /** Subject seen from behind. */
  backViewImage?: InputMedia;
  /** Subject's own right side toward the camera (subject faces screen-right). */
  rightViewImage?: InputMedia;
}

/** One SAM3 selection: a concept instance, or a candidate for one click. */
export interface Sam3Selection {
  /** Model confidence, 0 to 1. */
  score: number | null;
  /** Normalized [x0, y0, x1, y1]; null for an empty selection. */
  box: [number, number, number, number] | null;
  /** Fraction of the source this selection covers, 0 to 1. */
  coverage: number;
  /** Whether this selection is part of the returned mask. */
  included: boolean;
}

export interface ImageProjectParams
  extends
    BaseProjectParams,
    Omit<Pixal3dGenerationOptions, 'templateVariant'>,
    Pixal3dMultiViewImages {
  type: 'image';
  /**
   * Worker template selector. `pixal3d_int8_i23d` accepts `i23d-birefnet`;
   * `kandinsky_imagesr2_int8_convrot` accepts `x1` (enhance at the original size), `x2` (default) or `x4`. Other models refuse it.
   * For Kandinsky ImageSR 2.0, `width` and `height` are the SOURCE image's pixels
   * (at least 64 px each side, at most 9 tiles at x1, 25 at x2 or 121 at x4; timed up to 2048x2048 at x1, x2 and x4) and `startingImage` is required.
   */
  templateVariant?: Pixal3dTemplateVariant | KandinskyImageSr2Variant;
  /** MOSS only: horizontal spatial scaling, 0–100; 1 is neutral. Changes composition, not output size. */
  mossRopeScaleX?: number;
  /** MOSS only: vertical spatial scaling, 0–100; 1 is neutral. */
  mossRopeScaleY?: number;
  /**
   * Opt-in seamless edge-wrapping along X and/or Y for supported ComfyUI DiT image models
   * (Krea 2, FLUX.1, FLUX.3 Klein, MOSS Image SFT/DMD8, Qwen Image, Z-Image).
   * Pass `true` for both axes or `{ x?: boolean; y?: boolean }`. Omitted/false preserves existing behavior.
   */
  seamlessTiling?: SeamlessTilingOption;
  /**
   * Number of previews to generate. Note that previews affect project cost
   */
  numberOfPreviews?: number;
  /**
   * Starting image for img2img workflows. For Pixal3D it is the source image,
   * and for `pixal3d_multiview_int8_i23d` the required FRONT view.
   * Supported types:
   * `File` - file object from input[type=file]
   * `Buffer` - Node.js buffer object with image data
   * `Blob` - blob object with image data
   * `true` - indicates that the image is already uploaded to the server
   */
  startingImage?: InputMedia;
  /** Ming Image 0.2 Design-Layer only. The starting image supplies the canvas aspect. */
  mingLayers?: MingLayerOptions;
  /**
   * Interactive selection prompt for the SAM3 image segmentation
   * workflow. Coordinates are normalized from 0 to 1 and refer to the original
   * `startingImage`; one source image produces one lossless binary PNG mask.
   */
  sam3Prompt?: Sam3ImagePrompt;
  /**
   * Return an RGBA cutout instead of the bare mask.
   *
   * Only for `birefnet_image_background_removal_fp16`, which requires a
   * `startingImage` and takes no prompt. Left unset (the default) the job
   * returns the foreground matte at the source dimensions; set, it returns the
   * source image carrying that matte as its alpha channel, so the mask is still
   * recoverable from the artifact.
   *
   * SAM 3 has its own `applyMask`, inside `sam3Prompt`. They are different
   * fields on different models and are not interchangeable.
   */
  applyMask?: boolean;
  /**
   * How strong effect of starting image should be. From 0 to 1, default 0.5
   */
  startingImageStrength?: number;
  /**
   * Context images for multi-reference image generation.
   * GPT Image 2 supports up to 16 context images.
   * Seedream 5.0 Pro and Seedream 5.5 support up to 10 context images.
   * Qwen Image Edit supports up to 3 context images.
   * Krea 2 Identity Edit and General Edit support up to 2 context images.
   * Legacy Flux Kontext matching supports up to 2 context images.
   */
  contextImages?: InputMedia[];
  /**
   * Sampler, available options depend on the model. Use `sogni.projects.getModelOptions(modelId)`
   * to get the list of available samplers.
   */
  sampler?: string;
  /**
   * Scheduler, available options depend on the model. Use `sogni.projects.getModelOptions(modelId)`
   * to get the list of available schedulers.
   */
  scheduler?: string;
  /**
   * VAE filename, available options depend on the model. Use `sogni.projects.getModelOptions(modelId)`
   * to get the list of available VAEs.
   */
  vae?: string;
  /**
   * Size preset ID to use. You can query available size presets
   * from `sogni.projects.sizePresets(network, modelId)`
   */
  sizePreset?: 'custom' | string;
  /**
   * Output image width. Only used if `sizePreset` is "custom"
   */
  width?: number;
  /**
   * Output image height. Only used if `sizePreset` is "custom"
   */
  height?: number;
  /**
   * ControlNet model parameters
   */
  controlNet?: ControlNetParams;
  /**
   * Output format: 'png', 'jpg', or 'webp'. Defaults to 'png'.
   */
  outputFormat?: ImageOutputFormat;
  /**
   * Ming Image 0.2 Design text-to-image only (edits are opaque). Set to true for a transparent
   * background in PNG (default) or WebP. The server adds the alpha prompt prefix and keeps your
   * original prompt.
   */
  transparentBackground?: boolean;
  /** Embed the generation prompt/settings in worker image metadata. Defaults to true. */
  embedPromptMetadata?: boolean;
  /**
   * GPT Image quality preset (2.5 also supports xhigh/max). Only used by external OpenAI image models.
   * Defaults to 'medium'.
   */
  gptImageQuality?: GptImageQuality;
  /**
   * GPT Image background mode (transparency requires 2.5 and PNG/WebP). Only used by external OpenAI image models.
   */
  gptImageBackground?: GptImageBackground;
  /** JPEG/WebP compression (0–100). Omit for PNG. */
  gptImageOutputCompression?: number;
  /** GPT Image 2.6 planning effort. Omitted uses the provider's high setting. */
  gptImageComplexity?: 'low' | 'medium' | 'high';
  /** Animated GIF only: 2–16 frames, default 9. */
  gptImageFrameCount?: number;
  /** Animated GIF only: 20–2000 ms per frame, rounded to 10 ms by OpenAI. */
  gptImageFrameDurationMs?: number;
  /** Annotation overlay for the first edit reference; cannot combine with a mask. */
  gptImageMarkupUrl?: string;
  /** PNG alpha mask URL or data URI matching contextImages[0]. Transparent regions are edited. */
  gptImageMaskUrl?: string;
  /** PNG alpha mask, uploaded in the referenceMask asset slot for durable replay. */
  gptImageMask?: InputMedia;
  /**
   * Seedream 5.5 only: `'transparent'` returns an RGBA image,
   * `'auto'` lets the model decide, `'opaque'` (the default) returns RGB.
   * Transparent and auto need PNG or WebP output and cannot combine with
   * layer decomposition.
   */
  seedreamBackground?: SeedreamBackground;
  /**
   * Split exactly one context image into a base image and RGBA PNG layers:
   * up to 16 layers on Seedream 5.0 Pro, up to 99 on Seedream 5.5.
   * The aspect ratio follows the input, `numberOfMedia` must be 1,
   * and the completed job carries the layers in `job.layers`; `job.resultUrl`
   * is the base image.
   */
  seedreamLayerDecomposition?: boolean;
  /** Resolution of the base and extracted layers. Defaults to 1.5K. */
  seedreamLayerSize?: SeedreamLayerSize;
  /**
   * Seedream 5.5 layer decomposition only: the most images to
   * return, base included, an integer from 2 to 100. Defaults to 17.
   */
  seedreamLayerMaxImages?: number;
  /**
   * Seedream 5.5 layer decomposition only: also return rich-text
   * recognition (`layer.textRecognition`) for layers of regular text.
   * Defaults to false.
   */
  seedreamLayerTextRecognition?: boolean;
}

export interface SeedAudioArtifact {
  id: string;
  kind: 'audio' | 'video' | 'subtitle';
  format: string;
  trackType?: string;
  description?: string;
  languageRole?: 'source' | 'target';
  sizeBytes: number;
}

export type SeedAudioInclude =
  | 'video_url'
  | 'subtitles.srt'
  | 'subtitles.jsonl'
  | 'subtitles_source.srt'
  | 'subtitles_source.jsonl';

export interface SeedAudioDubbing {
  targetLanguage: string;
  glossaries?: Array<{ source: string; target?: string }>;
  customSubtitleUrl?: string;
  dialogueEnhancement?: 'off' | 'low' | 'medium' | 'high';
}

export interface AudioProjectParams extends BaseProjectParams {
  type: 'audio';
  /** Seed Audio 1.5. Use generate with a video and voice references to recast a scene. */
  seedAudioOperation?: 'generate' | 'separate' | 'translate';
  seedAudioInclude?: SeedAudioInclude[];
  seedAudioQuoteId?: string;
  seedAudioSampleRate?: 8000 | 16000 | 24000 | 32000 | 44100 | 48000;
  seedAudioSpeechRate?: number;
  seedAudioPitchRate?: number;
  seedAudioLoudnessRate?: number;
  seedAudioDubbing?: SeedAudioDubbing;
  referenceAudioUrls?: string[];
  referenceVideoUrls?: string[];
  referenceImageUrls?: string[];
  /**
   * Duration of the audio in seconds (10-600, default: 30)
   */
  duration?: number;
  /**
   * Beats per minute (30-300, default: 120)
   */
  bpm?: number;
  /**
   * Time signature (2, 3, 4, or 6 - default: 4)
   */
  timesignature?: string;
  /**
   * Music lyrics language or speech language. Seed TTS accepts auto or a code from its voice catalog.
   */
  language?: string;
  /**
   * Song lyrics. Omit for instrumental generation.
   */
  lyrics?: string;
  /**
   * Key/scale setting (e.g., "C major", "A minor"). Omitted to use server default.
   */
  keyscale?: string;
  /**
   * Enable AI composer mode for higher quality music generation (default: true).
   * Disable for faster generation or when using reference audio.
   * Maps to generate_audio_codes in the ComfyUI workflow.
   */
  composerMode?: boolean;
  /**
   * How closely the AI composer follows your prompt (0-10, default: 2.0).
   * Higher values = stricter prompt adherence.
   * Maps to cfg_scale in the ComfyUI workflow.
   */
  promptStrength?: number;
  /**
   * Composition variation / temperature (0-2, default: 0.85).
   * Higher = more creative, lower = more predictable.
   * Maps to temperature in the ComfyUI workflow.
   */
  creativity?: number;
  /**
   * Shift parameter for ModelSamplingAuraFlow (1-6, default: 3 for turbo).
   * Controls how denoising effort is distributed across generation steps.
   * Higher values front-load structure/composition, producing more coherent arrangements.
   * Lower values distribute effort evenly, focusing more on detail/texture.
   * Official ComfyUI template uses shift=3 for ACE-Step 1.5 Turbo.
   */
  shift?: number;
  /**
   * Sampler, available options depend on the model.
   */
  sampler?: string;
  /**
   * Scheduler, available options depend on the model.
   */
  scheduler?: string;
  /**
   * Output audio format. Defaults to mp3. Seed TTS accepts mp3, wav and ogg (Opus).
   */
  outputFormat?: AudioOutputFormat | 'ogg_opus' | 'pcm';
  /**
   * Speech only. Preset studio voice to speak in, for models that offer them
   * (Qwen3-TTS CustomVoice: serena, vivian, uncle_fu, ryan, aiden, ono_anna,
   * sohee, eric, dylan). Ignored by music models, which have no voice roster.
   */
  speaker?: string;
  /** Seed TTS 3.0 preset delivery. Speed and volume are multipliers (0.5–2), pitch is semitones (-12–12). */
  speechDelivery?: { speed?: number; volume?: number; pitch?: number };
  /** Request SRT captions and word-level JSON timing with a Seed TTS 3.0 recording. */
  speechCaptions?: boolean;
  /** Seed TTS script interpretation and recording settings. A WAV has no compressed bitrate. */
  speechOptions?: {
    privateVoiceId?: string;
    activateVoice?: boolean;
    /** Cloned voices only: increase speaker similarity to the enrolled recording. */
    similarityBoost?: boolean;
    /** Link sequential Seed TTS 3.0 requests in one conversation/chapter for prosody continuity. */
    sessionId?: string;
    dictionaryRevision?: number;
    streamPlayback?: boolean;
    inputFormat?: 'text' | 'ssml';
    sampleRate?: number;
    bitRate?: number;
    trailingSilenceMs?: number;
    normalizeText?: boolean;
    parseMarkdown?: boolean;
  };
  /**
   * Speech only. A written direction for the delivery. On Qwen3-TTS CustomVoice
   * it restyles the chosen voice ("whispering, close to the mic") without
   * changing who it is; on VoiceDesign it describes the voice to invent and is
   * required.
   */
  instruct?: string;
  /**
   * Speech only. The exact transcript of `referenceAudio`. Supplying it lets a
   * voice clone condition on the recording itself rather than on the speaker
   * embedding alone, which is markedly closer to the source.
   */
  referenceText?: string;
  /** Voice cloning only: condition on each complete script chunk before speaking.
   * Omitted/false preserves incremental text conditioning. Does not disable chunking.
   * For full-text cloning, try creativity: 0.6; the sampling default remains 0.9.
   */
  fullText?: boolean;
  /**
   * Speech only. Three to thirty seconds of the voice to clone, as one person
   * speaking cleanly. Required by Qwen3-TTS Voice Clone and unused elsewhere.
   */
  referenceAudio?: InputMedia;
}

export type ProjectParams = ImageProjectParams | VideoProjectParams | AudioProjectParams;

export function isVideoParams(params: ProjectParams): params is VideoProjectParams {
  return params.type === 'video';
}

export function isImageParams(params: ProjectParams): params is ImageProjectParams {
  return params.type === 'image';
}

export function isAudioParams(params: ProjectParams): params is AudioProjectParams {
  return params.type === 'audio';
}

/**
 * Supported audio formats
 */
export type AudioFormat = 'm4a' | 'mp3' | 'wav' | 'flac';

/**
 * Supported video formats
 */
export type VideoFormat = 'mp4' | 'mov';

/**
 * Parameters for image asset URL requests (upload/download)
 */
export type ImageUrlParams = {
  /** Refresh one layer (`zIndex` 1-99) of a completed Seedream extraction. */
  layerIndex?: number;
  imageId: string;
  jobId: string;
  type:
    | 'preview'
    | 'complete'
    | 'startingImage'
    | 'cnImage'
    | 'contextImage1'
    | 'contextImage2'
    | 'contextImage3'
    | 'contextImage4'
    | 'contextImage5'
    | 'contextImage6'
    | 'contextImage7'
    | 'contextImage8'
    | 'contextImage9'
    | 'contextImage10'
    | 'contextImage11'
    | 'contextImage12'
    | 'contextImage13'
    | 'contextImage14'
    | 'contextImage15'
    | 'contextImage16'
    | 'keyframeImage1'
    | 'keyframeImage2'
    | 'keyframeImage3'
    | 'keyframeImage4'
    | 'keyframeImage5'
    | 'keyframeImage6'
    | 'keyframeImage7'
    | 'keyframeImage8'
    | 'referenceImage'
    | 'referenceImageEnd'
    | 'referenceMask';
  startContentType?: string;
  contentType?: string;
  /** Optional storage override (`'s3'`) when retrying after a blocked R2 upload. */
  store?: 's3';
};

/**
 * Parameters for media asset URL requests (video/audio upload/download)
 */
export type MediaUrlParams = {
  id?: string;
  jobId: string;
  type: 'complete' | 'preview' | 'referenceAudio' | 'referenceVideo' | 'referenceSubtitle';
  /** Select a separately exported artifact belonging to this completed job. */
  artifact?: 'lastFrame' | 'seedAudio' | 'speechCaptionsJson' | 'speechCaptionsSrt';
  seedAudioArtifactId?: string;
  contentType?: string;
  /** Optional storage override (`'s3'`) when retrying after a blocked R2 upload. */
  store?: 's3';
};

export interface EstimateRequest {
  /** Request the optional monthly capacity share alongside the daily estimate. */
  includeMonthlyFairUse?: boolean;
  /** Include Priority mode's 1.5× usage in the daily-capacity estimate. */
  priorityMode?: boolean;
  /**
   * Network to use. Can be 'fast' or 'relaxed'
   * @default 'fast'
   */
  network?: SupernetType;
  /**
   * Token type
   * @default 'sogni'
   */
  tokenType?: TokenType;
  /**
   * Model ID
   */
  model: string;
  /**
   * Number of images to generate
   */
  imageCount: number;
  /**
   * Number of steps
   */
  stepCount: number;
  /**
   * Number of preview images to generate
   */
  previewCount: number;
  /**
   * Control network enabled
   */
  cnEnabled?: boolean;
  /**
   * How strong effect of starting image should be. From 0 to 1, default 0.5
   */
  startingImageStrength?: number;
  /**
   * Size preset ID
   */
  sizePreset?: string;
  /**
   * Size preset image width, if not using size preset
   * @internal
   */
  width?: number;
  /**
   * Size preset image height, if not using size preset
   * @internal
   */
  height?: number;
  /**
   * Guidance, note that this parameter is ignored if `scheduler` is not provided
   */
  guidance?: number;
  /**
   * Sampler
   */
  sampler?: string;
  /**
   * Number of context images to use. Affects GPT Image 2 input-image pricing
   * and context-aware worker timing estimates.
   */
  contextImages?: number;
  /**
   * GPT Image 2 quality preset, when estimating external OpenAI image jobs.
   */
  gptImageQuality?: GptImageQuality;
  /**
   * Output format, when estimating models with format-specific request metadata.
   */
  outputFormat?: ImageOutputFormat;
  /**
   * Template variant of the job being quoted. Kandinsky ImageSR 2.0
   * (`kandinsky_imagesr2_int8_convrot`) quotes the source width and height at a scale of
   * `x1`, `x2` (the default when omitted) or `x4` ({@link KandinskyImageSr2Variant}) and
   * refuses any other value. Other models ignore it when quoting. Typed as `string` so
   * option objects whose variant TypeScript infers as `string` keep compiling.
   */
  templateVariant?: string;
  /** Quote the same bucket and ordered part list or count used for creation. */
  mingLayers?: MingLayerOptions;
  /** GIF frame count used by the quote; default 9. */
  gptImageFrameCount?: number;
  gptImageFrameDurationMs?: number;
  gptImageComplexity?: 'low' | 'medium' | 'high';
  /**
   * Quote a Seedream layer decomposition. Its layer count is known only after
   * the render, so the quote is the most it can cost; the charge settles to
   * the layers actually returned.
   */
  seedreamLayerDecomposition?: boolean;
  /** Resolution of the base and extracted layers. Defaults to 1.5K. */
  seedreamLayerSize?: SeedreamLayerSize;
  /**
   * Seedream 5.5 layer decomposition: the most images the job may
   * return, base included (2-100, default 17). The quote reserves this many.
   */
  seedreamLayerMaxImages?: number;
  /**
   * Seedream 5.5 background mode. Accepted so a project's own
   * parameters can be quoted; it does not change the price and is not sent.
   */
  seedreamBackground?: SeedreamBackground;
  /**
   * Seedream 5.5 text recognition. Accepted so a project's own
   * parameters can be quoted; it does not change the price and is not sent.
   */
  seedreamLayerTextRecognition?: boolean;
  /**
   * Billing intent of the job being quoted. 'tokens' opts out of plan coverage,
   * so the estimate carries no `dailyFairUsePct`.
   * @default 'auto'
   */
  billingMode?: BillingMode;
  /**
   * Number of active (non-zero strength) LoRAs to factor into the image cost estimate.
   * Self-hosted image models apply +10% for the first active LoRA and +2% for each
   * additional active LoRA to offset extra GPU compute on community worker nodes.
   * When omitted, derived from `loras` / `loraStrengths` if supplied.
   */
  loraCount?: number;
  /** Optional LoRA IDs used to derive `loraCount` when `loraCount` is omitted. */
  loras?: readonly string[];
  /** Optional per-LoRA strengths paired with `loras`; entries with strength `0` are excluded. */
  loraStrengths?: readonly number[];
}

export interface VideoEstimateRequest {
  /** Request the optional monthly capacity share alongside the daily estimate. */
  includeMonthlyFairUse?: boolean;
  /** Include Priority mode's 1.5× usage in the daily-capacity estimate. */
  priorityMode?: boolean;
  /** Video upscale source geometry for an estimate. The server verifies the uploaded file at admission. */
  sourceWidth?: number;
  sourceHeight?: number;
  tokenType: TokenType;
  model: string;
  width: number;
  height: number;
  duration: number;
  /**
   * Number of frames to generate.
   * @deprecated Use duration instead
   */
  frames?: number;
  fps: number;
  steps?: number;
  numberOfMedia: number;
  /**
   * Price Seedance estimates using the video-input rate band.
   */
  hasVideoInput?: boolean;
  /**
   * Number of image references that the estimated job will submit.
   *
   * This is estimate-only metadata. Models whose pricing does not depend on
   * reference image count ignore it.
   */
  referenceImageCount?: number;
  /** Number of reference videos included in a MiniMax H3 r2v estimate. */
  referenceVideoCount?: number;
  /**
   * Number of intermediate keyframes a MiniMax H3 job will pin (0-8). The first two are
   * included; each extra keyframe adds output time at the job's per-second rate: 0.75 s on
   * FastH3, 0.3 s on every other tier, FastH3 Reference included. When omitted, `keyframes.length` is used if given.
   */
  keyframeCount?: number;
  /** The job's `keyframes`; only their count is used, to price them. */
  keyframes?: readonly unknown[];
  /**
   * SAM 3 video selection: the job's own `sam3VideoPrompt`. Only the options that
   * change its price are sent: the number of `objects` and the `memory` mode. A
   * prompt without them quotes exactly as before.
   */
  sam3VideoPrompt?: Sam3VideoPrompt;
  /**
   * Combined duration of MiniMax H3 r2v reference-video input, in seconds.
   * The estimate bills it at the selected output resolution/tier rate.
   */
  referenceVideoDurationSeconds?: number;
  /**
   * Optional estimate-only signal: presence implies Seedance video-input pricing
   * or MiniMax H3 video-extension pricing. On MiniMax H3 Prism and Singularity V3,
   * pair with `extendOutput` (or set `hasVideoInput: true`) to quote a video
   * extension rather than an R2V reference video.
   */
  referenceVideo?: unknown;
  /**
   * MiniMax H3 video extension delivery mode. On MiniMax H3 Prism and Singularity V3
   * estimates, setting `extendOutput` alongside `referenceVideo` marks the quote as a
   * video extension (`hasVideoInput=1`) instead of an R2V reference video.
   */
  extendOutput?: 'extended' | 'continuation';
  /**
   * Optional ForecastCache step-caching preset for MiniMax H3 Standard (20-step,
   * including `_2stage`) and MiniMax H3 Control (40-step) models.
   *
   * - Omitted or `'off'`: full denoising steps at 1.00x price (default for backward compatibility).
   * - `'conservative'`: modest Stage-1 speedup (`reuse_threshold=0.12`) with discounted Stage-1 price.
   * - `'standard'`: stronger Stage-1 speedup (`reuse_threshold=0.20`) with larger Stage-1 discount.
   *
   * Only `'off'` or omitted is valid on Balanced, Turbo, FastH3, Prism, Singularity V3, Omni, or non-H3 models.
   */
  forecastCache?: ForecastCacheMode;
  /**
   * Optional estimate-only signal: non-empty list implies Seedance video-input pricing.
   */
  referenceVideoUrls?: string[];
  /**
   * Optional HappyWan / HappyWan Prime loose-reference task type
   * (`'reference'`, `'edit'`, or `'extend'`). `'edit'` tells the pricing
   * service to quote the input-derived edit output duration.
   */
  referenceTaskType?: ReferenceTaskType;
  /** Seedance 2.5: quote a 480p draft. It is priced the same as the same 480p job. */
  seedanceDraft?: boolean;
  /**
   * Seedance 2.5: quote finalizing this draft (its Sogni job id) at 1080p by
   * default, or the explicit `seedanceDraftFinalResolution`. The
   * server prices the final from the draft itself (its duration, aspect ratio and
   * any input video) for the account that owns it, so `width`, `height`,
   * `duration` and `fps` do not change the quote; pass the draft's values.
   */
  seedanceDraftJobId?: string;
  /** Finalize quote resolution; requires `seedanceDraftJobId`. Omitted means 1080p. */
  seedanceDraftFinalResolution?: '1080p' | '4k';
  /**
   * Network the job will render on. A Relaxed render never draws on the plan's
   * daily fair-use capacity, so its estimate carries no `dailyFairUsePct`.
   * Defaults to the network the connection is on.
   */
  network?: SupernetType;
  /**
   * Billing intent of the job being quoted. 'tokens' opts out of plan coverage,
   * so the estimate carries no `dailyFairUsePct`.
   * @default 'auto'
   */
  billingMode?: BillingMode;
  /**
   * Number of active (non-zero strength) LoRAs to factor into the video cost estimate.
   * Self-hosted video models apply +20% for the first active LoRA and +4% for each
   * additional active LoRA to offset extra GPU compute on community worker nodes.
   * When omitted, derived from `loras` / `loraStrengths` if supplied.
   */
  loraCount?: number;
  /** Optional LoRA IDs used to derive `loraCount` when `loraCount` is omitted. */
  loras?: readonly string[];
  /** Optional per-LoRA strengths paired with `loras`; entries with strength `0` are excluded. */
  loraStrengths?: readonly number[];
}

export interface AudioEstimateRequest {
  /** Include the first-use private voice fee. Submit one take with the same option. */
  activateVoice?: boolean;
  /** Billable character count for one speech take. Use countSeedTtsCharacters for Seed TTS 3.0. */
  characters?: number;
  /** Request the optional monthly capacity share alongside the daily estimate. */
  includeMonthlyFairUse?: boolean;
  /** Include Priority mode's 1.5× usage in the daily-capacity estimate. */
  priorityMode?: boolean;
  tokenType: TokenType;
  model: string;
  duration: number;
  steps: number;
  numberOfMedia: number;
  /**
   * Network the job will render on. A Relaxed render never draws on the plan's
   * daily fair-use capacity, so its estimate carries no `dailyFairUsePct`.
   * Defaults to the network the connection is on.
   */
  network?: SupernetType;
  /**
   * Billing intent of the job being quoted. 'tokens' opts out of plan coverage,
   * so the estimate carries no `dailyFairUsePct`.
   * @default 'auto'
   */
  billingMode?: BillingMode;
}

/**
 * Represents estimation of project cost in different currency formats
 */
export interface CostEstimation {
  /** Cost in selected token type */
  token: string;
  /** Cost in USD */
  usd: string;
  /** Cost in Spark Points */
  spark: string;
  /** Cost in Sogni tokens */
  sogni: string;
  /**
   * Live-benchmarked render time in seconds for a single unit of work (one
   * image, one video, or one audio track), from the server's rolling sample
   * window for this exact model/settings combination. Undefined when the
   * server has no benchmark data yet — omit rather than guess.
   */
  estimatedRenderSeconds?: number;
  /**
   * `estimatedRenderSeconds` plus the current average queue wait for this
   * model/network, when a wait benchmark exists. The more complete "time
   * until this is ready" figure; falls back to render-only time when no
   * wait benchmark is available.
   */
  estimatedTotalSeconds?: number;
  /**
   * Share of the signed-in subscriber's daily fair-use capacity this project
   * would draw, as a percentage to one decimal (0 for a project under 0.05%).
   * Present only when the plan covers the project on the Fast network; absent
   * for guests, premium-vendor models, token billing, trials and Relaxed.
   */
  dailyFairUsePct?: number;
  /** Estimated share of monthly Fast capacity, when requested and supplied by the server. */
  monthlyFairUsePct?: number;
  /** Number of active LoRAs factored into this quote, when positive. */
  loraCount?: number;
  /** Decimal cost multiplier applied for active LoRAs (e.g. '1.1', '1.2'), when positive. */
  loraCostMultiplier?: string;
  /** Total LoRA surcharge percentage (e.g. 10, 20), when positive. */
  loraSurchargePct?: number;
}

export type EnhancementStrength = 'light' | 'medium' | 'heavy';

/**
 * Video workflow types for WAN, LTX 2.5/2.3, Seedance, HappyHorse, and MiniMax H3
 * models.
 * `r2v` (reference-to-video) is the multi-reference workflow shared by
 * HappyHorse (1-9 reference images fetched from `referenceImageUrls`) and
 * MiniMax H3 (`minimax-h3-ref2va-fp8_r2v`, uploaded images and/or videos, plus
 * optional audio). Because the two families do not take the same assets over
 * the same transport, resolve requirements with
 * `getVideoAssetRequirements(modelId)` instead of reading
 * `VIDEO_WORKFLOW_ASSETS.r2v` directly.
 * `flf2v` (first-and-last-frame-to-video) is the MiniMax H3 workflow that
 * interpolates between two required anchor images.
 * `flfa2v` (first-and-last-frame + audio to video) is the MiniMax H3 FastH3
 * audio-guide workflow that adds a required driving `referenceAudio` to them.
 */
export type VideoWorkflowType =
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
  | 'animate-replace'
  | null;

export type AssetRequirement = 'required' | 'optional' | 'forbidden';

export type VideoAssetKey =
  | 'referenceImage'
  | 'referenceImageEnd'
  | 'referenceAudio'
  | 'referenceAudioIdentity'
  | 'referenceVideo'
  | 'referenceMask';
