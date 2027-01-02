import ApiGroup, { ApiConfig } from '../ApiGroup.js';
import {
  admissionTransports,
  MessageDeliveryUncertainError,
  recoveryRequests,
  cancellableRequests,
  submissionSignals,
  submissionConnections
} from '../ApiClient/WebSocketClient/requestDelivery.js';
import ReusableUploads, { type SavedUploadBinding } from './ReusableUploads.js';
import { captureRequestSession, RequestSessionError } from '../lib/requestSession.js';
import { isNetworkUploadError, isR2UploadUrl } from './uploadFallback.js';
import type MediaEncryptionApi from '../MediaEncryption/index.js';
import type { ProjectMediaEncryption } from '../MediaEncryption/index.js';
import { MediaEncryptionError } from '../lib/mediaEncryption/index.js';
import { networkServesMediaEncryption } from '../lib/mediaEncryption/networks.js';
import {
  AvailableModel,
  EnhancementStrength,
  EstimateRequest,
  ImageUrlParams,
  MediaUrlParams,
  CostEstimation,
  ProjectParams,
  SizePreset,
  SupportedModel,
  ImageProjectParams,
  VideoProjectParams,
  AudioProjectParams,
  VideoEstimateRequest,
  AudioEstimateRequest,
  ImageLayer,
  SeedAudioArtifact,
  MingLayerPart,
  MingLayerPlanRequest,
  MingLayerSet
} from './types/index.js';
import {
  type ArtistCancelConfirmation,
  type AuthenticatedData,
  JobErrorData,
  JobETAData,
  JobProgressData,
  JobResultData,
  JobRetryData,
  JobStateData,
  type ProjectRecoverySnapshot,
  type RecoveredProject,
  type RecoveredWorkerJob,
  SocketEventMap
} from '../ApiClient/WebSocketClient/events.js';
import Project from './Project.js';
import {
  normalizePayAsYouGoSwitchResult,
  PAY_AS_YOU_GO_REFUSALS_CLEARING_OFFER,
  type PayAsYouGoSwitchResult
} from './types/PayAsYouGo.js';

const PAY_AS_YOU_GO_SWITCH_TIMEOUT_MS = 45000;

interface PendingPremiumSparkSwitch {
  projectId: string;
  promise: Promise<PayAsYouGoSwitchResult>;
  settle: (result: PayAsYouGoSwitchResult) => void;
}
import {
  PROJECT_LOST_ERROR,
  isLLMRecoveredProject,
  isRecoveredJobFinished,
  projectParamsFromRecoveredProject
} from './recovery.js';
import createJobRequestMessage, {
  type JobRequestRaw,
  rejectRetiredOutputScale,
  validateSeedanceFlashSize,
  validateSeedanceDraftFields
} from './createJobRequestMessage.js';
import { ApiError, ApiResponse } from '../ApiClient/index.js';
import { EstimationResponse } from './types/EstimationResponse.js';
import {
  AvailableLorasParams,
  LoraCatalog,
  LoraCatalogEntry,
  LoraConstraints
} from './types/LoraCatalog.js';
import SeedSpeech from './SeedSpeech.js';
import PersonalLoras from './PersonalLoras.js';
import {
  type CompletedRecoveredProject,
  JobEvent,
  ProjectApiEvents,
  ProjectEvent,
  type ProjectSyncReason,
  type ProjectSyncResult
} from './types/events.js';
import getUUID from '../lib/getUUID.js';
import { RawProject } from './types/RawProject.js';
import type { WaitingReason } from './types/WaitingReason.js';
import ErrorData, { MEDIA_ENCRYPTION_ERROR_CODES, MODEL_CONSENT_REQUIRED_ERROR_CODE } from '../types/ErrorData.js';
import { SupernetType } from '../ApiClient/WebSocketClient/types.js';
import Cache from '../lib/Cache.js';
import Job, { enhancementDefaults, seedanceDraftResultFields } from './Job.js';
import {
  calculateVideoFrames,
  getEnhacementStrength,
  getVideoAssetRequirements,
  getVideoContextImageSlots,
  getPixal3dOrbitViewSlots,
  getMinimaxH3KeyframeSlots,
  getMinimaxH3ReferenceAudioSlots,
  getMinimaxH3ReferenceVideoSlots,
  getVideoWorkflowType,
  asResultMediaKind,
  isAudioModel,
  isModelArtifactModel,
  isMinimaxH3PrismModel,
  isMinimaxH3SingularityV3Model,
  isMinimaxH3PrismExtendRequest,
  isMinimaxH3ReferenceModel,
  isSegmentationModel,
  isVideoModel,
  isVideoSegmentationModel,
  isVideoUpscaleModel,
  isWan3Model,
  isWanModel,
  resultMediaEvidence,
  type ResultMediaEvidence,
  type ResultMediaKind,
  usesReferenceMask
} from './utils/index.js';
import { getFileContentType } from './utils/fileContentType.js';
import { assertImageUploadBody } from './utils/imageUploadBody.js';
import {
  MING_LAYER_MODEL_ID,
  validateMingLayerOptions,
  validateMingLayerRecipe
} from './utils/mingLayers.js';
import { imageLayersFromResult, mingLayerSetFromResult } from './utils/imageLayers.js';
import { getMinimaxH3ControlUploads, isMinimaxH3ControlModel } from './minimaxH3Control.js';
import { TokenType } from '../types/token.js';
import type { JobProvenance } from './types/JobProvenance.js';
import {
  getMaxContextImages,
  validateSampler,
  isGptImageModel,
  resolveGptImageGifSize,
  MING_IMAGE_DESIGN_MODEL_ID,
  MING_IMAGE_DESIGN_RECIPE,
  validateMingImageSize,
  KANDINSKY_IMAGESR2_MODEL_ID,
  KANDINSKY_IMAGESR2_VARIANTS,
  KANDINSKY_IMAGESR2_DEFAULT_VARIANT,
  type KandinskyImageSr2Variant,
  validateKandinskyImageSr2Source,
  validateForecastCache
} from '../lib/validation.js';
import ModelTiersRaw, {
  isAudioTier,
  isComfyImageTier,
  isImageTier,
  isVideoTier
} from './types/ModelTiersRaw.js';
import {
  mapAudioTier,
  mapComfyImageTier,
  mapImageTier,
  mapVideoTier,
  ModelOptions
} from './types/ModelOptions.js';

/**
 * Zero-based position of a context image, one less than the `contextImage<n>`
 * upload slot it is written to. Sixteen slots exist; MiniMax H3 r2v uses the
 * first nine of them.
 */
type ContextImageIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15;

/**
 * 1-based MiniMax H3 `keyframeImage<n>` upload slot, one per intermediate
 * keyframe (`MINIMAX_H3_MAX_KEYFRAMES`).
 */
type KeyframeImageSlot = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

const sizePresetCache = new Cache<SizePreset[]>(10 * 60 * 1000);
// The LoRA catalog changes whenever a LoRA is published or a strength range is
// retuned, and the server serves it `no-cache` for exactly that reason. Five
// minutes keeps a picker from refetching on every keystroke without letting a
// retuned range go stale for long.
const loraCatalogCache = new Cache<LoraCatalog>(5 * 60 * 1000);
/**
 * Used only when talking to an API that predates the advertised constraints.
 * These are the loader's own hard bounds and the render pipeline's stacking
 * cap; a current server sends its own values and those win.
 */
const DEFAULT_LORA_CONSTRAINTS: LoraConstraints = {
  maxPerRequest: 8,
  minStrength: -100,
  maxStrength: 100
};
const GARBAGE_COLLECT_TIMEOUT = 30000;
const GPT_IMAGE_MASK_DATA_URI_PREFIX = 'data:image/png;base64,';
/**
 * How many results the image endpoint reported as media are remembered, so a
 * later URL request for one goes straight to the media endpoint. Bounded so a
 * long-lived client cannot grow it without limit.
 */
const MEDIA_RESULT_MEMORY = 1000;

/**
 * The image download endpoint's answer for a result that is provably video or
 * audio: 404 "This result is media, not an image; request it from
 * /v1/media/downloadUrl". Any other image failure is not this and must not be
 * retried on the media endpoint.
 */
function isMediaResultRefusal(error: unknown): boolean {
  const candidate = error as {
    status?: unknown;
    message?: unknown;
    payload?: { message?: unknown };
  };
  if (!candidate || candidate.status !== 404) return false;
  const message = candidate.payload?.message ?? candidate.message;
  return typeof message === 'string' && message.includes('/v1/media/downloadUrl');
}

const JOB_PROVENANCE_HASH_FIELDS = [
  'sha256',
  'sourceImageSha256',
  'sourceVideoSha256',
  'samPromptSha256',
  'maskRleSha256',
  'selectionHash',
  'firstFrameSha256',
  'lastFrameSha256'
] as const;

function isUnitInterval(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
}

/** Accept normalized [x0, y0, x1, y1] bounds, rejecting inverted or empty ones. */
function normalizedBounds(value: unknown): [number, number, number, number] | undefined {
  if (!Array.isArray(value) || value.length !== 4 || !value.every(isUnitInterval)) {
    return undefined;
  }
  const [x0, y0, x1, y1] = value as [number, number, number, number];
  return x0 < x1 && y0 < y1 ? [x0, y0, x1, y1] : undefined;
}

function jobProvenanceFromResult(data: Partial<JobResultData>): JobProvenance | undefined {
  const result: JobProvenance = {};
  for (const field of JOB_PROVENANCE_HASH_FIELDS) {
    const value = data[field];
    if (typeof value === 'string' && /^[a-f0-9]{64}$/i.test(value)) {
      result[field] = value.toLowerCase();
    }
  }
  if (Number.isSafeInteger(data.maskWidth) && Number(data.maskWidth) > 0) {
    result.maskWidth = Number(data.maskWidth);
  }
  if (Number.isSafeInteger(data.maskHeight) && Number(data.maskHeight) > 0) {
    result.maskHeight = Number(data.maskHeight);
  }
  if (Number.isSafeInteger(data.maskFrames) && Number(data.maskFrames) > 0)
    result.maskFrames = Number(data.maskFrames);
  if (typeof data.maskFps === 'number' && Number.isFinite(data.maskFps) && data.maskFps > 0)
    result.maskFps = data.maskFps;
  if (
    typeof data.samVersion === 'string' &&
    /^[A-Za-z0-9][A-Za-z0-9._:@+-]{0,79}$/.test(data.samVersion)
  ) {
    result.samVersion = data.samVersion;
  }
  const bounds = normalizedBounds(data.maskBox);
  if (bounds) result.maskBox = bounds;
  if (isUnitInterval(data.maskCoverage)) result.maskCoverage = data.maskCoverage;
  if (Number.isSafeInteger(data.maskDetectedCount) && Number(data.maskDetectedCount) >= 0) {
    result.maskDetectedCount = Number(data.maskDetectedCount);
  }
  if (Number.isSafeInteger(data.maskReturnedCount) && Number(data.maskReturnedCount) >= 0) {
    result.maskReturnedCount = Number(data.maskReturnedCount);
  }
  if (Array.isArray(data.maskSelections)) {
    // Drop anything malformed rather than surfacing a half-valid selection:
    // a caller reading `score` should never get undefined from a typed field.
    const selections = data.maskSelections
      .filter(
        (entry): entry is NonNullable<typeof entry> =>
          !!entry &&
          typeof entry === 'object' &&
          typeof entry.included === 'boolean' &&
          isUnitInterval(entry.coverage) &&
          (entry.score === null || isUnitInterval(entry.score))
      )
      .map((entry) => ({
        score: entry.score === null ? null : Number(entry.score),
        box: normalizedBounds(entry.box) ?? null,
        coverage: Number(entry.coverage),
        included: entry.included
      }));
    if (selections.length > 0) result.maskSelections = selections;
  }
  return Object.keys(result).length > 0 ? result : undefined;
}
// Socket owns a 105s provider-confirmation deadline. Keep transport/UI slack
// above it so the client cannot report failure while Socket is still able to
// confirm and refund the same cancellation.
const CANCELLATION_CONFIRMATION_TIMEOUT = 120000;
const MODELS_REFRESH_INTERVAL = 1000 * 60 * 60 * 24; // 24 hours

/** A project being encrypted, and whether its inputs are encrypted too. */
interface EncryptedProject {
  encryption: ProjectMediaEncryption;
  encryptInputs: boolean;
}

/** Every project param that can carry uploadable media. */
const ENCRYPTABLE_MEDIA_FIELDS = [
  'startingImage',
  'controlNet.image',
  'contextImages',
  'gptImageMask',
  'leftViewImage',
  'backViewImage',
  'rightViewImage',
  'referenceImage',
  'referenceImageEnd',
  'referenceMask',
  'referenceAudio',
  'referenceAudios',
  'referenceAudioIdentity',
  'referenceVideo',
  'referenceVideos'
] as const;

/**
 * The first media field set to `true` ("uploaded outside the SDK"), which the
 * SDK cannot encrypt, or `undefined` when every input is media it holds.
 */
function mediaUploadedElsewhere(data: ProjectParams): string | undefined {
  const mediaFields = data as unknown as Record<string, unknown>;
  const field = ENCRYPTABLE_MEDIA_FIELDS.find((name) => {
    const value =
      name === 'controlNet.image'
        ? data.type === 'image' && data.controlNet?.image
        : mediaFields[name];
    return value === true || (Array.isArray(value) && value.includes(true));
  });
  if (field) return field;
  if (data.type === 'video' && getMinimaxH3KeyframeSlots(data).some(({ media }) => media === true))
    return 'keyframes';
  return undefined;
}

/** Fallback for an API that does not advertise its LoRA-capable model set. */
function deriveLoraCapableModelIds(loras: LoraCatalogEntry[]): string[] {
  const modelIds = new Set<string>();
  for (const lora of loras) {
    for (const modelId of lora.modelIds ?? []) modelIds.add(modelId);
  }
  return Array.from(modelIds).sort();
}

/**
 * Convert file to a format compatible with fetch body.
 * Converts Node.js Buffer to Blob for cross-platform compatibility.
 */
function toFetchBody(file: File | Buffer | Blob): BodyInit {
  // Node.js Buffer is not supported in browsers, so we can skip this conversion
  if (typeof Buffer === 'undefined') {
    return file as BodyInit;
  }
  if (Buffer.isBuffer(file)) {
    // Copy Buffer data to a new ArrayBuffer to ensure type compatibility
    const arrayBuffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
    return new Blob([arrayBuffer as ArrayBuffer]);
  }
  return file as BodyInit;
}

function mapErrorCodes(code: string): number {
  switch (code) {
    case 'serverRestarting':
      return 5001;
    case 'workerDisconnected':
      return 5002;
    case 'jobTimedOut':
      return 5003;
    case 'artistCanceled':
      return 5004;
    case 'workerCancelled':
      return 5005;
    default:
      return 5000;
  }
}

/**
 * Get the MIME content type for image downloads based on the project's output format.
 */
function getImageContentType(project: Project): string | undefined {
  const format = (project.params as any).outputFormat;
  switch (format) {
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'webp':
      return 'image/webp';
    case 'png':
      return 'image/png';
    default:
      return undefined; // Let the API default to PNG
  }
}

/**
 * Get the MIME content type for audio downloads based on the project's output format.
 */
function getAudioContentType(project: Project): string {
  const format = (project.params as any).outputFormat;
  switch (format) {
    case 'flac':
      return 'audio/flac';
    case 'wav':
      return 'audio/wav';
    default:
      return 'audio/mpeg';
  }
}

/**
 * How long after `connected` to wait for the server's `authenticated` frame
 * before pulling the recovery snapshot over HTTP instead. The primary socket
 * gets the frame within milliseconds; a tab sharing that socket only ever sees
 * a replayed `connected`.
 */
const AUTHENTICATED_GRACE_MS = 1500;
/**
 * A project this client created moments before a sync cannot be expected in
 * the snapshot yet (the request may still be in flight), so it is not treated
 * as missing.
 */
const RECENTLY_CREATED_GRACE_MS = 5000;
// A request may still be in admission while every project lookup is empty.
const ADMISSION_CONFIRMATION_MS = 180_000;
// The server stops a request whose connection closed. Nearly every request
// leaves its checks within 3 s; this leaves room for a slow one.
const DROPPED_CONFIRMATION_MS = 10_000;
// A request sent again may run and be charged while every lookup is empty. This
// covers the slowest ordinary checks measured, 31 s, with the lookups after it.
const RESENT_CONFIRMATION_MS = 30_000;
/** The project id is already in use, now (4012) or before (4037). After a resend, the original got there. */
const PROJECT_ID_USED_ERROR_CODES = [4012, 4037];
/**
 * Close code the socket also sends as a project `jobError` when a request
 * reaches it while it is shutting down: the project was never admitted
 * (nothing queued, nothing charged) and can be sent again after reconnect.
 */
const SERVER_RESTARTING_ERROR_CODE = 1001;
/** How long a rejected-while-restarting project waits for a connection to resubmit on. */
const RESUBMIT_RECONNECT_TIMEOUT_MS = 60000;
/** Retries for the REST lookup of a project the socket no longer lists. */
const MISSING_PROJECT_ATTEMPTS = 4;
const MISSING_PROJECT_RETRY_MS = 2500;

/**
 * Outcome of looking up a project the last snapshot did not list.
 *
 * - `finished`: the REST API has the completed record.
 * - `terminal`: the owner's status lookup confirms failure or cancellation;
 *   the full result record can be absent. Only snapshot fields are available.
 * - `active`: the socket lists it after all (it was registered after the
 *   snapshot was taken), or the owner's live lookup reports it pending, queued
 *   or processing; wait for live events.
 * - `lost`: neither the socket, the REST API nor the live lookup know it.
 * - `unknown`: a transport error prevented a verdict, or a successful completion
 *   is waiting for its full result record; nothing was changed.
 */
export type ProjectResolution =
  | { state: 'finished'; project: RawProject }
  | {
      state: 'terminal';
      project: ProjectStatusSnapshot & { status: 'failed' | 'canceled'; finished: true };
    }
  | { state: 'active' }
  | { state: 'lost' }
  | { state: 'unknown'; error: unknown };

/**
 * Lifecycle state reported by {@link ProjectsApi.getStatus}. These are the
 * server's normalized names, not the raw `RawProject.status` values: `pending`
 * (awaiting authorization), `queued`, `processing`, and the finished states
 * `completed`, `failed` and `canceled`.
 */
export type ProjectLookupStatus =
  | 'pending'
  | 'queued'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'canceled';

/**
 * One of the caller's own projects as the live lookup reports it. Only `id`,
 * `status`, `finished` and the two job arrays are guaranteed; the remaining
 * {@link RawProject} fields can be absent for a project whose full record the
 * server has not stored yet.
 */
export type ProjectStatusSnapshot = Partial<
  Omit<RawProject, 'status' | 'workerJobs' | 'completedWorkerJobs'>
> & {
  id: string;
  status: ProjectLookupStatus;
  /** `true` for `completed`, `failed` and `canceled`. */
  finished: boolean;
  workerJobs: RawProject['workerJobs'];
  completedWorkerJobs: RawProject['completedWorkerJobs'];
  /** For a failed project: why, as its owner was told (status-only records keep it for a day). */
  failure?: ProjectFailure;
};

const IN_FLIGHT_LOOKUP_STATUSES: ReadonlySet<string> = new Set(['pending', 'queued', 'processing']);

/** The server's failure explanation, its string fields only; null when it has none. */
function projectFailure(value: unknown): ProjectFailure | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const failure: ProjectFailure = {};
  for (const key of ['code', 'category', 'message'] as const) {
    if (typeof record[key] === 'string' && record[key]) failure[key] = record[key] as string;
  }
  return Object.keys(failure).length ? failure : null;
}

/**
 * Why a failed project failed, as its owner was told when it did: the provider's
 * code, Sogni's category and the public message (the `jobError` event's
 * `vendorErrorCode`, `vendorFailureCategory` and `error_message`). Kept with the
 * project's status for a day, so a client that reconnects, or follows the
 * project from another app, can say why it failed.
 */
export interface ProjectFailure {
  /** The provider's error code, e.g. `OutputAudioSensitiveContentDetected.PolicyViolation`. */
  code?: string;
  /** Sogni's category for it, e.g. `content_policy`, `vendor_transient`, `timeout`. */
  category?: string;
  /** The message shown to the account when it failed. */
  message?: string;
}

/**
 * One render of a project returned by {@link ProjectsApi.getResult}.
 */
export interface ProjectResultJob {
  /** Editable PNGs from a completed Ming Design-Layer project. */
  layerSet?: MingLayerSet;
  /** The render's result id (the `imgID` of its events). */
  id: string;
  /**
   * `completed`, `failed` or `canceled` once it has finished; otherwise the
   * worker job's in-flight status (`queued`, `assigned`, `jobStarted`, ...).
   */
  status: string;
  /** Why a failed or cancelled render ended, e.g. `genfailure` or `artistCanceled`. */
  reason?: string;
  /** What the result is, when it is known. */
  kind?: ResultMediaKind;
  /** Signed download URL for a completed render's media. It expires; fetch a new one when it does. */
  url?: string;
  /**
   * Why a completed render has no `url`: `sensitiveContent` when the Sensitive
   * Content Filter withheld it, `unknownMediaKind` when neither the model nor
   * the result says what media it is, `downloadUrlFailed` when the API refused
   * or failed to sign one (retry later).
   */
  urlUnavailable?: 'sensitiveContent' | 'unknownMediaKind' | 'downloadUrlFailed';
  /** Seed the render used, when recorded. */
  seed?: number;
}

/**
 * One of this account's projects as {@link ProjectsApi.getResult} sees it:
 * its current state, why it is still waiting if it is, and every render with
 * a download URL for the ones that completed.
 */
export interface ProjectResult {
  id: string;
  status: ProjectLookupStatus;
  /** `true` for `completed`, `failed` and `canceled`. */
  finished: boolean;
  modelId?: string;
  /**
   * While it is still queued: the server's explanation, e.g. the account's own
   * plan concurrency limit (`concurrency_limit`, `model_concurrency_limit`)
   * rather than a shortage of workers (`no_workers`). Absent when the server
   * did not report one.
   */
  waitingReason?: WaitingReason | null;
  /** For a failed project: why, as its owner was told. Absent when the server recorded no explanation. */
  failure?: ProjectFailure;
  jobs: ProjectResultJob[];
}

/** A render of a project returned by {@link ProjectsApi.listRecent}. */
export interface RecentProjectJob {
  /** The render's result id; pass the project id to {@link ProjectsApi.getResult} for its URL. */
  id: string;
  status: string;
  /** The Sensitive Content Filter withheld this render's media. */
  sensitiveContentWithheld: boolean;
  /** Milliseconds since the epoch. */
  finishedAt?: number;
}

/** A project returned by {@link ProjectsApi.listRecent}. */
export interface RecentProject {
  id: string;
  modelId?: string;
  modelName?: string;
  /** The app that submitted it, when recorded (e.g. `sogni-creative-agent-skill`). */
  appSource?: string;
  /** When its latest render finished, in milliseconds since the epoch. */
  finishedAt?: number;
  jobs: RecentProjectJob[];
}

export interface ListRecentProjectsOptions {
  /**
   * Oldest finish time to include, as a `Date` or milliseconds since the epoch.
   * Defaults to 24 hours ago. The history keeps 7 days, so anything older is
   * read as 7 days ago.
   */
  since?: Date | number;
  /** Renders to read, 1-100 (default 50). Projects are grouped from these. */
  limit?: number;
  /** Only projects submitted by this app source. */
  appSource?: string;
}

const RECENT_PROJECTS_DEFAULT_WINDOW_MS = 24 * 60 * 60 * 1000;
// The history API refuses a media-only lookup reaching back more than 7 days;
// stay a minute inside it so a slow clock cannot turn a 7-day request into a 400.
const RECENT_PROJECTS_MAX_WINDOW_MS = 7 * 24 * 60 * 60 * 1000 - 60 * 1000;

interface RecentJobRecord {
  id: string;
  imgID?: string | null;
  status?: string;
  reason?: string;
  endTime?: number;
  triggeredNSFWFilter?: boolean;
  nsfwDetected?: boolean;
  parentRequest?: {
    id?: string;
    appSource?: string;
    model?: { id?: string; name?: string };
  };
}

/** A worker job's status in the names {@link ProjectResultJob} uses. */
function resultJobStatus(job: { status?: string; reason?: string }): string {
  if (job.status === 'jobCompleted') return 'completed';
  if (job.status === 'jobError') return job.reason === 'artistCanceled' ? 'canceled' : 'failed';
  return job.status || 'unknown';
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function resolveEstimateLoraCount(params: {
  loraCount?: number;
  loras?: readonly string[];
  loraStrengths?: readonly number[];
}): number {
  if (params.loraCount !== undefined) {
    if (Number.isFinite(params.loraCount)) {
      const normalized = Math.floor(params.loraCount);
      return normalized > 0 ? normalized : 0;
    }
    return 0;
  }
  if (!Array.isArray(params.loras) || params.loras.length === 0) {
    return 0;
  }
  let count = 0;
  for (let i = 0; i < params.loras.length; i++) {
    const id = params.loras[i];
    if (typeof id !== 'string' || id.trim().length === 0) continue;
    if (params.loraStrengths?.[i] === 0) continue;
    count += 1;
  }
  return count;
}

function extractLoraPricing(r: EstimationResponse): Pick<
  CostEstimation,
  'loraCount' | 'loraCostMultiplier' | 'loraSurchargePct'
> {
  const modelQuote = r.quote?.model;
  if (!modelQuote?.loraCount || modelQuote.loraCount <= 0) {
    return {};
  }
  return {
    loraCount: modelQuote.loraCount,
    ...(modelQuote.loraCostMultiplier !== undefined
      ? { loraCostMultiplier: modelQuote.loraCostMultiplier }
      : {}),
    ...(modelQuote.loraSurchargePct !== undefined
      ? { loraSurchargePct: modelQuote.loraSurchargePct }
      : {})
  };
}

/**
 * `frames` is what gets quoted, as before. But `projects.create()` lets `duration` win when a caller
 * sends both, so when the two differ by more than a second the longer one is quoted. A render can
 * then never cost more than its quote. Upscales and video selection keep their source frame count.
 */
function estimateFrames({ model, duration, frames, fps }: VideoEstimateRequest): number {
  if (!frames) return calculateVideoFrames(model, duration, fps);
  if (isVideoUpscaleModel(model) || isVideoSegmentationModel(model)) return frames;
  const oneSecond = isWan3Model(model) ? 30 : isWanModel(model) ? 16 : Number(fps ?? 24);
  if (!(Number(duration) > 0) || !(oneSecond > 0)) return frames;
  // A duration rounded up from exact frames is less than a second longer, so it changes nothing.
  if (!(Number(duration) - Number(frames) / oneSecond > 1)) return frames;
  return Math.max(frames, calculateVideoFrames(model, Number(duration), Number(fps ?? oneSecond)));
}

class ProjectsApi extends ApiGroup<ProjectApiEvents> {
  private _personalLoras?: PersonalLoras;
  /** Import, inspect, discover, and remove the signed-in account's personal LoRAs. */
  get personalLoras(): PersonalLoras {
    return (this._personalLoras ??= new PersonalLoras(this.client.rest));
  }
  private _seedSpeech?: SeedSpeech;
  get seedSpeech(): SeedSpeech {
    return (this._seedSpeech ??= new SeedSpeech(this.client.rest));
  }
  private _assets?: ReusableUploads;
  /** Manage subscriber uploads once and reuse them across projects. */
  get assets(): ReusableUploads {
    return (this._assets ??= new ReusableUploads(this.client.rest));
  }
  private _availableModels: AvailableModel[] = [];
  private _currentNetworkType: SupernetType | null = null;
  private projects: Project[] = [];
  private _preparingSessions = new Map<string, () => void>();
  private cancellationRequests = new Map<string, Promise<void>>();
  private payAsYouGoSwitchRequests = new Map<string, PendingPremiumSparkSwitch>();
  private transportDisconnected = false;
  private _connectedAt = 0;
  private _authenticatedTimer: ReturnType<typeof setTimeout> | null = null;
  private _syncChain: Promise<unknown> = Promise.resolve();
  private _recoveredCompletedIds = new Set<string>();
  private _recheckTimer: ReturnType<typeof setTimeout> | null = null;
  private _recheckAt = 0;
  /**
   * Requests sent but not yet acknowledged by any server frame. Kept so a
   * request the socket refused while restarting can be sent again unchanged.
   */
  private _unadmittedRequests = new Map<string, JobRequestRaw>();
  private _admissionChecks = new WeakMap<
    JobRequestRaw,
    { confirmAt: number; renewal?: { connection: string; until: number } }
  >();
  // Opted-in creates can receive a refusal before their transport acknowledges the send.
  private _submittingRefusals = new Map<string, ErrorData | null>();
  private _requestSessions = new WeakMap<JobRequestRaw, () => void>();
  /** Projects waiting for a reconnect to be resubmitted on. */
  private _awaitingResubmit = new Set<string>();
  private _resubmitWaiters = new Set<() => void>();
  /** Initial sends finish after model lookups and uploads, independently of creation time. */
  private _submittedAt = new Map<string, number>();
  /** When each resubmitted project was last sent, for the recently-created grace. */
  private _resubmittedAt = new Map<string, number>();
  /** Bumped on every transport loss; tells a frame sent before a drop from one sent after. */
  private _transportGeneration = 0;
  /**
   * The transport generation each request was written on, for requests whose
   * send completed. A request written on a connection that has since dropped
   * and that the server never saw died with that connection.
   */
  private _sentOnGeneration = new Map<string, number>();
  /**
   * Renders the server announced it moved to another worker (`jobRetry`), still
   * waiting for that worker's first frame. Only consulted when a frame arrives
   * with no `jobIndex` to match on; see {@link ProjectsApi.findReassignedJob}.
   */
  private _awaitingReassignment = new WeakSet<Job>();
  /**
   * Results (`<projectId>/<jobId>`) the image endpoint reported as media. Their
   * URLs come from the media endpoint only; the image endpoint is not asked
   * for them again.
   */
  private _mediaResultIds = new Set<string>();
  /**
   * Recovery timings. Overridable so regression scripts can run the flow in
   * milliseconds instead of seconds.
   * @internal
   */
  _recoveryTuning = {
    authenticatedGraceMs: AUTHENTICATED_GRACE_MS,
    recentlyCreatedGraceMs: RECENTLY_CREATED_GRACE_MS,
    admissionConfirmationMs: ADMISSION_CONFIRMATION_MS,
    droppedConfirmationMs: DROPPED_CONFIRMATION_MS,
    resentConfirmationMs: RESENT_CONFIRMATION_MS,
    missingProjectAttempts: MISSING_PROJECT_ATTEMPTS,
    missingProjectRetryMs: MISSING_PROJECT_RETRY_MS
  };
  private _supportedModels: { data: SupportedModel[] | null; updatedAt: Date } = {
    data: null,
    updatedAt: new Date(0)
  };
  private _modelTiers: {
    data: ModelTiersRaw;
    updatedAt: Date;
  } = {
    data: {},
    updatedAt: new Date(0)
  };

  get availableModels() {
    return this._availableModels;
  }

  /**
   * Check if a model produces video output using the cached models list.
   * Uses the `media` property from the models API when available,
   * falls back to model ID prefix check if models aren't loaded yet.
   */
  isVideoModelId(modelId: string): boolean {
    const media = this._catalogMediaKind(modelId);
    if (media) return media === 'video';
    // The catalog is not loaded, does not list the model, or gives it no kind.
    return isVideoModel(modelId);
  }

  /**
   * Check if a model produces audio output using the cached models list.
   * Uses the `media` property from the models API when available,
   * falls back to model ID prefix check if models aren't loaded yet.
   */
  isAudioModelId(modelId: string): boolean {
    const media = this._catalogMediaKind(modelId);
    if (media) return media === 'audio';
    return isAudioModel(modelId);
  }

  /**
   * Check whether a model returns a 3D artifact through the media endpoint.
   *
   * The `pixal3d_` prefix is a positive override here, not merely a fallback
   * for an unloaded catalog. That prefix is structural rather than curated:
   * every Pixal3D workflow reconstructs a binary glTF, and the image download
   * endpoint cannot serve one. A catalog that mislabels such a model as
   * `image` therefore breaks every artifact download with no client-side
   * recovery, so the SDK's own knowledge wins wherever it has any.
   *
   * The catalog stays authoritative for every model the SDK has no prefix
   * knowledge of, so a future `media: 'model'` family needs no SDK release.
   */
  isModelArtifactModelId(modelId: string): boolean {
    if (isModelArtifactModel(modelId)) return true;
    return this._catalogMediaKind(modelId) === 'model';
  }

  /**
   * The media kind the loaded catalog declares for a model, or `undefined`
   * when the catalog is not loaded, does not list the model, or lists it with
   * no kind this SDK knows. A missing kind is no evidence; it never reads as
   * `image`.
   */
  private _catalogMediaKind(modelId: string): ResultMediaKind | undefined {
    const model = this._supportedModels.data?.find((m) => m.id === modelId);
    return asResultMediaKind(model?.media);
  }

  /**
   * What a finished job's result is, from the evidence this client holds,
   * strongest first: the Pixal3D artifact rule, the catalog's media kind, the
   * SDK's own model-id knowledge, what the result frame says it uploaded, and
   * finally the type the project was created with. Returns `undefined` when
   * none of these says anything, which is the case for a result that arrives
   * for a project this client does not track and whose frame names no kind.
   *
   * @internal
   */
  _resultMediaKind(evidence: {
    modelId?: string;
    projectType?: string;
    result?: ResultMediaEvidence;
  }): ResultMediaKind | undefined {
    const { modelId } = evidence;
    if (modelId) {
      if (isModelArtifactModel(modelId)) return 'model';
      if (modelId === MING_LAYER_MODEL_ID) return 'image';
      const catalog = this._catalogMediaKind(modelId);
      if (catalog) return catalog;
      if (isVideoModel(modelId)) return 'video';
      if (isAudioModel(modelId)) return 'audio';
    }
    if (evidence.result) return evidence.result.kind;
    return asResultMediaKind(evidence.projectType);
  }

  /**
   * Mint a signed download URL for a finished job's result from the endpoint
   * its kind needs: images from `/v1/image/downloadUrl`, video, audio and 3D
   * artifacts from `/v1/media/downloadUrl`.
   *
   * When the image endpoint answers that the result is media, this asks the
   * media endpoint once and remembers the result, so the image endpoint is
   * never asked for it again. Any other failure is thrown unchanged.
   *
   * @internal
   */
  async _mintResultUrl(target: {
    projectId: string;
    jobId: string;
    kind: ResultMediaKind;
    audioContentType?: string;
    imageContentType?: string;
  }): Promise<string> {
    const { projectId, jobId, kind } = target;
    const key = `${projectId}/${jobId}`;
    if (kind === 'image' && !this._mediaResultIds.has(key)) {
      try {
        return await this.downloadUrl({
          jobId: projectId,
          imageId: jobId,
          type: 'complete',
          ...(target.imageContentType ? { contentType: target.imageContentType } : {})
        });
      } catch (error) {
        if (!isMediaResultRefusal(error)) throw error;
        this._rememberMediaResult(key);
        this.client.logger.debug(
          `Image endpoint reported result ${key} as media; requesting it from the media endpoint`
        );
      }
    }
    return this.mediaDownloadUrl({
      jobId: projectId,
      id: jobId,
      type: 'complete',
      ...(kind === 'audio' && target.audioContentType
        ? { contentType: target.audioContentType }
        : {}),
      ...(kind === 'model' ? { contentType: 'model/gltf-binary' } : {})
    });
  }

  private _rememberMediaResult(key: string) {
    this._mediaResultIds.delete(key);
    this._mediaResultIds.add(key);
    if (this._mediaResultIds.size > MEDIA_RESULT_MEMORY) {
      const oldest = this._mediaResultIds.values().next().value;
      if (oldest !== undefined) this._mediaResultIds.delete(oldest);
    }
  }

  /** Encryption of projects still being prepared, by project id. */
  private _projectEncryption = new Map<string, ProjectMediaEncryption>();
  /** Whether `projects.create()` automatically uses the saved-uploads library by default. */
  private readonly _savedUploads: boolean;
  /** Per-project `savedUploads` overrides while inputs are being uploaded. */
  private _projectSavedUploads = new Map<string, boolean>();

  constructor(
    config: ApiConfig,
    /** @internal */
    readonly _mediaEncryption?: MediaEncryptionApi
  ) {
    super(config);
    this._savedUploads = config.savedUploads !== false;
    // Listen to server events and emit them as project and job events
    this.client.socket.on('changeNetwork', this.handleChangeNetwork.bind(this));
    this.client.socket.on('swarmModels', this.handleSwarmModels.bind(this));
    this.client.socket.on('jobState', this.handleJobState.bind(this));
    this.client.socket.on('projectQueue', this.handleProjectQueue.bind(this));
    this.client.socket.on('jobProgress', this.handleJobProgress.bind(this));
    this.client.socket.on('speechAudio', data => this.emit('speechAudio', data));
    this.client.socket.on('jobETA', this.handleJobETA.bind(this));
    this.client.socket.on('jobError', this.handleJobError.bind(this));
    this.client.socket.on('jobRetry', this.handleJobRetry.bind(this));
    this.client.socket.on('jobResult', (data: any) => {
      this.handleJobResult(data).catch((err) => {
        this.client.logger.error('Error in handleJobResult:', err);
      });
    });
    // Listen to the server disconnect event. `connecting` is a recoverable
    // drop (the client is reconnecting); `disconnected` is terminal.
    this.client.on('connecting', this.handleTransportLost.bind(this));
    this.client.on('disconnected', this.handleServerDisconnected.bind(this));
    this.client.on('connected', this.handleServerConnected.bind(this));
    this.client.socket.on('authenticated', (data: AuthenticatedData) => {
      this.handleSocketAuthenticated(data);
    });
    // Listen to project and job events and update project and job instances
    this.on('project', this.handleProjectEvent.bind(this));
    this.on('job', this.handleJobEvent.bind(this));
    let sessionVersion = this.client.auth?.sessionVersion;
    const clearPreviousSession = () => {
      if (sessionVersion === this.client.auth?.sessionVersion) return;
      sessionVersion = this.client.auth?.sessionVersion;
      this.projects.forEach((project) =>
        project._dispose({
          code: 0,
          message:
            'This client stopped tracking the project because its account session ended. ' +
            'The project may still be running. Check its original account before submitting again.'
        })
      );
      this.projects = [];
      this._unadmittedRequests.clear();
      for (const stopWaiting of this._resubmitWaiters) stopWaiting();
      this._awaitingResubmit.clear();
      this._submittedAt.clear();
      this._resubmittedAt.clear();
      this._sentOnGeneration.clear();
      this._recoveredCompletedIds.clear();
      this._syncChain = Promise.resolve();
      this.cancellationRequests.clear();
      // A pending switch may already have been charged: its state is unknown, never refused.
      for (const pending of this.payAsYouGoSwitchRequests.values())
        pending.settle({
          projectId: pending.projectId,
          status: 'unknown',
          reason: 'session_changed'
        });
      this.payAsYouGoSwitchRequests.clear();
      this._clearAuthenticatedTimer();
      if (this._recheckTimer) clearTimeout(this._recheckTimer);
      this._recheckTimer = null;
    };
    this.client.auth?.on('updated', clearPreviousSession);
    this.client.auth?.on('sessionChanged', clearPreviousSession);
  }

  /**
   * Internal timeout guard for `Project` instances. A transport gap is not a
   * generation failure: the server keeps rendering while the socket is down.
   * @internal
   */
  _shouldDeferProjectTimeouts(projectId?: string) {
    const request = projectId ? this._unadmittedRequests.get(projectId) : undefined;
    const confirmAt = request && this._admissionChecks.get(request)?.confirmAt;
    return this.transportDisconnected || (confirmAt !== undefined && performance.now() < confirmAt);
  }

  /**
   * Retrieves a list of projects created and tracked by this SogniClient instance.
   *
   * Note: When a project is finished, it will be removed from this list after 30 seconds
   *
   * @return {Array} A copy of the array containing the tracked projects.
   */
  get trackedProjects() {
    return this.projects.slice(0);
  }

  private handleChangeNetwork(data: SocketEventMap['changeNetwork']) {
    if (data?.network === 'fast' || data?.network === 'relaxed') {
      this._currentNetworkType = data.network;
    }
    this._availableModels = [];
    this.emit('availableModels', this._availableModels);
  }

  /**
   * Network the server last announced for this connection, or null before any
   * announcement.
   *
   * @internal Used to size a job's hard runtime budget when the project did not
   * pin a network explicitly. Relaxed workers run undistilled graphs on older
   * cards and legitimately take hours per video job, so the budget must know
   * which network it is waiting on.
   */
  _currentNetwork(): SupernetType | null {
    return this._currentNetworkType;
  }

  private async handleSwarmModels(data: SocketEventMap['swarmModels']) {
    let models: SupportedModel[] = [];
    try {
      models = await this.getSupportedModels();
    } catch (e) {
      this.client.logger.error(e);
    }
    const modelIndex = models.reduce((acc: Record<string, SupportedModel>, model) => {
      acc[model.id] = model;
      return acc;
    }, {});
    this._availableModels = Object.entries(data).map(([id, workerCount]) => ({
      id,
      name: modelIndex[id]?.name || id.replace(/-/g, ' '),
      workerCount,
      media: modelIndex[id]?.media || 'image'
    }));
    this.emit('availableModels', this._availableModels);
  }

  private handleJobState(data: JobStateData) {
    this._unadmittedRequests.delete(data.jobID);
    switch (data.type) {
      case 'queued': {
        const estimatedStartSeconds =
          data.estimatedStartSeconds === null
            ? null
            : typeof data.estimatedStartSeconds === 'number' &&
                Number.isFinite(data.estimatedStartSeconds) &&
                data.estimatedStartSeconds >= 0
              ? data.estimatedStartSeconds
              : undefined;
        const queueStatus =
          data.queueStatus === 'waiting' || data.queueStatus === 'no-workers'
            ? data.queueStatus
            : undefined;
        this.emit('project', {
          type: 'queued',
          projectId: data.jobID,
          queuePosition: data.queuePosition,
          ...(estimatedStartSeconds !== undefined ? { estimatedStartSeconds } : {}),
          ...(queueStatus !== undefined ? { queueStatus } : {})
        });
        return;
      }
      case 'jobCompleted':
        this.emit('project', { type: 'completed', projectId: data.jobID });
        return;
      case 'initiatingModel':
        // LLM startup notifications share this channel but have no render id.
        // ChatApi handles those; only media frames can produce a JobEvent.
        if (typeof data.imgID !== 'string') return;
        this.emit('job', {
          type: 'initiating',
          projectId: data.jobID,
          jobId: data.imgID,
          workerName: data.workerName,
          positivePrompt: data.positivePrompt,
          negativePrompt: data.negativePrompt,
          jobIndex: data.jobIndex,
          preparation: data.preparation
        });
        return;
      case 'jobStarted': {
        if (typeof data.imgID !== 'string') return;
        this.emit('job', {
          type: 'started',
          projectId: data.jobID,
          jobId: data.imgID,
          workerName: data.workerName,
          positivePrompt: data.positivePrompt,
          negativePrompt: data.negativePrompt,
          jobIndex: data.jobIndex
        });
        return;
      }
    }
  }

  private async handleJobProgress(data: JobProgressData) {
    const assertSession = captureRequestSession(this.client.auth);
    const event: JobEvent = {
      type: 'progress',
      projectId: data.jobID,
      jobId: data.imgID,
      ...(typeof data.step === 'number' ? { step: data.step } : {}),
      ...(typeof data.stepCount === 'number' ? { stepCount: data.stepCount } : {}),
      ...(typeof data.progress === 'number' ? { progress: data.progress } : {}),
      ...(typeof data.etaSeconds === 'number' ? { etaSeconds: data.etaSeconds } : {}),
      ...(typeof data.etaMin === 'number' ? { etaMin: data.etaMin } : {}),
      ...(typeof data.etaMax === 'number' ? { etaMax: data.etaMax } : {})
    };
    this.emit('job', event);

    if (data.hasImage === true) {
      this.downloadUrl({
        jobId: data.jobID,
        imageId: data.imgID,
        type: 'preview'
      })
        .then((url) => {
          assertSession();
          this.emit('job', {
            type: 'preview',
            projectId: data.jobID,
            jobId: data.imgID,
            url
          });
        })
        .catch((error) => {
          this.client.logger.debug('Project preview did not complete', error);
        });
    }
  }

  private async handleJobETA(data: JobETAData) {
    this.emit('job', {
      type: 'jobETA',
      projectId: data.jobID,
      jobId: data.imgID || '',
      etaSeconds: data.etaSeconds
    });
  }

  private async handleJobResult(data: JobResultData) {
    this._unadmittedRequests.delete(data.jobID);
    const assertSession = captureRequestSession(this.client.auth);
    const project = this.projects.find((p) => p.id === data.jobID);
    if (project) this.clearJobQueueState(project, data.imgID);
    // `triggeredNSFWFilter` means the server withheld the media, so there is
    // nothing to mint a URL for. `nsfwDetected` is the opposite case: a signal
    // fired on a render the artist asked for with the filter off, the media
    // exists, and the app blurs or shows it from the viewer's own setting.
    // Trusting the server's own reading also covers a recovered project whose
    // params could not be rebuilt, where `disableNSFWFilter` is unknown here.
    // A frame claiming both is contradictory; resolve it to withheld so a
    // client never chases media that may not exist.
    const withheld = data.triggeredNSFWFilter === true && data.nsfwDetected !== true;
    const isMingLayer = project?.params.modelId === MING_LAYER_MODEL_ID;
    const layerSet =
      (!project || isMingLayer) && !withheld && !data.userCanceled
        ? mingLayerSetFromResult(data.layerSet ?? data.result?.layerSet)
        : undefined;
    const passNSFWCheck = !withheld || !project || project.params.disableNSFWFilter;
    let downloadUrl = data.resultUrl || data.videoUrl || data.videoFile || null; // Use result URL from event if provided

    // If no resultUrl provided and NSFW check passes, generate download URL
    if (!downloadUrl && passNSFWCheck && !data.userCanceled) {
      const result = resultMediaEvidence(data);
      const kind = layerSet
        ? 'image'
        : this._resultMediaKind({
            modelId: project?.params.modelId,
            projectType: project?.params.type,
            result
          });
      if (!kind) {
        // A result for a project this client does not track (another tab's, or
        // one recovery has not rebuilt yet) whose frame names no kind. Reading
        // it as an image sent every such video and audio result to the image
        // endpoint; the client that tracks the project mints its own URL.
        this.client.logger.debug(
          `No media kind for result ${data.jobID}/${data.imgID}; not requesting a download URL`
        );
      } else {
        try {
          downloadUrl = await this._mintResultUrl({
            projectId: data.jobID,
            jobId: data.imgID,
            kind,
            audioContentType: project ? getAudioContentType(project) : result?.contentType,
            imageContentType: project ? getImageContentType(project) : undefined
          });
        } catch (error: any) {
          this.client.logger.error('Failed to generate download URL for job result');
          this.client.logger.error(error);
        }
      }
    }

    assertSession();
    // Update the job directly with the result URL to prevent duplicate API calls
    let performedStepCount = data.performedStepCount;
    let seed = data.lastSeed !== undefined ? Number(data.lastSeed) : undefined;
    const provenance = jobProvenanceFromResult(data);
    const seedanceDraftFields = seedanceDraftResultFields(data);
    const layers = isMingLayer || layerSet ? undefined : imageLayersFromResult(data.layers);
    if (project) {
      const job = project.job(data.imgID);
      if (job) {
        performedStepCount =
          typeof performedStepCount === 'number'
            ? performedStepCount
            : job.stepCount > 0
              ? job.stepCount
              : job.step;
        seed = typeof seed === 'number' && Number.isFinite(seed) ? seed : job.seed;
        job._update({
          status: data.userCanceled ? 'canceled' : 'completed',
          step: performedStepCount,
          seed,
          resultUrl: downloadUrl,
          lastFrameUrl: data.lastFrameUrl,
          hasSpeechCaptions: data.hasSpeechCaptions,
          lastFrameKey: data.lastFrameKey,
          outputFormat: data.outputFormat,
          // Set with the status, so a `completed` listener can already read them.
          ...seedanceDraftFields,
          // Unchanged meaning: the server withheld the media. The label for
          // media that WAS delivered is `nsfwDetected`, deliberately kept out of
          // this flag so upgrading the SDK changes no existing app's behaviour.
          // Several apps disable the filter for their own utility renders
          // (transitions, thumbnails, restorations) and drop anything flagged;
          // folding the label in here would silently delete that output.
          isNSFW: Boolean(data.triggeredNSFWFilter),
          nsfwDetected: data.nsfwDetected === true,
          nsfwSources: Array.isArray(data.nsfwSources) ? [...data.nsfwSources] : [],
          userCanceled: Boolean(data.userCanceled),
          ...(provenance ? { provenance } : {}),
          ...(data.seedAudioArtifacts ? { seedAudioArtifacts: data.seedAudioArtifacts } : {}),
          ...(layers ? { layers } : {}),
          ...(layerSet ? { layerSet } : {})
        });
      }
    }

    // Emit job completion event with the generated download URL
    this.emit('job', {
      type: 'completed',
      projectId: data.jobID,
      jobId: data.imgID,
      ...(typeof performedStepCount === 'number' ? { steps: performedStepCount } : {}),
      ...(typeof seed === 'number' && Number.isFinite(seed) ? { seed } : {}),
      resultUrl: downloadUrl,
      lastFrameUrl: data.lastFrameUrl,
      ...(typeof data.hasSpeechCaptions === 'boolean' ? { hasSpeechCaptions: data.hasSpeechCaptions } : {}),
      outputFormat: data.outputFormat,
      ...seedanceDraftFields,
      ...(data.lastFrameKey ? { lastFrameKey: data.lastFrameKey } : {}),
      isNSFW: Boolean(data.triggeredNSFWFilter),
      nsfwDetected: data.nsfwDetected === true,
      nsfwSources: Array.isArray(data.nsfwSources) ? [...data.nsfwSources] : [],
      userCanceled: Boolean(data.userCanceled),
      ...(provenance ? { provenance } : {}),
      ...(data.seedAudioArtifacts ? { seedAudioArtifacts: data.seedAudioArtifacts } : {}),
      ...(layers ? { layers } : {}),
      ...(layerSet ? { layerSet } : {})
    });
  }

  private handleJobError(data: JobErrorData) {
    if (data.error === 'render_session_reset' && this._unadmittedRequests.has(data.jobID)) {
      this.client.auth.handleRenderReset?.(232);
    }
    const errorCode = Number(data.error);
    if (!data.imgID && errorCode === MEDIA_ENCRYPTION_ERROR_CODES.UNSUPPORTED) {
      // The cached model list said this model could encrypt. Read it again on
      // the next check rather than wait out the cache.
      this._supportedModels = { ...this._supportedModels, updatedAt: new Date(0) };
    }
    if (
      !data.imgID &&
      errorCode === SERVER_RESTARTING_ERROR_CODE &&
      this._resubmitAfterReconnect(data.jobID, data.error_message)
    ) {
      return;
    }
    if (
      !data.imgID &&
      PROJECT_ID_USED_ERROR_CODES.includes(errorCode) &&
      this._resubmittedAt.has(data.jobID) &&
      this.projects.find((p) => p.id === data.jobID)?.params.retainFailureMessage === true
    ) {
      // Not a failure: the original took the id. Look up what became of it.
      this._scheduleRecheck(this._recoveryTuning.recentlyCreatedGraceMs);
      return;
    }
    // A restart refusal that beats create()'s tracking still means "never
    // admitted": keep the request so _trackSubmitted can hand it to recovery.
    const restartWhileSubmitting =
      !data.imgID &&
      errorCode === SERVER_RESTARTING_ERROR_CODE &&
      this._submittingRefusals.has(data.jobID);
    const earlyConsentError = errorCode === MODEL_CONSENT_REQUIRED_ERROR_CODE ||
      (errorCode === 4007 && data.consentVerificationUnavailable === true);
    if (!data.imgID && earlyConsentError && this._unadmittedRequests.has(data.jobID)
      && !this.projects.some((project) => project.id === data.jobID)) {
      // create() registers the project after the transport resolves its write.
      this._submittingRefusals.set(data.jobID, null);
    }
    if (!restartWhileSubmitting) this._unadmittedRequests.delete(data.jobID);
    let error: ErrorData;
    if (!isNaN(errorCode)) {
      error = {
        code: errorCode,
        message: data.error_message
      };
    } else {
      error = {
        code: mapErrorCodes(data.error as string),
        originalCode: data.error?.toString(),
        message: data.error_message
      };
    }
    if (data.vendorFailureCategory) {
      error.vendorFailureCategory = data.vendorFailureCategory;
    }
    if (typeof data.vendorErrorCode === 'string' && data.vendorErrorCode) {
      error.vendorErrorCode = data.vendorErrorCode;
    }
    if (data.subscriptionLimit) {
      error.subscriptionLimit = true;
      if (data.requiredPlans) error.requiredPlans = data.requiredPlans;
      if (data.feature) error.feature = data.feature;
      if (data.limitation) error.limitation = data.limitation;
    }
    // A model consent refusal (4103) names the agreement so apps can open it.
    if (data.consentRequired && typeof data.consentRequired.key === 'string') {
      error.consentRequired = { ...data.consentRequired };
    }
    if (!data.imgID) {
      this.emit('project', {
        type: 'error',
        projectId: data.jobID,
        error
      });
      return;
    }
    this.emit('job', {
      type: 'error',
      projectId: data.jobID,
      jobId: data.imgID,
      error: error
    });
  }

  /**
   * The server gave up on this render's worker and put the SAME render back in
   * the queue for another one, inside the same project.
   *
   * Handled entirely inside the SDK's own state and never emitted as a job
   * event: surfaced as a job error it would fail a single-media project outright,
   * which is exactly the render the server-side retry exists to save. The job
   * goes back to waiting, and the next worker's first frame reclaims it by
   * `jobIndex` (see {@link ProjectsApi.findReassignedJob}).
   */
  private handleJobRetry(data: JobRetryData) {
    this._unadmittedRequests.delete(data?.jobID);
    const project = data?.jobID && this.projects.find((p) => p.id === data.jobID);
    if (!project || project.finished) return;
    const jobIndex = typeof data.jobIndex === 'number' ? data.jobIndex : undefined;
    const job =
      (data.imgID ? project.job(data.imgID) : undefined) ??
      (jobIndex !== undefined ? project.jobs.find((j) => j.jobIndex === jobIndex) : undefined);
    if (!job || job.finished) return;
    this.clearJobQueueState(project, job.id, jobIndex ?? job.jobIndex);
    this._awaitingReassignment.add(job);
    ProjectsApi.resetJobForNewAttempt(job, { status: 'pending', jobIndex });
  }

  /**
   * The existing job a render that moved to another worker should come back to.
   *
   * A reassigned render keeps its place in the project but not its identity: the
   * new worker mints a fresh `imgID`, which is what the SDK reports as `jobId`.
   * The server moves renders on several paths -- a worker that failed, one that
   * disconnected and never reclaimed its render, a personal LoRA that went away
   * -- and only the failure path announces itself with `jobRetry`, so the match
   * cannot rely on that frame alone.
   *
   * `jobIndex` is the render's stable position in the project and rides every
   * `initiating` / `started` frame: an unfinished job already holding that index
   * IS this render under the id its previous worker gave it. With no index on
   * either side, the match falls back to a render explicitly announced as
   * waiting, and only when it is the only one, so a frame can never take a
   * sibling's job.
   */
  private findReassignedJob(project: Project, event: JobEvent): Job | undefined {
    const unfinished = project.jobs.filter((job) => !job.finished);
    if (!unfinished.length) return undefined;
    const jobIndex = 'jobIndex' in event ? event.jobIndex : undefined;
    if (typeof jobIndex === 'number') {
      const byIndex = unfinished.find((job) => job.jobIndex === jobIndex);
      if (byIndex) return byIndex;
    }
    const waiting = unfinished.filter(
      (job) => this._awaitingReassignment.has(job) && job.jobIndex === undefined
    );
    return waiting.length === 1 ? waiting[0] : undefined;
  }

  /**
   * Put a job back to the start of a render.
   *
   * Every number the abandoned worker reported described work that no longer
   * exists. `step` in particular only ever moves forward (progress frames take a
   * running maximum), so leaving it would pin the new attempt to the old one's
   * high-water mark.
   *
   * The runtime budget is stopped as well. It is deliberately never reset by
   * progress -- the first processing transition is the hard start of ONE worker
   * job -- but a reassigned render is a different worker job. Left running, the
   * departed worker's deadline expires during the queue wait and
   * `_handleJobRuntimeTimeout` cancels the whole project on the server, retry
   * included. The next processing transition arms a fresh deadline.
   */
  private static resetJobForNewAttempt(
    job: Job,
    { status, jobIndex }: { status?: 'pending'; jobIndex?: number } = {}
  ) {
    job._stopRuntimeTimeout();
    job._update({
      ...(status ? { status } : {}),
      ...(jobIndex !== undefined ? { jobIndex } : {}),
      step: 0,
      workerName: undefined,
      previewUrl: undefined,
      externalProgress: undefined,
      eta: undefined,
      etaStartedAt: undefined,
      etaSeconds: undefined,
      etaRange: undefined
    });
  }

  private handleProjectQueue(data: SocketEventMap['projectQueue']) {
    this._unadmittedRequests.delete(data?.jobID);
    const project = this.projects.find((item) => item.id === data?.jobID);
    if (!project || project.finished) return;
    project._queueRevision += 1;
    // The offer first, so a queueChanged emitted by the queue state carries it.
    const offerChanged = project._setPayAsYouGo(data.payAsYouGo);
    const queueChanged = project._setQueueState(data.waitingReason, data.jobWaitingReasons);
    if (offerChanged && !queueChanged) this._emitQueueChanged(project);
  }

  /** @internal */
  _emitQueueChanged(project: Project) {
    this.emit('queueChanged', {
      projectId: project.id,
      waitingReason: project.waitingReason ?? null,
      jobWaitingReasons: project.jobWaitingReasons,
      payAsYouGo: project.payAsYouGo
    });
  }

  private clearJobQueueState(
    project: Project,
    jobId: string,
    jobIndex = project.job(jobId)?.jobIndex
  ) {
    project._queueRevision += 1;
    const remaining = project.jobWaitingReasons.filter(
      (row) =>
        row.imgID?.toUpperCase() !== jobId.toUpperCase() &&
        (jobIndex === undefined || row.jobIndex !== jobIndex)
    );
    // A started result ends any Premium Spark offer: the switch needs every result waiting.
    const offerChanged = project._setPayAsYouGo(null);
    const queueChanged =
      remaining.length !== project.jobWaitingReasons.length ||
      project.waitingReason?.reason === 'payment_pending'
        ? project._setQueueState(remaining[0]?.waitingReason ?? null, remaining)
        : false;
    if (offerChanged && !queueChanged) this._emitQueueChanged(project);
  }

  private handleProjectEvent(event: ProjectEvent) {
    let project = this.projects.find((p) => p.id === event.projectId);
    if (!project) {
      if (event.type === 'error' && this._submittingRefusals.has(event.projectId)) {
        this._submittingRefusals.set(event.projectId, event.error);
      }
      return;
    }
    switch (event.type) {
      case 'queued':
        // The server only reports a project as queued while none of its renders
        // is on a worker, so any runtime budget still running belongs to a
        // render that was taken off its worker -- a disconnect reclaim or a
        // personal-LoRA requeue, neither of which announces itself. Left
        // running, that deadline would expire during the queue wait and cancel
        // the project on the server before the render is ever picked back up.
        project.jobs.forEach((job) => {
          if (!job.finished) job._stopRuntimeTimeout();
        });
        project._update({
          status: 'queued',
          queuePosition: event.queuePosition,
          queueStatus: event.queueStatus,
          estimatedStartAt:
            typeof event.estimatedStartSeconds === 'number'
              ? new Date(Date.now() + event.estimatedStartSeconds * 1000)
              : undefined
        });
        break;
      case 'completed':
        project._update({
          status: 'completed'
        });
        break;
      case 'error':
        project._update({
          status: 'failed',
          error: event.error
        });
    }
    if (project.finished) {
      this._unadmittedRequests.delete(project.id);
      this._submittedAt.delete(project.id);
      this._resubmittedAt.delete(project.id);
      this._sentOnGeneration.delete(project.id);
      // Sync project data with the server and remove it from the list after some time
      project._syncToServer().catch((e) => {
        // 404 errors are expected when project is still initializing
        // Only log non-404 errors to avoid confusing users.
        // A session that ended mid-sync (sign-out, or dispose() right after a
        // refusal such as a fair-use limit) leaves the snapshot without an
        // owner; the project already carries its real error.
        if (e instanceof RequestSessionError) {
          this.client.logger.debug(`Project ${project.id} sync ended with its session`);
        } else if (e.status !== 404) {
          this.client.logger.error(e);
        }
      });
      setTimeout(() => {
        this.projects = this.projects.filter((p) => !p.finished);
      }, GARBAGE_COLLECT_TIMEOUT);
    }
  }

  private handleJobEvent(event: JobEvent) {
    this._unadmittedRequests.delete(event.projectId);
    let project = this.projects.find((p) => p.id === event.projectId);
    if (!project) {
      return;
    }
    let job = project.job(event.jobId);
    if (!job) {
      // A render the server moved to another worker comes back under that
      // worker's new id. It already has a job -- the one its abandoned attempt
      // was tracked in -- so it reclaims that one instead of adding a second,
      // which would leave the project with more jobs than it requested and an
      // orphan whose runtime budget later cancels the project.
      const reassigned = this.findReassignedJob(project, event);
      if (reassigned) {
        this._awaitingReassignment.delete(reassigned);
        ProjectsApi.resetJobForNewAttempt(reassigned);
        reassigned._update({ id: event.jobId });
        job = reassigned;
      }
    }
    if (!job) {
      job = project._addJob({
        id: event.jobId,
        projectId: event.projectId,
        status: 'pending',
        step: 0,
        stepCount: project.params.steps ?? 0
      });
    }
    // Any job-level event means a worker has taken this project, so the queue wait is over.
    const jobIndex = 'jobIndex' in event ? event.jobIndex : job.jobIndex;
    this.clearJobQueueState(project, event.jobId, jobIndex);
    // Leaving a stale estimate on the project would keep a "starts in ~2 min" label on
    // screen next to a job that is already rendering.
    if (project.estimatedStartAt !== undefined || project.queueStatus !== undefined) {
      project._update({ estimatedStartAt: undefined, queueStatus: undefined });
    }
    switch (event.type) {
      case 'initiating':
        // positivePrompt and negativePrompt are only received if a Dynamic Prompt was used for the project creating a different prompt for each job
        job._update({
          status: 'initiating',
          workerName: event.workerName,
          positivePrompt: event.positivePrompt,
          negativePrompt: event.negativePrompt,
          jobIndex: event.jobIndex
        });
        break;
      case 'started':
        // positivePrompt and negativePrompt are only received if a Dynamic Prompt was used for the project creating a different prompt for each job
        job._update({
          status: 'processing',
          workerName: event.workerName,
          positivePrompt: event.positivePrompt,
          negativePrompt: event.negativePrompt,
          jobIndex: event.jobIndex
        });
        break;
      case 'progress':
        {
          const delta: {
            status: 'processing';
            step?: number;
            stepCount?: number;
            externalProgress?: number;
            etaRange?: { min: number; max: number };
          } = {
            status: 'processing'
          };
          if (typeof event.step === 'number') {
            // Just in case event comes out of order
            delta.step = Math.max(event.step, job.step);
          }
          if (typeof event.stepCount === 'number') {
            delta.stepCount = event.stepCount;
          }
          if (typeof event.progress === 'number') {
            delta.externalProgress = event.progress;
          }
          if (
            typeof event.etaMin === 'number' &&
            typeof event.etaMax === 'number' &&
            event.etaMax > 0
          ) {
            // Workers send {etaMin: 0, etaMax: 0} when they have no interval yet
            delta.etaRange = { min: event.etaMin, max: event.etaMax };
          }
          job._update(delta);
        }
        if (project.status !== 'processing') {
          project._update({ status: 'processing' });
        }
        break;
      case 'jobETA': {
        // ETA updates keep the project alive (refreshes lastUpdated) and store the ETA value.
        // This is critical for long-running jobs like video generation that can take several
        // minutes and may not send frequent progress updates.
        // We always call _keepAlive() to ensure lastUpdated is refreshed, preventing premature timeouts.
        project._keepAlive();

        const newEta = new Date(Date.now() + event.etaSeconds * 1000);
        if (job.eta?.getTime() !== newEta?.getTime()) {
          job._update({ eta: newEta });
          const maxEta = project.jobs.reduce((max, j) => Math.max(max, j.eta?.getTime() || 0), 0);
          const projectETA = maxEta ? new Date(maxEta) : undefined;
          if (project.eta?.getTime() !== projectETA?.getTime()) {
            project._update({ eta: projectETA });
          }
        }
        break;
      }
      case 'preview':
        job._update({ previewUrl: event.url });
        break;
      case 'completed': {
        const delta: {
          status: 'completed' | 'canceled';
          resultUrl: string | null;
          isNSFW: boolean;
          nsfwDetected: boolean;
          nsfwSources: string[];
          userCanceled: boolean;
          provenance?: JobProvenance;
          layers?: ImageLayer[];
          seedAudioArtifacts?: SeedAudioArtifact[];
          layerSet?: MingLayerSet;
          step?: number;
          seed?: number;
        } = {
          status: event.userCanceled ? 'canceled' : 'completed',
          resultUrl: event.resultUrl,
          isNSFW: event.isNSFW,
          nsfwDetected: Boolean(event.nsfwDetected),
          nsfwSources: Array.isArray(event.nsfwSources) ? [...event.nsfwSources] : [],
          userCanceled: event.userCanceled,
          ...(event.provenance ? { provenance: event.provenance } : {}),
          ...(event.layers ? { layers: event.layers } : {}),
          ...(event.seedAudioArtifacts ? { seedAudioArtifacts: event.seedAudioArtifacts } : {}),
          ...(event.layerSet ? { layerSet: event.layerSet } : {})
        };
        if (typeof event.steps === 'number') {
          delta.step = event.steps;
        } else if (job.stepCount > 0) {
          delta.step = job.stepCount;
        }
        if (typeof event.seed === 'number' && Number.isFinite(event.seed)) {
          delta.seed = event.seed;
        }
        job._update({
          ...delta,
          // A job first seen in its own completion still learns it is a draft.
          ...seedanceDraftResultFields(event)
        });
        break;
      }
      case 'error':
        // Terminal jobs cannot be failed again by a delayed worker frame or
        // by the API notification of a cancellation already applied locally.
        if (job.finished) break;
        job._update({ status: 'failed', error: event.error });
        // Check if project should also fail when a job fails
        // For video jobs (single image) or when all jobs have failed, propagate to project
        const allJobsStarted = project.jobs.length >= project.params.numberOfMedia;
        const allJobsFailed = allJobsStarted && project.jobs.every((j) => j.status === 'failed');
        const isSingleJobProject = project.params.numberOfMedia === 1;
        if (isSingleJobProject || allJobsFailed) {
          project._update({
            status: 'failed',
            error: event.error
          });
        }
        break;
    }
  }

  private handleTransportLost() {
    this.transportDisconnected = true;
    this._transportGeneration++;
    this._clearAuthenticatedTimer();
    // A transport gap is not a project failure. The server keeps rendering and
    // hands the project back on reconnect (same app-id), so keep the tracked
    // projects alive and quiet until then.
    this.projects.forEach((p) => {
      if (!p.finished) {
        p._queueRevision += 1;
        // The offer first, so a queueChanged emitted by the queue state carries it.
        const offerChanged = p._setPayAsYouGo(null);
        const queueChanged = p._setQueueState(null, []);
        if (offerChanged && !queueChanged) this._emitQueueChanged(p);
        p._keepAlive();
      }
    });
  }

  private handleServerDisconnected() {
    this.handleTransportLost();
    this._availableModels = [];
    this.emit('availableModels', this._availableModels);
  }

  /**
   * The socket refused this project because it was shutting down, so it never
   * ran and nothing was charged. Send the same request again once the client
   * has reconnected, once per project. Returns `false` when the project cannot
   * be resubmitted and the error should surface as usual.
   */
  private _resubmitAfterReconnect(projectId: string, message: string): boolean {
    const request = this._unadmittedRequests.get(projectId);
    const project = this.projects.find((p) => p.id === projectId);
    if (!request || !project || project.finished || this._resubmittedAt.has(projectId))
      return false;
    const assertSession =
      this._requestSessions.get(request) ?? captureRequestSession(this.client.auth);
    try {
      assertSession();
    } catch {
      return false;
    }
    // One resubmit per project: a second refusal surfaces as an error.
    this._unadmittedRequests.delete(projectId);
    this._awaitingResubmit.add(projectId);
    project._keepAlive();
    this.client.logger.info(
      `Project ${projectId} reached the server while it was restarting; resubmitting after reconnect`
    );
    const fail = (error: unknown) => {
      this._awaitingResubmit.delete(projectId);
      this.client.logger.warn(`Resubmitting project ${projectId} failed`, error);
      try {
        assertSession();
      } catch {
        return;
      }
      this.emit('project', {
        type: 'error',
        projectId,
        error: { code: SERVER_RESTARTING_ERROR_CODE, message }
      });
    };
    // The refusal arrives just before the server closes this socket, so wait
    // for the next connection instead of writing into the closing one.
    let timer: ReturnType<typeof setTimeout> | null = null;
    const stopWaiting = () => {
      offConnected();
      if (timer) clearTimeout(timer);
      timer = null;
      this._resubmitWaiters.delete(stopWaiting);
    };
    const offConnected = this.client.on('connected', () => {
      stopWaiting();
      if (project.finished) {
        this._awaitingResubmit.delete(projectId);
        return;
      }
      const sent = () => {
        this._awaitingResubmit.delete(projectId);
        if (project.finished) return;
        this._unadmittedRequests.set(projectId, request);
        this._trackResent(projectId, request);
        project._keepAlive();
      };
      const resubmit = async () => {
        try {
          assertSession();
          try {
            recoveryRequests.add(request);
            await this.client.socket.send('jobRequest', request);
          } catch (error) {
            // A missing browser ACK may still have been sent: let the recheck decide.
            if (!(error instanceof MessageDeliveryUncertainError)) throw error;
          }
          assertSession();
          sent();
        } catch (error) {
          fail(error);
        }
      };
      void resubmit();
    });
    this._resubmitWaiters.add(stopWaiting);
    timer = setTimeout(() => {
      stopWaiting();
      fail(new Error('No connection to resubmit on'));
    }, RESUBMIT_RECONNECT_TIMEOUT_MS);
    return true;
  }

  /**
   * Reconcile again once projects that were too new (or still being
   * resubmitted) at the last sync can be judged. Without this a project whose
   * request died with the old socket is only caught by the slow staleness
   * watchdog, minutes later.
   */
  private _scheduleRecheck(delayMs: number) {
    const due = performance.now() + Math.max(0, delayMs) + 250;
    if (this._recheckTimer && this._recheckAt <= due) return;
    if (this._recheckTimer) clearTimeout(this._recheckTimer);
    this._recheckAt = due;
    this._recheckTimer = setTimeout(
      () => {
        this._recheckTimer = null;
        this.sync('recheck').catch((error) => {
          this.client.logger.warn('Project recheck sync failed', error);
        });
      },
      Math.max(0, delayMs) + 250
    );
  }

  /**
   * How long the server may still be checking this request unseen. Short once
   * the connection that wrote it was replaced. Checks of a reference video or
   * audio and expanding the prompt can take minutes, and encrypted requests
   * were never measured.
   */
  private _admissionWindowMs(request: JobRequestRaw): number {
    const tuning = this._recoveryTuning;
    const writtenOn = submissionConnections.get(request);
    const current = admissionTransports.get(this.client.socket)?._admissionConnection;
    const replaced = typeof writtenOn === 'string' && !!current && writtenOn !== current;
    return replaced && !this._isSlowToCheck(request)
      ? (tuning.droppedConfirmationMs ?? DROPPED_CONFIRMATION_MS)
      : (tuning.admissionConfirmationMs ?? ADMISSION_CONFIRMATION_MS);
  }

  private _isSlowToCheck(request: JobRequestRaw): boolean {
    return (
      !!request.mediaEncryption ||
      request.keyFrames?.[0]?.promptExtend === true ||
      Object.entries(request.keyFrames?.[0] ?? {}).some(
        ([key, value]) => value && /^(has)?reference(Video|Audio)/i.test(key)
      )
    );
  }

  /** A request was sent again: give the server time to check it before it can count as lost. */
  private _trackResent(projectId: string, request: JobRequestRaw) {
    const tuning = this._recoveryTuning;
    const windowMs = this._isSlowToCheck(request)
      ? (tuning.admissionConfirmationMs ?? ADMISSION_CONFIRMATION_MS)
      : (tuning.resentConfirmationMs ?? RESENT_CONFIRMATION_MS);
    this._resubmittedAt.set(projectId, Date.now());
    this._admissionChecks.set(request, { confirmAt: performance.now() + windowMs });
    this._scheduleRecheck(tuning.recentlyCreatedGraceMs);
  }

  /** When a check that is waiting may confirm absence; sooner once its connection is replaced. */
  private _admissionConfirmAt(request?: JobRequestRaw): number | undefined {
    const check = request && this._admissionChecks.get(request);
    if (!check) return undefined;
    check.confirmAt = Math.min(
      check.confirmAt,
      performance.now() + this._admissionWindowMs(request)
    );
    return check.confirmAt;
  }

  private _lastSubmittedAt(project: Project): number {
    return Math.max(
      this._submittedAt.get(project.id) ?? project.startedAt.getTime(),
      this._resubmittedAt.get(project.id) ?? 0
    );
  }

  private handleServerConnected() {
    this.transportDisconnected = false;
    this._connectedAt = Date.now();
    this.projects.forEach((p) => {
      if (!p.finished) p._keepAlive();
    });
    // The socket that authenticated receives `authenticated` right away; a tab
    // sharing that socket only sees the replayed `connected`. If no frame
    // arrives shortly, pull the snapshot instead.
    this._clearAuthenticatedTimer();
    this._authenticatedTimer = setTimeout(() => {
      this._authenticatedTimer = null;
      this.sync('connected').catch((error) => {
        this.client.logger.warn('Project sync after connect failed', error);
      });
    }, this._recoveryTuning.authenticatedGraceMs);
  }

  private _clearAuthenticatedTimer() {
    if (this._authenticatedTimer) {
      clearTimeout(this._authenticatedTimer);
      this._authenticatedTimer = null;
    }
  }

  private handleSocketAuthenticated(data: AuthenticatedData) {
    this._clearAuthenticatedTimer();
    if (data?.clientType && data.clientType !== 'artist') return;
    const snapshot: ProjectRecoverySnapshot = {
      activeProjects: Array.isArray(data?.activeProjects) ? data.activeProjects : [],
      unclaimedCompletedProjects: Array.isArray(data?.unclaimedCompletedProjects)
        ? data.unclaimedCompletedProjects
        : []
    };
    this._queueSync(snapshot, 'authenticated', this._connectedAt || Date.now()).catch((error) => {
      this.client.logger.error('Project recovery after authentication failed', error);
    });
  }

  /**
   * Reconcile this client's projects with the server.
   *
   * Pulls the recovery snapshot (`GET /api/v1/artist/projects/sync` on the
   * socket host, scoped to this app-id) and replays whatever this client
   * missed: in-flight projects get their current job states, projects that
   * finished while away get their results, projects the server no longer knows
   * are looked up on the REST API and failed if nothing was recorded.
   * Projects the server knows but this client does not are rebuilt and
   * tracked (see {@link Project.recovered}).
   *
   * The SDK calls this on its own after every reconnect (using the
   * `authenticated` frame when it has one). Call it manually after a
   * foreground/online transition or when a consumer restores its own state.
   * Results are also broadcast as the `projectsSynced` event.
   */
  async sync(reason: ProjectSyncReason = 'manual'): Promise<ProjectSyncResult> {
    const assertSession = captureRequestSession(this.client.auth);
    const requestedAt = Date.now();
    const queueRevisions = this.captureQueueRevisions();
    const body = await this.client.socket.get<ProjectRecoverySnapshot>(
      '/api/v1/artist/projects/sync',
      { appId: this.client.appId }
    );
    assertSession();
    const snapshot: ProjectRecoverySnapshot = {
      activeProjects: Array.isArray(body?.activeProjects) ? body.activeProjects : [],
      unclaimedCompletedProjects: Array.isArray(body?.unclaimedCompletedProjects)
        ? body.unclaimedCompletedProjects
        : [],
      ...(typeof body?.serverTime === 'number' ? { serverTime: body.serverTime } : {})
    };
    return this._queueSync(snapshot, reason, requestedAt, queueRevisions);
  }

  /**
   * In-flight projects this account owns on OTHER app instances: another tab
   * running a different Sogni app, another device, a headless client.
   *
   * Read-only. They are not tracked, receive no events here and are never
   * reconciled; results land in the account's project history when they
   * finish. Each entry carries `appSource`, `appId`, `status`, `createTime`,
   * `model` and per-job `performedSteps` / `stepCount` (in `workerJobs`), which
   * is enough for an "in progress elsewhere" affordance. The socket rate-limits
   * this to 20 calls per 10 s per account, so poll on the order of tens of
   * seconds. Requires a socket build that tags recovered projects with
   * `appId`; older builds yield an empty list.
   */
  async listProjectsElsewhere(): Promise<RecoveredProject[]> {
    const body = await this.client.socket.get<ProjectRecoverySnapshot>(
      '/api/v1/artist/projects/sync'
    );
    const own = this.client.appId;
    return (Array.isArray(body?.activeProjects) ? body.activeProjects : []).filter(
      (project) =>
        !!project?.id &&
        typeof project.appId === 'string' &&
        project.appId !== own &&
        !isLLMRecoveredProject(project)
    );
  }

  /**
   * Look up projects the last snapshot did not list. The REST API stores a
   * project only once it finishes and the socket posts it asynchronously, so a
   * 404 is retried a few times; before anything is declared lost the socket's
   * live list is consulted once more, which covers a request that was only
   * registered after the snapshot was taken.
   *
   * Consumers that keep their own project store (instead of relying on tracked
   * `Project` instances) use this for ids absent from a `projectsSynced`
   * snapshot.
   */
  async resolveMissing(
    projectIds: string[],
    options: { attempts?: number; delayMs?: number } = {}
  ): Promise<Record<string, ProjectResolution>> {
    const assertSession = captureRequestSession(this.client.auth);
    const lookupStartedAt = Date.now();
    const lookupStartTick = performance.now();
    const attempts = Math.max(1, options.attempts ?? this._recoveryTuning.missingProjectAttempts);
    const delayMs = options.delayMs ?? this._recoveryTuning.missingProjectRetryMs;
    const result: Record<string, ProjectResolution> = {};
    let pending = Array.from(new Set(projectIds));
    const unadmitted = new Set(pending.filter((id) => this._unadmittedRequests.has(id)));
    const connectionAtLookup = unadmitted.size
      ? admissionTransports.get(this.client.socket)?._admissionConnection
      : undefined;
    for (let attempt = 0; attempt < attempts && pending.length; attempt++) {
      if (attempt > 0) await sleep(delayMs);
      assertSession();
      const stillMissing: string[] = [];
      for (const id of pending) {
        try {
          const project = await this.get(id);
          assertSession();
          this._unadmittedRequests.delete(id);
          result[id] = { state: 'finished', project };
        } catch (error: any) {
          assertSession();
          if (error?.status === 404) {
            stillMissing.push(id);
          } else {
            result[id] = { state: 'unknown', error };
          }
        }
      }
      pending = stillMissing;
    }
    if (pending.length) {
      // Last word goes to the socket: a project that reached the server after
      // the snapshot was taken is in flight, not lost. `null` means the list
      // could not be fetched.
      const live = await this._listActiveProjectIds();
      assertSession();
      // Before failing anything, ask the owner-scoped live lookup. It can
      // confirm an active project or a terminal failure/cancellation without
      // a full record. A successful completion still needs its result record
      // and stays unverified until that arrives. Failed lookups are inconclusive;
      // only a 404 together with an available live list can confirm absence.
      const unlisted = pending.filter((id) => !live?.includes(id));
      const checks = new Map(
        await Promise.all(
          unlisted.map(async (id) => [id, await this._lookupUnlistedProject(id)] as const)
        )
      );
      assertSession();
      for (const id of pending) {
        if (live?.includes(id)) {
          this._unadmittedRequests.delete(id);
          result[id] = { state: 'active' };
          continue;
        }
        const check = checks.get(id);
        if (check) {
          result[id] = check;
          continue;
        }
        if (live === null) {
          result[id] = {
            state: 'unknown',
            error: new Error('The live project list is not available')
          };
          continue;
        }
        // Nothing on the server knows it. A request that died with a dropped
        // connection is sent again; one just (re)sent is still being admitted.
        if (unadmitted.has(id) && !this._unadmittedRequests.has(id)) {
          // A live frame or another lookup acknowledged the request during these reads.
          result[id] = { state: 'active' };
          continue;
        }
        result[id] =
          (await this._resendUndelivered(
            id,
            connectionAtLookup,
            lookupStartedAt,
            lookupStartTick
          )) || this._recentlyResubmitted(id)
            ? { state: 'active' }
            : { state: 'lost' };
        assertSession();
      }
    }
    return result;
  }

  /**
   * Send a request again, once, when it was written on a connection that then
   * dropped and no server frame, snapshot or lookup has ever mentioned it. A
   * slow admission may stay invisible to lookups. For opted-in requests,
   * confirm absence again after the admission window before retiring the
   * writer. Recheck on its replacement before sending the identical request.
   */
  private async _resendUndelivered(
    projectId: string,
    connectionAtLookup?: string,
    lookupStartedAt = Date.now(),
    lookupStartTick = performance.now()
  ): Promise<boolean> {
    if (this._awaitingResubmit.has(projectId)) return true;
    const request = this._unadmittedRequests.get(projectId);
    const sentOn = this._sentOnGeneration.get(projectId);
    const project = this.projects.find((p) => p.id === projectId);
    if (!request || project?.finished) return false;
    if (this._resubmittedAt.has(projectId))
      return (
        lookupStartTick < (this._admissionConfirmAt(request) ?? 0) ||
        (request.retainFailureMessage === true && this.transportDisconnected)
      );
    const assertSession =
      this._requestSessions.get(request) ?? captureRequestSession(this.client.auth);
    try {
      assertSession();
      const writtenOn = submissionConnections.get(request);
      const transport = admissionTransports.get(this.client.socket);
      const current = transport?._admissionConnection;
      if (writtenOn !== undefined && (this.transportDisconnected || current !== connectionAtLookup))
        return true;
      const check = this._admissionChecks.get(request);
      // A concurrent check may see the closing socket, or a follower may
      // never get its renewal through. Give it time to close, then stop.
      if (check?.renewal && (!current || current === check.renewal.connection))
        return performance.now() < check.renewal.until;
      const hasWriter = writtenOn !== undefined && current !== undefined;
      // A connected 5.91.x primary has no connection id. Use the original
      // generation rule so an absent project can reach a terminal outcome.
      if (
        !hasWriter &&
        (sentOn === undefined || sentOn >= this._transportGeneration || this.transportDisconnected)
      ) {
        return false;
      }
      if (request.retainFailureMessage === true && transport) {
        if (
          !project ||
          this._lastSubmittedAt(project) >
            lookupStartedAt - this._recoveryTuning.recentlyCreatedGraceMs
        )
          return true;
        if (!check || lookupStartTick < check.confirmAt) {
          const confirmAt =
            this._admissionConfirmAt(request) ??
            performance.now() + this._admissionWindowMs(request);
          this._admissionChecks.set(request, { confirmAt });
          this._scheduleRecheck(confirmAt - performance.now());
          return true;
        }
        if (
          hasWriter &&
          (writtenOn === current ||
            (typeof writtenOn === 'object' &&
              writtenOn.recipientId === transport._admissionPrimaryId))
        ) {
          check.renewal = {
            connection: current,
            until: performance.now() + RESUBMIT_RECONNECT_TIMEOUT_MS
          };
          submissionConnections.set(request, current);
          transport._renewAdmissionConnection(current);
          return true;
        }
      }
      // Claimed before the await so a concurrent lookup cannot send it twice.
      this._awaitingResubmit.add(projectId);
      this._resubmittedAt.set(projectId, Date.now());
      this._sentOnGeneration.delete(projectId);
      this.client.logger.info(
        `Resubmitting project ${projectId} after the server confirmed its absence`
      );
      try {
        recoveryRequests.add(request);
        await this.client.socket.send('jobRequest', request);
      } catch (error) {
        if (!(error instanceof MessageDeliveryUncertainError)) throw error;
      }
      assertSession();
      if (project?.finished) return false;
      this._trackResent(projectId, request);
      project?._keepAlive();
      return true;
    } catch (error) {
      this.client.logger.warn(`Resubmitting project ${projectId} failed`, error);
      return false;
    } finally {
      this._awaitingResubmit.delete(projectId);
    }
  }

  /** Resubmitted within the recently-created grace: the server may not list it yet. */
  private _recentlyResubmitted(projectId: string): boolean {
    const at = this._resubmittedAt.get(projectId);
    return at !== undefined && Date.now() - at < this._recoveryTuning.recentlyCreatedGraceMs;
  }

  /**
   * Second opinion for a project neither the terminal REST record nor the live
   * socket list knows. Returns `undefined` for a 404; other lookup failures
   * remain unknown, preserving the error and any retry-after information.
   */
  private async _lookupUnlistedProject(projectId: string): Promise<ProjectResolution | undefined> {
    try {
      const project = await this.getStatus(projectId);
      if (project?.id !== projectId) {
        return {
          state: 'unknown',
          error: new Error('The status lookup did not identify the project')
        };
      }
      this._unadmittedRequests.delete(projectId);
      if (!project.finished && IN_FLIGHT_LOOKUP_STATUSES.has(project.status)) {
        return { state: 'active' };
      }
      if (project.finished && (project.status === 'failed' || project.status === 'canceled')) {
        return {
          state: 'terminal',
          project: { ...project, status: project.status, finished: true }
        };
      }
      if (project.finished) {
        return {
          state: 'unknown',
          error: new Error('The project finished but its full record is not available yet')
        };
      }
      return { state: 'unknown', error: new Error('The project status could not be determined') };
    } catch (error: any) {
      return error?.status === 404 ? undefined : { state: 'unknown', error };
    }
  }

  /** Serialize syncs so two snapshots never interleave their replays. */
  private captureQueueRevisions() {
    return new Map(this.projects.map((project) => [project.id, project._queueRevision]));
  }

  private _queueSync(
    snapshot: ProjectRecoverySnapshot,
    reason: ProjectSyncReason,
    requestedAt: number,
    queueRevisions = this.captureQueueRevisions()
  ): Promise<ProjectSyncResult> {
    const assertSession = captureRequestSession(this.client.auth);
    const run = () => {
      assertSession();
      return this._reconcile(snapshot, reason, requestedAt, assertSession, queueRevisions);
    };
    const next = this._syncChain.then(run, run);
    this._syncChain = next.catch(() => undefined);
    return next;
  }

  private async _reconcile(
    snapshot: ProjectRecoverySnapshot,
    reason: ProjectSyncReason,
    requestedAt: number,
    assertSession = captureRequestSession(this.client.auth),
    queueRevisions = this.captureQueueRevisions()
  ): Promise<ProjectSyncResult> {
    const result: ProjectSyncResult = {
      reason,
      snapshot,
      active: [],
      completed: [],
      lost: [],
      unverified: [],
      recoveredActive: [],
      recoveredCompleted: []
    };
    const seen = new Set<string>();

    for (const recovered of snapshot.activeProjects) {
      if (!recovered?.id || isLLMRecoveredProject(recovered) || seen.has(recovered.id)) continue;
      seen.add(recovered.id);
      this._unadmittedRequests.delete(recovered.id);
      const tracked = this.projects.find((p) => p.id === recovered.id);
      if (tracked) {
        if (tracked.finished) continue;
        await this._replayRecoveredProject(tracked, recovered, queueRevisions.get(tracked.id) ?? 0);
        assertSession();
        result.active.push(recovered.id);
      } else {
        const project = this._rehydrateProject(recovered);
        this.projects.push(project);
        await this._replayRecoveredProject(project, recovered);
        assertSession();
        result.recoveredActive.push(recovered);
      }
    }

    for (const recovered of snapshot.unclaimedCompletedProjects) {
      if (!recovered?.id || isLLMRecoveredProject(recovered) || seen.has(recovered.id)) continue;
      seen.add(recovered.id);
      this._unadmittedRequests.delete(recovered.id);
      const tracked = this.projects.find((p) => p.id === recovered.id);
      if (tracked) {
        if (tracked.finished) continue;
        await this._replayRecoveredProject(tracked, recovered, queueRevisions.get(tracked.id) ?? 0);
        assertSession();
        result.completed.push(recovered.id);
      } else if (!this._recoveredCompletedIds.has(recovered.id)) {
        // The sync route is read-only, so the same finished project can show up
        // again on the next sync; announce it once per client lifetime.
        this._recoveredCompletedIds.add(recovered.id);
        const project = this._rehydrateProject(recovered);
        this.projects.push(project);
        await this._replayRecoveredProject(project, recovered);
        assertSession();
        result.recoveredCompleted.push({ ...recovered, resultUrls: project.resultUrls });
      }
    }

    // Tracked, unfinished projects the server did not mention: either they
    // finished (and the socket has already posted them to the REST API) or they
    // are gone. Projects created moments ago may simply not be registered yet.
    const missing: Project[] = [];
    let nextLookupAt = Infinity;
    for (const project of this.projects) {
      if (project.finished || seen.has(project.id) || this._awaitingResubmit.has(project.id))
        continue;
      const confirmAt = this._admissionConfirmAt(this._unadmittedRequests.get(project.id));
      const remaining = (confirmAt ?? 0) - performance.now();
      let lookupAt = this._lastSubmittedAt(project) + this._recoveryTuning.recentlyCreatedGraceMs;
      if (remaining > 0) {
        // The SDK owns the next confirmation. Consumers can skip their own lookup.
        result.active.push(project.id);
        lookupAt = Math.max(lookupAt, Date.now() + remaining);
      } else if (lookupAt <= requestedAt) {
        missing.push(project);
        continue;
      }
      nextLookupAt = Math.min(nextLookupAt, lookupAt);
    }
    if (Number.isFinite(nextLookupAt)) this._scheduleRecheck(nextLookupAt - Date.now());
    if (missing.length) {
      const resolved = await this.resolveMissing(missing.map((p) => p.id));
      assertSession();
      for (const project of missing) {
        if (project.finished) continue; // a live event beat the lookup
        const resolution = resolved[project.id];
        if (resolution?.state === 'finished') {
          await this._replayRawProject(project, resolution.project, false);
          assertSession();
          result.completed.push(project.id);
        } else if (resolution?.state === 'terminal') {
          await this._replayRawProject(
            project,
            {
              ...resolution.project,
              status: resolution.project.status === 'failed' ? 'errored' : 'cancelled'
            },
            false
          );
          assertSession();
          result.completed.push(project.id);
        } else if (resolution?.state === 'active') {
          project._keepAlive();
          result.active.push(project.id);
        } else if (resolution?.state === 'lost') {
          this.emit('project', { type: 'error', projectId: project.id, error: PROJECT_LOST_ERROR });
          result.lost.push(project.id);
        } else {
          result.unverified.push(project.id);
        }
      }
    }

    assertSession();
    if (result.recoveredActive.length) {
      this.emit('activeProjectsRecovered', result.recoveredActive);
    }
    if (result.recoveredCompleted.length) {
      this.emit('completedProjectsRecovered', result.recoveredCompleted);
    }
    this.emit('projectsSynced', result);
    return result;
  }

  private _rehydrateProject(recovered: RecoveredProject): Project {
    return new Project(projectParamsFromRecoveredProject(recovered), {
      api: this,
      logger: this.client.logger,
      id: recovered.id,
      recovered: true
    });
  }

  private _replayRecoveredProject(
    project: Project,
    recovered: RecoveredProject,
    queueRevision = project._queueRevision
  ) {
    return this._replayRawProject(project, recovered as unknown as RawProject, true, queueRevision);
  }

  /**
   * Bring a tracked project up to date by replaying the socket frames it
   * missed, synthesized from a server-side view of the project. Going through
   * the regular handlers means every consumer — tracked `Project` instances and
   * API-level `project` / `job` listeners alike — sees exactly what a live
   * connection would have delivered. Nothing is ever downgraded: a job or
   * project already finished locally ignores an older in-flight state.
   */
  private async _replayRawProject(
    project: Project,
    raw: Pick<RawProject, 'status' | 'completedWorkerJobs'> &
      Partial<
        Pick<
          RawProject,
          'workerJobs' | 'stepCount' | 'failure' | 'waitingReason' | 'jobWaitingReasons'
        >
      > & { reason?: string },
    includeInFlightJobs: boolean,
    queueRevision = project._queueRevision
  ) {
    const assertSession = captureRequestSession(this.client.auth);
    const projectId = project.id;
    let replayInFlight = project._queueRevision === queueRevision;
    project._setQueueState(raw.waitingReason, raw.jobWaitingReasons, queueRevision);
    let replayRevision = project._queueRevision;
    const stepCount = typeof raw.stepCount === 'number' ? raw.stepCount : project.params.steps;
    const jobs: Array<RawProject['completedWorkerJobs'][number] | RecoveredWorkerJob> = [
      ...(includeInFlightJobs ? raw.workerJobs || [] : []),
      ...(raw.completedWorkerJobs || [])
    ];
    const replayedJobIds = new Set<string>();

    for (const job of jobs) {
      // A live assignment, retry or queue update wins over an older snapshot,
      // including one received while an earlier recovered result was downloading.
      if (project._queueRevision !== replayRevision) replayInFlight = false;
      const imgID = (job as RecoveredWorkerJob).imgID || job.id;
      if (!imgID || replayedJobIds.has(imgID)) continue;
      replayedJobIds.add(imgID);
      const local = project.job(imgID);
      const status = job.status as string;
      const worker = job.worker as { username?: string; name?: string } | undefined;
      const workerName = worker?.username || worker?.name || '';
      const jobIndex = typeof job.jobIndex === 'number' ? job.jobIndex : undefined;

      if (status === 'jobCompleted') {
        if (local?.finished) continue;
        this.clearJobQueueState(project, imgID, jobIndex);
        const result = this.handleJobResult({
          jobID: projectId,
          imgID,
          ...(typeof job.performedSteps === 'number'
            ? { performedStepCount: job.performedSteps }
            : {}),
          ...(typeof job.seedUsed === 'number' ? { lastSeed: String(job.seedUsed) } : {}),
          triggeredNSFWFilter: Boolean(job.triggeredNSFWFilter),
          userCanceled: job.reason === 'artistCanceled',
          hasSpeechCaptions: typeof job.hasSpeechCaptions === 'boolean'
            ? job.hasSpeechCaptions
            : ((job.result as Record<string, unknown> | undefined)?.hasSpeechCaptions as boolean | undefined),
          lastFrameUrl: (typeof job.lastFrameUrl === 'string'
            ? job.lastFrameUrl
            : (job.result as Record<string, unknown> | undefined)?.lastFrameUrl) as
            | string
            | undefined,
          outputFormat: (typeof job.outputFormat === 'string'
            ? job.outputFormat
            : (job.result as Record<string, unknown> | undefined)?.outputFormat) as
            | string
            | undefined,
          ...seedanceDraftResultFields(job),
          ...(typeof job.resultUrl === 'string' && job.resultUrl
            ? { resultUrl: job.resultUrl }
            : {}),
          ...(job.result && typeof job.result === 'object'
            ? jobProvenanceFromResult(job.result as Partial<JobResultData>)
            : {}),
          ...(job.result && typeof job.result === 'object'
            ? {
                layers: (job.result as Partial<JobResultData>).layers,
                seedAudioArtifacts: (job.result as Partial<JobResultData>).seedAudioArtifacts,
                layerSet: job.result.layerSet
              }
            : {})
        });
        replayRevision = project._queueRevision;
        await result;
        assertSession();
        if (jobIndex !== undefined) project.job(imgID)?._update({ jobIndex });
        continue;
      }
      if (status === 'jobError') {
        if (local?.finished) continue;
        this.clearJobQueueState(project, imgID, jobIndex);
        const reason = typeof job.reason === 'string' && job.reason ? job.reason : 'genfailure';
        this.handleJobError({
          jobID: projectId,
          imgID,
          isFromWorker: true,
          error: reason,
          error_message: reason === 'sensitiveContent' ? 'Sensitive content detected.' : reason
        });
        if (jobIndex !== undefined) project.job(imgID)?._update({ jobIndex });
        replayRevision = project._queueRevision;
        continue;
      }
      if (
        !includeInFlightJobs ||
        !replayInFlight ||
        isRecoveredJobFinished(status) ||
        local?.finished
      )
        continue;
      if (status === 'assigned' || status === 'initiatingModel') {
        this.handleJobState({
          type: 'initiatingModel',
          jobID: projectId,
          imgID,
          workerName,
          jobIndex
        });
        replayRevision = project._queueRevision;
      } else if (status === 'jobStarted' || status === 'jobProgress') {
        this.handleJobState({ type: 'jobStarted', jobID: projectId, imgID, workerName, jobIndex });
        replayRevision = project._queueRevision;
        const performedSteps = typeof job.performedSteps === 'number' ? job.performedSteps : 0;
        if (performedSteps > 0 || typeof stepCount === 'number') {
          const progress = this.handleJobProgress({
            jobID: projectId,
            imgID,
            step: performedSteps,
            ...(typeof stepCount === 'number' ? { stepCount } : {})
          });
          replayRevision = project._queueRevision;
          await progress;
          assertSession();
        }
      }
    }

    if (project.finished) return;
    switch (raw.status) {
      case 'completed':
        this.handleJobState({ type: 'jobCompleted', jobID: projectId });
        break;
      case 'errored': {
        // This lifecycle marker says all attempts ended, not that they succeeded.
        const reason =
          typeof raw.reason === 'string' && raw.reason && raw.reason !== 'allJobsCompleted'
            ? raw.reason
            : 'genfailure';
        const message = reason === '4081' ? raw.failure?.message || reason : reason;
        // Compact status records omit jobs. Finish every attempt this client
        // already knows before the parent settles and stops its watchdogs.
        for (const job of project.jobs) {
          if (job.finished) continue;
          this.handleJobError({
            jobID: projectId,
            imgID: job.id,
            isFromWorker: true,
            error: reason,
            error_message: message
          });
        }
        this.handleJobError({
          jobID: projectId,
          isFromWorker: true,
          error: reason,
          error_message: message
        });
        break;
      }
      case 'cancelled':
        for (const job of project.jobs) {
          if (job.finished) continue;
          // Apply cancellation before notifying API listeners. The regular
          // job error handler preserves this terminal status, so cancellation
          // does not become a generation failure on the Job instance.
          job._update({ status: 'canceled', error: undefined });
          this.handleJobError({
            jobID: projectId,
            imgID: job.id,
            isFromWorker: false,
            error: 'artistCanceled',
            error_message: 'artistCanceled'
          });
        }
        // Route through the regular error path so API-level listeners learn
        // about the cancellation too, then settle the instance on `canceled`.
        this.handleJobError({
          jobID: projectId,
          isFromWorker: false,
          error: 'artistCanceled',
          error_message: 'artistCanceled'
        });
        project._update({ status: 'canceled', error: undefined });
        break;
      case 'queued':
      case 'active':
        // Position and start estimate arrive with the server's next queue
        // broadcast (every 500 ms); only the status is known here.
        if (project.status === 'pending') project._update({ status: 'queued' });
        break;
      default:
        break;
    }
  }

  /**
   * Wait for available models to be received from the network. Useful for scripts that need to
   * run after the models are loaded.
   * @param timeout - timeout in milliseconds until the promise is rejected
   */
  waitForModels(timeout = 10000): Promise<AvailableModel[]> {
    if (this._availableModels.length) {
      return Promise.resolve(this._availableModels);
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      const timeoutId = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.off('availableModels', handler);
          reject(new Error('Timeout waiting for models'));
        }
      }, timeout);

      const handler = (models: AvailableModel[]) => {
        // Only resolve when we get a non-empty models list
        // Empty arrays may be emitted during disconnects/reconnects
        if (models.length && !settled) {
          settled = true;
          clearTimeout(timeoutId);
          this.off('availableModels', handler);
          resolve(models);
        }
      };

      this.on('availableModels', handler);
    });
  }

  /**
   * Send new project request to the network. Returns project instance which can be used to track
   * progress and get resulting images or videos.
   * @param data
   */
  async create(
    data: ProjectParams,
    options?: {
      signal?: AbortSignal;
      referenceFidelity?: boolean;
      cancelBeforeSubmission?: true;
      /** Browser receipt captured by the caller when this submission began. */
      renderSession?: string;
      /** Approval of this Chat click, independent of the per-project grant. */
      renderApproval?: string;
    }
  ): Promise<Project> {
    // An explicit click decision survives changes to the account during preparation.
    const enrolled = data.type === 'video' && options?.referenceFidelity === true;
    const renderSession = enrolled ? options.renderSession : undefined;
    const signal = enrolled ? options.signal : undefined;
    signal?.throwIfAborted();
    const assertAccount = captureRequestSession(this.client.auth);
    const assertSession = () => {
      signal?.throwIfAborted();
      assertAccount();
    };
    const assertSubmissionSession = captureRequestSession(
      this.client.auth,
      'Your account changed while this request was being submitted. ' +
        'It may still be running in your previous account. Check its creations before submitting again.'
    );
    let submissionStarted = false;
    if (data.type === 'video') rejectRetiredOutputScale(data);
    // Segmentation is a one-source/one-mask utility workflow, SAM 3 and
    // BiRefNet alike. Normalize before Project construction so lifecycle
    // completion and result MIME use the same values as the serialized request.
    let normalizedData =
      data.type === 'image' && isSegmentationModel(data.modelId)
        ? ({
            ...data,
            numberOfMedia: 1,
            numberOfPreviews: 0,
            outputFormat: 'png'
          } as ProjectParams)
        : data;
    // Keep the project metadata aligned with the fixed recipe and preview count on the wire.
    if (normalizedData.type === 'image' && normalizedData.modelId === MING_LAYER_MODEL_ID) {
      normalizedData = {
        ...normalizedData,
        numberOfPreviews: 0,
        steps: normalizedData.steps ?? 12
      };
    }
    if (normalizedData.type === 'image' && isModelArtifactModel(normalizedData.modelId)) {
      normalizedData = { ...normalizedData, numberOfPreviews: 0 } as ProjectParams;
    }
    if (
      normalizedData.type === 'image' &&
      isGptImageModel(normalizedData.modelId) &&
      normalizedData.gptImageMaskUrl?.startsWith('data:')
    ) {
      if (normalizedData.gptImageMask) {
        throw new Error('Provide one GPT Image mask, not both media and URL');
      }
      // Split off the prefix with string operations and check the payload with
      // a `*` loop, never a `+` loop: the old
      // /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/ overflowed V8's regexp
      // stack for masks over ~3 MB in long-running processes. See
      // splitBase64DataUri in lib/mediaValidation.ts.
      const maskUrl = normalizedData.gptImageMaskUrl;
      const maskBase64 = maskUrl.startsWith(GPT_IMAGE_MASK_DATA_URI_PREFIX)
        ? maskUrl.slice(GPT_IMAGE_MASK_DATA_URI_PREFIX.length)
        : '';
      if (
        !maskBase64 ||
        maskBase64.length >= Math.ceil((50 * 1024 * 1024 * 4) / 3) ||
        !/^[A-Za-z0-9+/=]*$/.test(maskBase64)
      ) {
        throw new Error('GPT Image mask must be a PNG data URI smaller than 50 MB');
      }
      const bytes = Uint8Array.from(atob(maskBase64), (char) => char.charCodeAt(0));
      normalizedData = {
        ...normalizedData,
        gptImageMask: new Blob([bytes], { type: 'image/png' }),
        gptImageMaskUrl: undefined
      };
    }
    // The request already defaults to one output. Completion tracking must count against the same number.
    if (normalizedData.numberOfMedia === undefined) {
      normalizedData = { ...normalizedData, numberOfMedia: 1 } as ProjectParams;
    }
    const project = new Project({ ...normalizedData }, { api: this, logger: this.client.logger });
    this._preparingSessions.set(project.id, assertSession);
    if (normalizedData.savedUploads !== undefined) {
      this._projectSavedUploads.set(project.id, normalizedData.savedUploads);
    }
    try {
      const modelOptions = await this.getModelOptions(normalizedData.modelId);
      assertSession();
      const requestParams = {
        ...normalizedData,
        appSource: normalizedData.appSource || this.client.appSource,
        attribution: this.resolveWorkloadAttribution(normalizedData.attribution, project.id)
      } as ProjectParams;
      const request = createJobRequestMessage(project.id, requestParams, modelOptions);
      if (renderSession) Object.assign(request, { renderSession, ...(options?.renderApproval && { renderApproval: options.renderApproval }) });
      // No extra wait at all for a project that is not encrypted.
      const startingEncryption = this._projectEncryptionFor(normalizedData);
      const projectEncryption = startingEncryption && (await startingEncryption);
      const encryption = projectEncryption?.encryption;
      if (projectEncryption) {
        // Some models take their inputs as they are.
        if (projectEncryption.encryptInputs) {
          this._projectEncryption.set(project.id, projectEncryption.encryption);
        }
        project._markMediaEncrypted();
      }

      switch (normalizedData.type) {
        case 'image':
          await this._processImageAssets(project, normalizedData);
          break;
        case 'video':
          await this._processVideoAssets(project, normalizedData);
          this._annotateVideoAssetContentTypes(request, normalizedData);
          break;
        case 'audio':
          await this._processAudioAssets(project, normalizedData);
          this._annotateAudioAssetContentTypes(request, normalizedData);
          break;
      }
      // After the uploads, which add to it.
      if (encryption) request.mediaEncryption = encryption.wire();
      // Recorded before sending: a refusal can arrive as soon as the frame lands.
      assertSession();
      this._unadmittedRequests.set(project.id, request);
      this._requestSessions.set(request, assertSubmissionSession);
      if (signal) {
        const signals = options?.cancelBeforeSubmission ? cancellableRequests : submissionSignals;
        signals.set(request, signal);
      }
      submissionStarted = true;
      if (data.retainFailureMessage === true) this._submittingRefusals.set(project.id, null);
      await this.client.socket.send('jobRequest', request);
      assertSubmissionSession();
      this._sentOnGeneration.set(project.id, this._transportGeneration);
      return this._trackSubmitted(project);
    } catch (error) {
      let failure = error;
      try {
        (submissionStarted ? assertSubmissionSession : assertSession)();
      } catch (sessionError) {
        failure = sessionError;
      }
      if (failure instanceof MessageDeliveryUncertainError) {
        // A missing browser ACK does not establish that jobRequest failed.
        // Preserve the original request for live events and admission recovery.
        const tracked = this._trackSubmitted(project);
        if (tracked === project) this._scheduleRecheck(0);
        return tracked;
      }
      this._unadmittedRequests.delete(project.id);
      project._dispose();
      throw failure;
    } finally {
      this._submittingRefusals.delete(project.id);
      this._preparingSessions.delete(project.id);
      this._projectEncryption.delete(project.id);
      this._projectSavedUploads.delete(project.id);
    }
  }

  private _assertPreparingSession(projectId: string) {
    this._preparingSessions.get(projectId)?.();
  }

  /**
   * Track a submitted project. A sync that ran while a secondary tab waited for
   * its request to be forwarded may already have rebuilt this project from the
   * server; events reach the first match, so keep that one and never two.
   */
  private _trackSubmitted(project: Project): Project {
    const tracked = this.projects.find((candidate) => candidate.id === project.id);
    if (tracked) {
      this._unadmittedRequests.delete(project.id);
      this._sentOnGeneration.delete(project.id);
      project._dispose();
    } else {
      this._submittedAt.set(project.id, Date.now());
      this.projects.push(project);
    }
    const refusal = this._submittingRefusals.get(project.id);
    if (refusal?.code === SERVER_RESTARTING_ERROR_CODE) {
      // The server refused it while restarting, so it was never admitted. Mark it
      // as written on an earlier connection: the next recheck that finds no server
      // record sends it once more, exactly as for a frame lost with a dropped socket.
      if (this._unadmittedRequests.has(project.id)) {
        this._sentOnGeneration.set(project.id, -1);
        if (!this.transportDisconnected) {
          this._scheduleRecheck(this._recoveryTuning.recentlyCreatedGraceMs);
        }
      }
    } else if (refusal) {
      this.handleProjectEvent({ type: 'error', projectId: project.id, error: refusal });
    }
    return tracked ?? project;
  }

  /** Whether projects for this model can use `mediaEncryption`, from the server's model list. */
  async supportsMediaEncryption(modelId: string): Promise<boolean> {
    const models = await this.getSupportedModels();
    return models.find((model) => model.id === modelId)?.supportsMediaEncryption === true;
  }

  /** Whether an encrypted project on this model has its inputs encrypted too. */
  private async _encryptsInputs(modelId: string): Promise<boolean> {
    const models = await this.getSupportedModels();
    return models.find((model) => model.id === modelId)?.mediaEncryptionInputs !== false;
  }

  /**
   * How this project's media is encrypted, or `null` when it is not: an
   * explicit `mediaEncryption: true` must be honoured, `false` never is, and
   * an unset value follows the client's `mediaEncryption` mode.
   */
  private _projectEncryptionFor(data: ProjectParams): Promise<EncryptedProject | null> | null {
    if (data.mediaEncryption === true) return this._requireProjectEncryption(data);
    if (data.mediaEncryption === undefined && this._mediaEncryption?.automatic) {
      return this._automaticProjectEncryption(data);
    }
    return null;
  }

  /** The network this project's request goes to. */
  private _projectNetwork(data: ProjectParams): SupernetType {
    return data.network ?? this._currentNetworkType ?? this.client.socket.supernetType;
  }

  /** `mediaEncryption: true`: every reason it cannot be done is an error. */
  private async _requireProjectEncryption(data: ProjectParams): Promise<EncryptedProject> {
    if (!this._mediaEncryption) {
      throw new MediaEncryptionError(
        'unsupported',
        'Media encryption is not available on this client instance'
      );
    }
    const network = this._projectNetwork(data);
    if (!networkServesMediaEncryption(network)) {
      throw new MediaEncryptionError(
        'unsupported',
        `Media encryption is not available on the ${network} network`
      );
    }
    if (!(await this.supportsMediaEncryption(data.modelId))) {
      throw new MediaEncryptionError(
        'unsupported',
        `Media encryption is not available for model "${data.modelId}"`
      );
    }
    const encryptInputs = await this._encryptsInputs(data.modelId);
    const field = encryptInputs && mediaUploadedElsewhere(data);
    if (field) {
      throw new MediaEncryptionError(
        'unsupported',
        `Media encryption needs the media itself: pass a File, Blob or Buffer for "${field}" instead of true`
      );
    }
    return { encryption: await this._mediaEncryption._createProjectEncryption(), encryptInputs };
  }

  /**
   * `mediaEncryption: 'auto'`: encrypt when the network, the account and the
   * model all support it. Anything else is sent exactly as without encryption.
   */
  private async _automaticProjectEncryption(data: ProjectParams): Promise<EncryptedProject | null> {
    if (!networkServesMediaEncryption(this._projectNetwork(data))) return null;
    const mediaEncryption = this._mediaEncryption!;
    if (!(await mediaEncryption._canEncryptAutomatically())) return null;
    if (!(await this.supportsMediaEncryption(data.modelId))) return null;
    const encryptInputs = await this._encryptsInputs(data.modelId);
    if (encryptInputs && mediaUploadedElsewhere(data)) return null;
    return { encryption: await mediaEncryption._createProjectEncryption(), encryptInputs };
  }

  /** Saved uploads work for encrypted projects too: the encrypted file is saved and reused. */
  private async _bindSavedUpload(
    file: File | Buffer | Blob,
    contentType: string | undefined,
    target: SavedUploadBinding
  ): Promise<boolean> {
    if (!(this._projectSavedUploads.get(target.projectId) ?? this._savedUploads)) {
      return false;
    }
    const encryption = this._projectEncryption.get(target.projectId);
    if (!encryption) return this.assets.tryBindFile(file, contentType, target);
    return this.assets.tryBindFile(
      await encryption.encrypt(file, contentType),
      contentType,
      target
    );
  }

  private async _uploadBody(
    projectId: string,
    file: File | Buffer | Blob,
    contentType: string | undefined
  ): Promise<BodyInit> {
    const encryption = this._projectEncryption.get(projectId);
    return encryption ? encryption.encrypt(file, contentType) : toFetchBody(file);
  }

  private async _putPresignedUpload(
    presignedUrl: string,
    body: BodyInit,
    headers: Record<string, string>,
    getFallbackUrl?: () => Promise<string>,
    assertSession?: () => void
  ): Promise<Response> {
    const put = (url: string) =>
      fetch(url, {
        method: 'PUT',
        body,
        headers,
        redirect: 'error',
        credentials: 'omit',
        signal: AbortSignal.timeout(300000)
      });
    try {
      return await put(presignedUrl);
    } catch (error) {
      if (!getFallbackUrl || !isR2UploadUrl(presignedUrl) || !isNetworkUploadError(error)) {
        throw error;
      }
      assertSession?.();
      let fallbackUrl: string;
      try {
        fallbackUrl = await getFallbackUrl();
      } catch (fallbackError) {
        assertSession?.();
        if (fallbackError instanceof RequestSessionError) throw fallbackError;
        throw error;
      }
      assertSession?.();
      if (!fallbackUrl || isR2UploadUrl(fallbackUrl)) {
        throw error;
      }
      return put(fallbackUrl);
    }
  }

  private async _processImageAssets(project: Project, data: ImageProjectParams) {
    if (data.gptImageMask && data.gptImageMask !== true) {
      await this.uploadReferenceMask(project.id, data.gptImageMask);
    }
    //Guide image
    if (data.startingImage && data.startingImage !== true) {
      await this.uploadGuideImage(project.id, data.startingImage);
    }

    // ControlNet image
    if (data.controlNet?.image && data.controlNet.image !== true) {
      await this.uploadCNImage(project.id, data.controlNet.image);
    }

    // Context images (GPT Image 2 supports up to 16; Seedream and FLUX 3 Image Klein up to 10; Qwen Image Edit supports up to 3; Krea 2 Identity Edit / General Edit and legacy Flux Kontext support up to 2; Ming Image 0.2 Design supports up to 1)
    if (data.contextImages?.length) {
      const maxContextImages = getMaxContextImages(data.modelId);
      if (data.contextImages.length > maxContextImages) {
        throw new ApiError(500, {
          status: 'error',
          errorCode: 0,
          message: `Up to ${maxContextImages} context images are supported for this model`
        });
      }
      await Promise.all(
        data.contextImages.map((image, index) => {
          if (image && image !== true) {
            return this.uploadContextImage(project.id, index as ContextImageIndex, image);
          }
        })
      );
    }

    // Pixal3D multi-view orbit views use fixed contextImage slots (left 1, back
    // 2, right 3); createJobRequestMessage has already refused them anywhere else.
    await Promise.all(
      getPixal3dOrbitViewSlots(data).map(({ slot, media }) =>
        media === true
          ? undefined
          : this.uploadContextImage(project.id, (slot - 1) as ContextImageIndex, media)
      )
    );
  }

  /** Voice cloning is the only audio model that takes an upload. */
  private async _processAudioAssets(project: Project, data: AudioProjectParams) {
    if (data?.referenceAudio && data.referenceAudio !== true) {
      await this.uploadReferenceAudio(project.id, data.referenceAudio);
    }
  }

  private _annotateAudioAssetContentTypes(request: Record<string, any>, data: AudioProjectParams) {
    const keyFrame = request.keyFrames?.[0];
    if (!keyFrame) return;
    if (data.referenceAudio && data.referenceAudio !== true) {
      keyFrame.referenceAudioContentType = getFileContentType(data.referenceAudio, 'audio');
    }
  }

  private async _processVideoAssets(project: Project, data: VideoProjectParams) {
    const isMinimaxH3R2v = isMinimaxH3ReferenceModel(data.modelId);
    const isPrismExtend = isMinimaxH3PrismExtendRequest(data);
    if (data?.referenceImage && data.referenceImage !== true) {
      await this.uploadReferenceImage(project.id, data.referenceImage);
    }
    // MiniMax H3 r2v reference images beyond the first, uploaded to the same
    // numbered contextImage slots image projects use.
    // getVideoContextImageSlots offsets them past referenceImage so the two
    // never land on the same slot. createJobRequestMessage has already checked
    // the model, the entries, and the 9-image ceiling.
    await Promise.all(
      getVideoContextImageSlots(data).map(({ slot, media }) =>
        typeof media === 'boolean'
          ? undefined
          : this.uploadContextImage(project.id, (slot - 1) as ContextImageIndex, media)
      )
    );
    // MiniMax H3 intermediate keyframes, uploaded to their own keyframeImage1..N
    // slots in caller order, apart from the contextImage slots r2v references
    // use. createJobRequestMessage has already checked the model, the entries
    // and the frame indices.
    await Promise.all(
      getMinimaxH3KeyframeSlots(data).map(({ slot, media }) =>
        typeof media === 'boolean'
          ? undefined
          : this.uploadKeyframeImage(project.id, slot as KeyframeImageSlot, media)
      )
    );
    if (data?.referenceImageEnd && data.referenceImageEnd !== true) {
      await this.uploadReferenceImageEnd(project.id, data.referenceImageEnd);
    }
    if (!isMinimaxH3R2v && data?.referenceAudio && data.referenceAudio !== true) {
      await this.uploadReferenceAudio(project.id, data.referenceAudio);
    }
    if (data?.referenceAudioIdentity && data.referenceAudioIdentity !== true) {
      await this.uploadReferenceAudio(project.id, data.referenceAudioIdentity);
    }
    if (
      (!isMinimaxH3R2v || isPrismExtend) &&
      data?.referenceVideo &&
      data.referenceVideo !== true
    ) {
      await this.uploadReferenceVideo(project.id, data.referenceVideo);
    }
    if (isMinimaxH3R2v) {
      await Promise.all([
        ...getMinimaxH3ReferenceAudioSlots(data).map(({ slot, media }) =>
          typeof media === 'boolean'
            ? undefined
            : this.uploadReferenceAudio(project.id, media, `referenceAudio${slot}`)
        ),
        ...(isPrismExtend
          ? []
          : getMinimaxH3ReferenceVideoSlots(data).map(({ slot, media }) =>
              typeof media === 'boolean'
                ? undefined
                : this.uploadReferenceVideo(project.id, media, `referenceVideo${slot}`)
            ))
      ]);
    }
    if (data?.referenceMask && data.referenceMask !== true && usesReferenceMask(data)) {
      await this.uploadReferenceMask(project.id, data.referenceMask);
    }
    if (isMinimaxH3ControlModel(data.modelId)) {
      await Promise.all(
        getMinimaxH3ControlUploads(data).map(({ id, media }) =>
          typeof media === 'boolean' ? undefined : this.uploadReferenceVideo(project.id, media, id)
        )
      );
    }
  }

  private _annotateVideoAssetContentTypes(request: Record<string, any>, data: VideoProjectParams) {
    const keyFrame = request.keyFrames?.[0];
    if (!keyFrame) return;

    if (data.referenceImage && data.referenceImage !== true) {
      keyFrame.referenceImageContentType = getFileContentType(data.referenceImage);
    }
    if (data.referenceImageEnd && data.referenceImageEnd !== true) {
      keyFrame.referenceImageEndContentType = getFileContentType(data.referenceImageEnd);
    }
    const isMinimaxH3R2v = isMinimaxH3ReferenceModel(data.modelId);
    const isPrismExtend = isMinimaxH3PrismExtendRequest(data);
    if (!isMinimaxH3R2v && data.referenceAudio && data.referenceAudio !== true) {
      keyFrame.referenceAudioContentType = getFileContentType(data.referenceAudio, 'audio');
    }
    if (data.referenceAudioIdentity && data.referenceAudioIdentity !== true) {
      const contentType = getFileContentType(data.referenceAudioIdentity, 'audio');
      keyFrame.referenceAudioIdentityContentType = contentType;
      keyFrame.referenceAudioContentType ??= contentType;
    }
    if ((!isMinimaxH3R2v || isPrismExtend) && data.referenceVideo && data.referenceVideo !== true) {
      keyFrame.referenceVideoContentType = getFileContentType(data.referenceVideo, 'video');
    }
    if (isMinimaxH3R2v) {
      for (const { slot, media } of getMinimaxH3ReferenceAudioSlots(data)) {
        if (typeof media !== 'boolean') {
          keyFrame[`referenceAudio${slot}ContentType`] = getFileContentType(media, 'audio');
        }
      }
      if (!isPrismExtend) {
        for (const { slot, media } of getMinimaxH3ReferenceVideoSlots(data)) {
          if (typeof media !== 'boolean') {
            keyFrame[`referenceVideo${slot}ContentType`] = getFileContentType(media, 'video');
          }
        }
      }
    }
    if (data.referenceMask && data.referenceMask !== true && usesReferenceMask(data)) {
      keyFrame.referenceMaskContentType = getFileContentType(data.referenceMask);
    }
  }

  /**
   * Get project by id, this API returns project data from the server only if the project is
   * completed or failed. If the project is still processing, it will throw 404 error.
   * Use {@link getStatus} to see a project of your own while it is still queued or rendering.
   * @internal
   * @param projectId
   */
  async get(projectId: string) {
    const { data } = await this.client.rest.get<ApiResponse<{ project: RawProject }>>(
      `/v1/projects/${encodeURIComponent(projectId)}`
    );
    return data.project;
  }

  /**
   * Current state of one of this account's projects, including while it is still
   * queued or rendering (`GET /v2/projects/:id`).
   *
   * Unlike {@link get}, which answers only once a project has finished and 404s
   * until then, this reads the owner-scoped live lookup, so it needs an
   * authenticated client. Statuses use the normalized {@link ProjectLookupStatus}
   * names, and `finished` is set for completed, failed and canceled projects.
   * A project that belongs to another account, or does not exist, rejects with a
   * 404 `ApiError`; a 503 means the server could not determine the state yet and
   * the call can be retried.
   *
   * A one-off read, not a way to wait: a tracked project settles over the
   * socket (`project.waitForCompletion()`), and polling this spends the
   * account's per-IP rate limit. On a 429 wait `ApiError.retryAfter` seconds.
   * @param projectId
   */
  async getStatus(projectId: string): Promise<ProjectStatusSnapshot> {
    const { data } = await this.client.rest.get<ApiResponse<{ project: ProjectStatusSnapshot }>>(
      `/v2/projects/${encodeURIComponent(projectId)}`
    );
    return data.project;
  }

  /**
   * State and results of one of this account's projects by id, whenever it is
   * asked: while it is queued or rendering, and after it finished, including
   * one that finished while this client was offline, or after it stopped
   * waiting, or long after the socket stopped holding it for a reconnect.
   *
   * Completed renders come back with signed download URLs, minted the same way
   * a live result's are. A queued project carries the server's `waitingReason`,
   * which says whether it is held by the account's own plan concurrency or is
   * waiting for a worker. Needs an authenticated client; another account's or
   * an unknown project rejects with a 404 `ApiError`.
   *
   * Not for waiting on a project: never call it in a loop until it finishes.
   * A tracked project settles over the socket (`project.waitForCompletion()`
   * and its events) with no requests; after a restart, connect with the same
   * `appId` and `projects.sync()` hands its projects back (`resolveMissing()`
   * covers ids it no longer holds). Each call is a REST request against the
   * account's per-IP rate limit, plus one signed-URL request per completed
   * job. A 429 `ApiError` carries `retryAfter` (seconds): wait that long.
   *
   * @example
   * ```ts
   * const result = await sogni.projects.getResult(projectId);
   * if (result.finished) {
   *   for (const job of result.jobs) if (job.url) console.log(job.url);
   * } else {
   *   console.log(result.status, result.waitingReason?.message);
   * }
   * ```
   * @param projectId
   * @param options.kind - What the project produces, when the caller knows it
   *   (`image`, `video`, `audio`, `model`). Used only when neither the model
   *   catalog nor the stored result says, so a URL is never minted from the
   *   wrong endpoint.
   */
  async getResult(
    projectId: string,
    options: { kind?: ResultMediaKind } = {}
  ): Promise<ProjectResult> {
    const assertSession = captureRequestSession(this.client.auth);
    const snapshot = await this.getStatus(projectId);
    assertSession();
    const modelId = snapshot.model?.id;
    // The stored record's model carries its media type even though ProjectModel does not declare it.
    const recordType = (snapshot.model as { type?: unknown } | undefined)?.type;
    const projectType = typeof recordType === 'string' ? recordType : undefined;
    const failure = projectFailure(snapshot.failure);
    const jobs: ProjectResultJob[] = [];
    const seen = new Set<string>();
    for (const job of [...(snapshot.completedWorkerJobs || []), ...(snapshot.workerJobs || [])]) {
      const id = job.imgID || job.id;
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const status = resultJobStatus(job);
      const entry: ProjectResultJob = { id, status };
      if (status !== 'completed' && job.reason) entry.reason = job.reason;
      if (typeof job.seedUsed === 'number' && job.seedUsed >= 0) entry.seed = job.seedUsed;
      if (status === 'completed') {
        // Same rule as a live result: withheld only when the filter fired and
        // no advisory label says the media was delivered anyway.
        if (job.triggeredNSFWFilter === true && job.nsfwDetected !== true) {
          entry.urlUnavailable = 'sensitiveContent';
        } else if (typeof job.resultUrl === 'string' && job.resultUrl) {
          entry.url = job.resultUrl;
        } else {
          const result = resultMediaEvidence({
            ...(job.result || {}),
            outputFormat: job.outputFormat ?? job.result?.outputFormat
          });
          const kind = this._resultMediaKind({ modelId, projectType, result }) ?? options.kind;
          if (!kind) {
            entry.urlUnavailable = 'unknownMediaKind';
          } else {
            entry.kind = kind;
            try {
              entry.url = await this._mintResultUrl({
                projectId: snapshot.id,
                jobId: id,
                kind,
                audioContentType: result?.contentType
              });
            } catch (error) {
              this.client.logger.error(`Failed to sign a download URL for ${snapshot.id}/${id}`);
              this.client.logger.error(error);
              entry.urlUnavailable = 'downloadUrlFailed';
            }
            assertSession();
          }
        }
      }
      if (
        modelId === MING_LAYER_MODEL_ID &&
        status === 'completed' &&
        entry.urlUnavailable !== 'sensitiveContent'
      ) {
        const layerSet = mingLayerSetFromResult(job.result?.layerSet);
        if (layerSet) entry.layerSet = layerSet;
      }
      jobs.push(entry);
    }
    return {
      id: snapshot.id,
      status: snapshot.status,
      finished: snapshot.finished,
      ...(modelId ? { modelId } : {}),
      ...(snapshot.waitingReason !== undefined ? { waitingReason: snapshot.waitingReason } : {}),
      ...(failure ? { failure } : {}),
      jobs
    };
  }

  /**
   * This account's recently completed projects that produced media, newest
   * first, read from the durable history rather than the socket. It includes
   * projects that finished while no client was connected, and ones the socket
   * has stopped holding for a reconnect (it keeps a finished project for one
   * hour). Pass a project's id to {@link getResult} for its download URLs.
   *
   * Reaches back at most 7 days. Needs a signed-in account.
   *
   * @example
   * ```ts
   * const recent = await sogni.projects.listRecent({ since: Date.now() - 6 * 3600_000 });
   * for (const project of recent) {
   *   const result = await sogni.projects.getResult(project.id);
   * }
   * ```
   */
  async listRecent(options: ListRecentProjectsOptions = {}): Promise<RecentProject[]> {
    const assertSession = captureRequestSession(this.client.auth);
    const address = await this._resolveAccountAddress();
    assertSession();
    if (!address) {
      throw new Error('listRecent needs a signed-in account');
    }
    const now = Date.now();
    const requestedSince =
      options.since instanceof Date
        ? options.since.getTime()
        : typeof options.since === 'number'
          ? options.since
          : now - RECENT_PROJECTS_DEFAULT_WINDOW_MS;
    const since = Math.max(requestedSince, now - RECENT_PROJECTS_MAX_WINDOW_MS);
    const limit = Math.min(100, Math.max(1, Math.floor(options.limit ?? 50)));
    const { data } = await this.client.rest.get<ApiResponse<{ jobs: RecentJobRecord[] }>>(
      '/v1/jobs/list',
      {
        role: 'artist',
        address,
        state: 'completed',
        mediaOnly: true,
        since,
        limit,
        ...(options.appSource ? { appSource: options.appSource } : {})
      }
    );
    assertSession();
    const projects = new Map<string, RecentProject>();
    for (const job of data?.jobs || []) {
      const projectId = job.parentRequest?.id;
      if (!projectId) continue;
      let project = projects.get(projectId);
      if (!project) {
        project = {
          id: projectId,
          ...(job.parentRequest?.model?.id ? { modelId: job.parentRequest.model.id } : {}),
          ...(job.parentRequest?.model?.name ? { modelName: job.parentRequest.model.name } : {}),
          ...(job.parentRequest?.appSource ? { appSource: job.parentRequest.appSource } : {}),
          jobs: []
        };
        projects.set(projectId, project);
      }
      const finishedAt =
        typeof job.endTime === 'number' && job.endTime > 0 ? job.endTime : undefined;
      project.jobs.push({
        id: job.imgID || job.id,
        status: resultJobStatus(job),
        sensitiveContentWithheld: job.triggeredNSFWFilter === true && job.nsfwDetected !== true,
        ...(finishedAt ? { finishedAt } : {})
      });
      if (finishedAt && (!project.finishedAt || finishedAt > project.finishedAt)) {
        project.finishedAt = finishedAt;
      }
    }
    return [...projects.values()].sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0));
  }

  private _accountAddress?: () => Promise<string | undefined>;

  /**
   * How {@link listRecent} learns the signed-in account's address. Set by
   * `SogniClient`, which owns the account.
   * @internal
   */
  _setAccountAddressResolver(resolve: () => Promise<string | undefined>) {
    this._accountAddress = resolve;
  }

  private async _resolveAccountAddress(): Promise<string | undefined> {
    return this._accountAddress ? this._accountAddress() : undefined;
  }

  /**
   * Ids of this account's projects that are currently live on the socket,
   * including ones still queued with no worker assigned.
   *
   * The REST API above only stores a project once it finishes, so it cannot
   * distinguish "still queued" from "lost" — both are 404. The socket holds the
   * only live copy, and answers scoped to the caller's own authenticated
   * address (the response carries no artist identity at all).
   *
   * @internal
   * @returns live project ids, or `null` when liveness could not be determined
   *   (endpoint unavailable on an older socket, unauthenticated client, or a
   *   transport error) — callers must treat `null` as "unknown", never as "gone".
   */
  async _listActiveProjectIds(): Promise<string[] | null> {
    try {
      const r = await this.client.socket.get<{ projects?: Array<{ id?: string }> }>(
        '/api/v1/artist/projects/active'
      );
      if (!r || !Array.isArray(r.projects)) return null;
      const ids: string[] = [];
      for (const project of r.projects) {
        if (!project?.id || typeof project.id !== 'string') return null;
        this._unadmittedRequests.delete(project.id);
        ids.push(project.id);
      }
      return ids;
    } catch {
      return null;
    }
  }

  /**
   * Run one waiting Unlimited plan project on Premium Spark now, at its normal
   * price, when {@link Project.payAsYouGo} offers it. The server re-checks every
   * condition when asked. The result has one of three statuses:
   *
   * - `switched`: the project runs on Premium Spark; its price was charged once.
   * - `refused`: this request costs nothing; `reason` says why. A debit the server
   *   had already started (after `payment_failed`, `no_idle_worker` or `started`)
   *   is cancelled, and the balance can take a moment to show it. `started` and
   *   `not_eligible` clear the offer at once. After any other refusal (for example
   *   `insufficient_premium_spark`, where an app can offer a Spark purchase and ask
   *   again) the server's next queue update decides whether the offer stays.
   * - `unknown` (`timeout`, `not_found`, `session_changed`, `unrecognized_reply`):
   *   the server may have switched and charged the project. Treat the payment as
   *   possibly made. Asking again is safe and never charges twice: it answers
   *   `switched` if the earlier request switched, a refusal if it costs nothing,
   *   or `unknown` again (including `not_found` once the creation has finished).
   *   While it stays unknown, check the member's Spark history or the creation's
   *   result rather than assuming either way.
   *
   * A repeated call while one is pending shares its result. If the connection
   * drops while the request is pending, the SDK sends it once more after
   * reconnecting, because the server replies only on the socket that asked.
   * `timeoutMs` (default 45 s) counts from when the request is sent, and restarts
   * after that one re-send.
   */
  async switchToPremiumSpark(
    projectId: string,
    options: { timeoutMs?: number } = {}
  ): Promise<PayAsYouGoSwitchResult> {
    const key = projectId.toUpperCase();
    const existing = this.payAsYouGoSwitchRequests.get(key);
    if (existing) return existing.promise;
    const requested = options.timeoutMs;
    const timeoutMs =
      typeof requested === 'number' && Number.isFinite(requested) && requested > 0
        ? requested
        : PAY_AS_YOU_GO_SWITCH_TIMEOUT_MS;
    const pending = this.startPremiumSparkSwitch(projectId, timeoutMs);
    this.payAsYouGoSwitchRequests.set(key, pending);
    try {
      return await pending.promise;
    } finally {
      if (this.payAsYouGoSwitchRequests.get(key) === pending)
        this.payAsYouGoSwitchRequests.delete(key);
    }
  }

  private startPremiumSparkSwitch(projectId: string, timeoutMs: number): PendingPremiumSparkSwitch {
    const upperId = projectId.toUpperCase();
    let resolveOutcome!: (result: PayAsYouGoSwitchResult) => void;
    const outcome = new Promise<PayAsYouGoSwitchResult>((resolve) => {
      resolveOutcome = resolve;
    });
    let settled = false;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let removeConnectedListener = () => {};
    const removeReplyListener = this.client.socket.on(
      'projectPaymentSwitch',
      (data: SocketEventMap['projectPaymentSwitch']) => {
        if (String(data?.jobID || '').toUpperCase() !== upperId) return;
        finish(normalizePayAsYouGoSwitchResult(projectId, data));
      }
    );
    const finish = (result: PayAsYouGoSwitchResult) => {
      if (settled) return;
      settled = true;
      removeReplyListener();
      removeConnectedListener();
      if (timeout) clearTimeout(timeout);
      resolveOutcome(result);
    };
    const armTimer = () => {
      if (settled) return;
      if (timeout) clearTimeout(timeout);
      timeout = setTimeout(
        () =>
          finish({
            projectId,
            status: 'unknown',
            reason: 'timeout',
            message: 'No reply arrived, so the payment state is unknown. Asking again is safe.'
          }),
        timeoutMs
      );
      timeout.unref?.();
    };
    // Resolves false only when the request certainly never left this client.
    const send = async () => {
      try {
        await this.client.socket.send('switchProjectToPremiumSpark', { projectId });
        return true;
      } catch (error) {
        return error instanceof MessageDeliveryUncertainError;
      }
    };
    void (async () => {
      const delivered = await send();
      if (settled) return;
      if (!delivered) {
        finish({ projectId, status: 'refused', reason: 'not_sent' });
        return;
      }
      const sentGeneration = this._transportGeneration;
      // The server replies only on the socket that asked: after a reconnect,
      // ask once more from the new socket. Repeats never charge twice.
      removeConnectedListener = this.client.on('connected', () => {
        if (settled || this._transportGeneration === sentGeneration) return;
        removeConnectedListener();
        if (timeout) clearTimeout(timeout);
        void send().then(armTimer);
      });
      armTimer();
    })();
    const promise = outcome.then((result) => {
      // Clear the offer only when the outcome ends it for good; the server's next
      // projectQueue update decides every other case.
      const clearsOffer =
        result.status === 'switched' ||
        (result.status === 'refused' && PAY_AS_YOU_GO_REFUSALS_CLEARING_OFFER.has(result.reason));
      if (clearsOffer) {
        const project = this.projects.find((item) => item.id.toUpperCase() === upperId);
        if (project?._setPayAsYouGo(null)) this._emitQueueChanged(project);
      }
      return result;
    });
    return { projectId, promise, settle: finish };
  }

  /**
   * Cancel a project by id after the server confirms that cancellation succeeded.
   *
   * Paid external providers may reject cancellation after work starts. In that case this method
   * rejects and keeps the tracked project active so callers do not hide work that is still running.
   * @param projectId
   **/
  async cancel(projectId: string) {
    const existing = this.cancellationRequests.get(projectId);
    if (existing) {
      await existing;
      return;
    }

    const cancellation = this.cancelOnce(projectId);
    this.cancellationRequests.set(projectId, cancellation);
    try {
      await cancellation;
    } finally {
      if (this.cancellationRequests.get(projectId) === cancellation) {
        this.cancellationRequests.delete(projectId);
      }
    }
  }

  private async cancelOnce(projectId: string) {
    const project = this.projects.find((p) => p.id === projectId);
    if (project?.finished) {
      return;
    }

    let removeConfirmationListener = () => {};
    let confirmationTimeout: ReturnType<typeof setTimeout> | undefined;
    const confirmation = new Promise<void>((resolve, reject) => {
      removeConfirmationListener = this.client.socket.on(
        'artistCancelConfirmation',
        (data: ArtistCancelConfirmation) => {
          if (data.jobID !== projectId) return;
          if (data.didCancel) {
            resolve();
            return;
          }
          reject(
            new Error(
              data.error_message ||
                'Cancellation could not be confirmed. The job is still running; please try again.'
            )
          );
        }
      );
      confirmationTimeout = setTimeout(() => {
        reject(
          new Error(
            'Cancellation could not be confirmed. The job is still running; please try again.'
          )
        );
      }, CANCELLATION_CONFIRMATION_TIMEOUT);
      confirmationTimeout.unref?.();
    });

    try {
      await Promise.all([
        this.client.socket.send('jobError', {
          jobID: projectId,
          error: 'artistCanceled',
          error_message: 'artistCanceled',
          isFromWorker: false
        }),
        confirmation
      ]);
    } finally {
      removeConfirmationListener();
      if (confirmationTimeout) clearTimeout(confirmationTimeout);
    }

    if (!project) {
      return;
    }
    // Remove project from the list to stop tracking it
    this.projects = this.projects.filter((p) => p.id !== projectId);
    // Cancel all jobs in the project
    project.jobs.forEach((job) => {
      if (!job.finished) {
        job._update({ status: 'canceled' });
      }
    });
    // If project is still in processing, mark it as canceled
    if (!project.finished) {
      project._update({ status: 'canceled' });
    }
  }

  /**
   * Notify the socket server to cancel a project this client has timed out waiting for.
   * This preserves the local timeout failure state while still using the normal artist
   * cancellation protocol so the server aborts worker/vendor-side work.
   * @internal
   */
  async _notifyProjectTimedOut(projectId: string) {
    await this.client.socket.send('jobError', {
      jobID: projectId,
      error: 'artistCanceled',
      error_message: 'artistCanceled',
      isFromWorker: false
    });
  }

  private async uploadGuideImage(projectId: string, file: File | Buffer | Blob) {
    const imageId = getUUID();
    const assertSession =
      this._preparingSessions.get(projectId) ?? captureRequestSession(this.client.auth);
    assertSession();
    await assertImageUploadBody(file, 'Guide image');
    const contentType = getFileContentType(file);
    if (await this._bindSavedUpload(file, contentType, { projectId, type: 'startingImage' }))
      return imageId;
    assertSession();
    const uploadParams = {
      imageId,
      jobId: projectId,
      type: 'startingImage' as const,
      contentType
    };
    const presignedUrl = await this.uploadUrl(uploadParams);
    const headers: Record<string, string> = {};
    if (contentType) headers['Content-Type'] = contentType;
    assertSession();
    const res = await this._putPresignedUpload(
      presignedUrl,
      await this._uploadBody(projectId, file, contentType),
      headers,
      () => this.uploadUrl({ ...uploadParams, store: 's3' }),
      assertSession
    );
    assertSession();
    if (!res.ok) {
      throw new ApiError(res.status, {
        status: 'error',
        errorCode: 0,
        message: 'Failed to upload guide image'
      });
    }
    return imageId;
  }

  private async uploadCNImage(projectId: string, file: File | Buffer | Blob) {
    const imageId = getUUID();
    const assertSession =
      this._preparingSessions.get(projectId) ?? captureRequestSession(this.client.auth);
    assertSession();
    await assertImageUploadBody(file, 'ControlNet image');
    const contentType = getFileContentType(file);
    if (await this._bindSavedUpload(file, contentType, { projectId, type: 'cnImage' }))
      return imageId;
    assertSession();
    const uploadParams = {
      imageId,
      jobId: projectId,
      type: 'cnImage' as const,
      contentType
    };
    const presignedUrl = await this.uploadUrl(uploadParams);
    const headers: Record<string, string> = {};
    if (contentType) headers['Content-Type'] = contentType;
    assertSession();
    const res = await this._putPresignedUpload(
      presignedUrl,
      await this._uploadBody(projectId, file, contentType),
      headers,
      () => this.uploadUrl({ ...uploadParams, store: 's3' }),
      assertSession
    );
    assertSession();
    if (!res.ok) {
      throw new ApiError(res.status, {
        status: 'error',
        errorCode: 0,
        message: 'Failed to upload ControlNet image'
      });
    }
    return imageId;
  }

  private async uploadContextImage(
    projectId: string,
    index: ContextImageIndex,
    file: File | Buffer | Blob
  ) {
    const imageId = getUUID();
    const imageIndex = (index + 1) as
      | 1
      | 2
      | 3
      | 4
      | 5
      | 6
      | 7
      | 8
      | 9
      | 10
      | 11
      | 12
      | 13
      | 14
      | 15
      | 16;
    const assertSession =
      this._preparingSessions.get(projectId) ?? captureRequestSession(this.client.auth);
    assertSession();
    await assertImageUploadBody(file, `Context image ${imageIndex}`);
    const contentType = getFileContentType(file);
    if (
      await this._bindSavedUpload(file, contentType, {
        projectId,
        type: `contextImage${imageIndex}`
      })
    )
      return imageId;
    assertSession();
    const uploadParams = {
      imageId,
      jobId: projectId,
      type: `contextImage${imageIndex}` as const,
      contentType
    };
    const presignedUrl = await this.uploadUrl(uploadParams);
    const body = await this._uploadBody(projectId, file, contentType);
    const headers: Record<string, string> = {};
    if (contentType) headers['Content-Type'] = contentType;
    assertSession();
    const res = await this._putPresignedUpload(
      presignedUrl,
      body,
      headers,
      () => this.uploadUrl({ ...uploadParams, store: 's3' }),
      assertSession
    );
    assertSession();
    if (!res.ok) {
      throw new ApiError(res.status, {
        status: 'error',
        errorCode: 0,
        message: `Failed to upload context image ${index}`
      });
    }
    return imageId;
  }

  /**
   * Upload one MiniMax H3 intermediate keyframe image to its `keyframeImage<slot>`
   * slot.
   * @internal
   */
  private async uploadKeyframeImage(
    projectId: string,
    slot: KeyframeImageSlot,
    file: File | Buffer | Blob
  ) {
    const imageId = getUUID();
    const type = `keyframeImage${slot}` as const;
    const assertSession =
      this._preparingSessions.get(projectId) ?? captureRequestSession(this.client.auth);
    assertSession();
    await assertImageUploadBody(file, `Keyframe image ${slot}`);
    const contentType = getFileContentType(file);
    if (await this._bindSavedUpload(file, contentType, { projectId, type })) return imageId;
    assertSession();
    const uploadParams = { imageId, jobId: projectId, type, contentType };
    const presignedUrl = await this.uploadUrl(uploadParams);
    const headers: Record<string, string> = {};
    if (contentType) headers['Content-Type'] = contentType;
    assertSession();
    const res = await this._putPresignedUpload(
      presignedUrl,
      await this._uploadBody(projectId, file, contentType),
      headers,
      () => this.uploadUrl({ ...uploadParams, store: 's3' }),
      assertSession
    );
    assertSession();
    if (!res.ok) {
      throw new ApiError(res.status, {
        status: 'error',
        errorCode: 0,
        message: `Failed to upload keyframe image ${slot}`
      });
    }
    return imageId;
  }

  // ============================================
  // VIDEO WORKFLOW UPLOADS (WAN 2.2)
  // ============================================

  /**
   * Upload reference image for WAN video workflows
   * @internal
   */
  private async uploadReferenceImage(projectId: string, file: File | Buffer | Blob) {
    const imageId = getUUID();
    const assertSession =
      this._preparingSessions.get(projectId) ?? captureRequestSession(this.client.auth);
    assertSession();
    await assertImageUploadBody(file, 'Reference image');
    const contentType = getFileContentType(file);
    if (await this._bindSavedUpload(file, contentType, { projectId, type: 'referenceImage' }))
      return imageId;
    assertSession();
    const uploadParams = {
      imageId,
      jobId: projectId,
      type: 'referenceImage' as const,
      contentType
    };
    const presignedUrl = await this.uploadUrl(uploadParams);
    const headers: Record<string, string> = {};
    if (contentType) headers['Content-Type'] = contentType;
    assertSession();
    const res = await this._putPresignedUpload(
      presignedUrl,
      await this._uploadBody(projectId, file, contentType),
      headers,
      () => this.uploadUrl({ ...uploadParams, store: 's3' }),
      assertSession
    );
    assertSession();
    if (!res.ok) {
      throw new ApiError(res.status, {
        status: 'error',
        errorCode: 0,
        message: 'Failed to upload reference image'
      });
    }
    return imageId;
  }

  /**
   * Upload reference mask IMAGE for distilled LTX 2.5 or LTX 2.3 v2v inpaint/outpaint workflows
   * @internal
   */
  private async uploadReferenceMask(projectId: string, file: File | Buffer | Blob) {
    const imageId = getUUID();
    const assertSession =
      this._preparingSessions.get(projectId) ?? captureRequestSession(this.client.auth);
    assertSession();
    await assertImageUploadBody(file, 'Reference mask');
    const contentType = getFileContentType(file);
    if (await this._bindSavedUpload(file, contentType, { projectId, type: 'referenceMask' }))
      return imageId;
    assertSession();
    const uploadParams = {
      imageId,
      jobId: projectId,
      type: 'referenceMask' as const,
      contentType
    };
    const presignedUrl = await this.uploadUrl(uploadParams);
    const headers: Record<string, string> = {};
    if (contentType) headers['Content-Type'] = contentType;
    assertSession();
    const res = await this._putPresignedUpload(
      presignedUrl,
      await this._uploadBody(projectId, file, contentType),
      headers,
      () => this.uploadUrl({ ...uploadParams, store: 's3' }),
      assertSession
    );
    assertSession();
    if (!res.ok) {
      throw new ApiError(res.status, {
        status: 'error',
        errorCode: 0,
        message: 'Failed to upload reference mask'
      });
    }
    return imageId;
  }

  /**
   * Upload reference image end for i2v interpolation
   * @internal
   */
  private async uploadReferenceImageEnd(projectId: string, file: File | Buffer | Blob) {
    const imageId = getUUID();
    const assertSession =
      this._preparingSessions.get(projectId) ?? captureRequestSession(this.client.auth);
    assertSession();
    await assertImageUploadBody(file, 'End reference image');
    const contentType = getFileContentType(file);
    if (await this._bindSavedUpload(file, contentType, { projectId, type: 'referenceImageEnd' }))
      return imageId;
    assertSession();
    const uploadParams = {
      imageId,
      jobId: projectId,
      type: 'referenceImageEnd' as const,
      contentType
    };
    const presignedUrl = await this.uploadUrl(uploadParams);
    const headers: Record<string, string> = {};
    if (contentType) headers['Content-Type'] = contentType;
    assertSession();
    const res = await this._putPresignedUpload(
      presignedUrl,
      await this._uploadBody(projectId, file, contentType),
      headers,
      () => this.uploadUrl({ ...uploadParams, store: 's3' }),
      assertSession
    );
    assertSession();
    if (!res.ok) {
      throw new ApiError(res.status, {
        status: 'error',
        errorCode: 0,
        message: 'Failed to upload reference image end'
      });
    }
    return imageId;
  }

  /**
   * Upload reference audio for s2v/ia2v/a2v workflows and ID-LoRA identity audio.
   * Shared S3 path — referenceAudio and referenceAudioIdentity are mutually exclusive by workflow type.
   * Supported formats: mp3, m4a, wav
   * @internal
   */
  private async uploadReferenceAudio(projectId: string, file: File | Buffer | Blob, id?: string) {
    const assertSession =
      this._preparingSessions.get(projectId) ?? captureRequestSession(this.client.auth);
    assertSession();
    const contentType = getFileContentType(file, 'audio');
    if (await this._bindSavedUpload(file, contentType, { projectId, type: 'referenceAudio', id }))
      return;
    assertSession();
    const uploadParams = {
      jobId: projectId,
      type: 'referenceAudio' as const,
      id,
      contentType
    };
    const presignedUrl = await this.mediaUploadUrl(uploadParams);
    const headers: Record<string, string> = {};
    if (contentType) {
      headers['Content-Type'] = contentType;
    }
    assertSession();
    const res = await this._putPresignedUpload(
      presignedUrl,
      await this._uploadBody(projectId, file, contentType),
      headers,
      () => this.mediaUploadUrl({ ...uploadParams, store: 's3' }),
      assertSession
    );
    assertSession();
    if (!res.ok) {
      throw new ApiError(res.status, {
        status: 'error',
        errorCode: 0,
        message: 'Failed to upload reference audio'
      });
    }
  }

  /**
   * Upload reference video for animate workflows
   * Supported formats: mp4, mov
   * @internal
   */
  private async uploadReferenceVideo(projectId: string, file: File | Buffer | Blob, id?: string) {
    const assertSession =
      this._preparingSessions.get(projectId) ?? captureRequestSession(this.client.auth);
    assertSession();
    const contentType = getFileContentType(file, 'video');
    if (await this._bindSavedUpload(file, contentType, { projectId, type: 'referenceVideo', id }))
      return;
    assertSession();
    const uploadParams = {
      jobId: projectId,
      type: 'referenceVideo' as const,
      id,
      contentType
    };
    const presignedUrl = await this.mediaUploadUrl(uploadParams);
    const headers: Record<string, string> = {};
    if (contentType) {
      headers['Content-Type'] = contentType;
    }
    assertSession();
    const res = await this._putPresignedUpload(
      presignedUrl,
      await this._uploadBody(projectId, file, contentType),
      headers,
      () => this.mediaUploadUrl({ ...uploadParams, store: 's3' }),
      assertSession
    );
    assertSession();
    if (!res.ok) {
      throw new ApiError(res.status, {
        status: 'error',
        errorCode: 0,
        message: 'Failed to upload reference video'
      });
    }
  }

  /** Plan editable parts from an image. Review the returned list before quoting the image project. */
  async planLayers(params: MingLayerPlanRequest): Promise<{ layers: MingLayerPart[] }> {
    return this.client.rest.post<{ layers: MingLayerPart[] }>('/v1/image/planLayers', {
      ...params
    });
  }

  // ============================================
  // COST ESTIMATION
  // ============================================

  /**
   * Estimate image project cost
   */
  async estimateCost({
    network = 'fast',
    tokenType,
    model,
    imageCount,
    stepCount,
    previewCount,
    cnEnabled,
    startingImageStrength,
    width,
    height,
    sizePreset,
    guidance,
    sampler,
    contextImages,
    gptImageQuality,
    gptImageFrameCount,
    gptImageFrameDurationMs,
    gptImageComplexity,
    outputFormat,
    seedreamLayerDecomposition,
    seedreamLayerSize,
    seedreamLayerMaxImages,
    billingMode,
    priorityMode,
    includeMonthlyFairUse,
    templateVariant,
    mingLayers,
    loraCount,
    loras,
    loraStrengths
  }: EstimateRequest): Promise<CostEstimation> {
    if (model === MING_LAYER_MODEL_ID) {
      validateMingLayerRecipe({
        steps: stepCount,
        guidance,
        sampler,
        outputFormat,
        numberOfMedia: imageCount,
        startingImageStrength
      });
      if (contextImages || cnEnabled)
        throw new Error('Ming Image 0.2 Design-Layer requires exactly one startingImage');
      stepCount = 12;
      previewCount = 0;
    }
    let apiVersion = 2;
    // Ming Image 0.2 Design always runs its fixed recipe, so quote that recipe whatever was
    // passed, and refuse a canvas creation would refuse before anything is requested.
    const isMing = model === MING_IMAGE_DESIGN_MODEL_ID;
    if (isMing) {
      if (
        contextImages !== undefined &&
        (!Number.isInteger(contextImages) || contextImages < 0 || contextImages > 1)
      ) {
        throw new Error('Ming Image 0.2 Design accepts at most 1 non-empty context image.');
      }
      validateMingImageSize({ width, height, sizePreset });
      stepCount = MING_IMAGE_DESIGN_RECIPE.steps;
    }
    if (model === KANDINSKY_IMAGESR2_MODEL_ID) {
      const variant = templateVariant ?? KANDINSKY_IMAGESR2_DEFAULT_VARIANT;
      if (!Object.prototype.hasOwnProperty.call(KANDINSKY_IMAGESR2_VARIANTS, variant)) {
        throw new Error(
          `templateVariant must be one of: ${Object.keys(KANDINSKY_IMAGESR2_VARIANTS).join(', ')}`
        );
      }
      if (width && height)
        validateKandinskyImageSr2Source(variant as KandinskyImageSr2Variant, width, height);
    }
    const modelOptions = await this.getModelOptions(model);
    if (model === MING_LAYER_MODEL_ID) {
      validateMingLayerOptions(
        model,
        mingLayers,
        modelOptions.type === 'image' ? modelOptions.mingLayerCounts : undefined
      );
    }
    if (outputFormat === 'gif' && (!sizePreset || sizePreset === 'custom' || width || height)) {
      const size = resolveGptImageGifSize(width, height, gptImageFrameCount);
      width = size.width;
      height = size.height;
      sizePreset = undefined;
    }
    const pathParams = [
      tokenType || 'spark',
      network,
      model,
      imageCount,
      stepCount,
      previewCount,
      cnEnabled ? 1 : 0,
      startingImageStrength ? 1 - startingImageStrength : 0
    ];
    if (sizePreset) {
      const presets = await this.getSizePresets(network, model);
      const preset = presets.find((p) => p.id === sizePreset);
      if (!preset) {
        throw new Error('Invalid size preset');
      }
      pathParams.push(preset.width, preset.height);
    } else if (width && height) {
      pathParams.push(width, height);
    } else {
      pathParams.push(0, 0);
    }
    if (isMing) {
      apiVersion = 3;
      pathParams.push(
        MING_IMAGE_DESIGN_RECIPE.guidance,
        MING_IMAGE_DESIGN_RECIPE.sampler,
        contextImages || 0
      );
    } else if (model === MING_LAYER_MODEL_ID) {
      apiVersion = 3;
      pathParams.push(2, 'euler', 0);
    } else if (sampler || contextImages !== undefined) {
      apiVersion = 3;
      pathParams.push(guidance || 0);
      pathParams.push(sampler ? validateSampler(sampler, modelOptions)! : '_');
      pathParams.push(contextImages || 0);
    }
    const queryParams = new URLSearchParams();
    if (model === MING_LAYER_MODEL_ID && mingLayers !== undefined) {
      const { bucket, layerCount, mode, layers } = mingLayers;
      queryParams.set(
        'mingLayers',
        JSON.stringify({
          bucket,
          mode,
          layerCount: layerCount ?? layers?.length,
          hasOrderedList: layers !== undefined,
          hasBoxes: layers?.some((part) => part.box !== undefined) ?? false
        })
      );
    }
    if (gptImageQuality) queryParams.set('gptImageQuality', gptImageQuality);
    if (gptImageFrameCount !== undefined)
      queryParams.set('gptImageFrameCount', String(gptImageFrameCount));
    if (gptImageFrameDurationMs !== undefined)
      queryParams.set('gptImageFrameDurationMs', String(gptImageFrameDurationMs));
    if (gptImageComplexity !== undefined) queryParams.set('gptImageComplexity', gptImageComplexity);
    if (outputFormat) queryParams.set('outputFormat', outputFormat);
    if (model === KANDINSKY_IMAGESR2_MODEL_ID && templateVariant)
      queryParams.set('templateVariant', templateVariant);
    if (seedreamLayerDecomposition) queryParams.set('seedreamLayerDecomposition', 'true');
    if (seedreamLayerSize) queryParams.set('seedreamLayerSize', seedreamLayerSize);
    if (seedreamLayerMaxImages !== undefined)
      queryParams.set('seedreamLayerMaxImages', String(seedreamLayerMaxImages));
    if (billingMode) queryParams.set('billingMode', billingMode);
    if (priorityMode !== undefined) queryParams.set('priorityMode', String(priorityMode));
    if (includeMonthlyFairUse === true) queryParams.set('includeMonthlyFairUse', 'true');
    const activeLoraCount = resolveEstimateLoraCount({ loraCount, loras, loraStrengths });
    if (activeLoraCount > 0) queryParams.set('loraCount', String(activeLoraCount));
    const query = queryParams.toString();
    const r = await this.client.socket.get<EstimationResponse>(
      `/api/v${apiVersion}/job/estimate/${pathParams.join('/')}${query ? `?${query}` : ''}`
    );
    return {
      token: r.quote.project.costInToken,
      usd: r.quote.project.costInUSD,
      spark: r.quote.project.costInSpark,
      sogni: r.quote.project.costInSogni,
      estimatedRenderSeconds: r.benchmark?.estimatedRenderTimeSec,
      estimatedTotalSeconds: r.benchmark?.estimatedTotalTimeSec,
      dailyFairUsePct: r.dailyFairUse?.pct,
      ...(r.monthlyFairUse ? { monthlyFairUsePct: r.monthlyFairUse.pct } : {}),
      ...extractLoraPricing(r)
    };
  }

  /**
   * Estimate the cost of `job.enhance(strength)`.
   * @param strength - enhancement strength, as passed to `job.enhance()`
   * @param tokenType
   * @param size - the image's width and height; omitted, the enhancer's default size is quoted
   */
  async estimateEnhancementCost(
    strength: EnhancementStrength,
    tokenType: TokenType = 'spark',
    size?: { width: number; height: number }
  ) {
    return this.estimateCost({
      network: enhancementDefaults.network,
      tokenType,
      model: enhancementDefaults.modelId,
      imageCount: 1,
      stepCount: enhancementDefaults.steps,
      previewCount: 0,
      cnEnabled: false,
      // Guide influence, exactly as job.enhance() submits it: light keeps the most.
      startingImageStrength: 1 - getEnhacementStrength(strength),
      ...(size ? { width: size.width, height: size.height } : {})
    });
  }

  /**
   * Estimates the cost of generating a video based on the provided parameters.
   *
   * @param {VideoEstimateRequest} params - The parameters required for video cost estimation. This includes:
   *   - tokenType: The type of token to be used for generation.
   *   - model: The model to be used for video generation.
   *   - width: The width of the video in pixels.
   *   - height: The height of the video in pixels.
   *   - frames: The total number of frames in the video.
   *   - fps: The frames per second for the video.
   *   - steps: Number of steps.
   *   - hasVideoInput: Whether to price a Seedance estimate with video input.
   *   - referenceImageCount: Number of image references submitted by the estimated job.
   *   - referenceVideoCount: Number of video references submitted by a MiniMax H3 r2v job.
   *   - referenceVideoDurationSeconds: Combined duration of MiniMax H3 r2v video input.
   *   - keyframeCount / keyframes: MiniMax H3 intermediate keyframes (0-8). The first two are
   *     included; each extra keyframe adds 0.75 s of output time on FastH3 and 0.3 s on other tiers.
   *   - sam3VideoPrompt: SAM 3 video selection's prompt; its `objects` count and `memory` mode are
   *     priced. A prompt without them quotes exactly as before.
   *   - seedanceDraft: Seedance 2.5 480p draft, priced like the same 480p job.
   *   - seedanceDraftJobId: Seedance 2.5 finalize of that draft at 1080p, priced by the server from
   *     the draft (duration, aspect ratio, input video); width, height, duration and fps do not change it.
   * @return {Promise<Object>} Returns an object containing the estimated costs for the video in different units:
   *   - token: Cost in tokens.
   *   - usd: Cost in USD.
   *   - spark: Cost in Spark.
   *   - sogni: Cost in Sogni.
   */
  async estimateVideoCost(params: VideoEstimateRequest) {
    rejectRetiredOutputScale(params);
    validateSeedanceDraftFields(params);
    validateSeedanceFlashSize(params.model, params.width, params.height);
    const frames = estimateFrames(params);
    const numberOfMedia = params.numberOfMedia ?? 1;
    const pathParams: Array<string | number> = [
      params.tokenType,
      params.model,
      params.width,
      params.height,
      frames,
      params.fps
    ];
    if (params.steps !== undefined && params.steps !== null) {
      pathParams.push(params.steps);
      pathParams.push(numberOfMedia);
    } else if (numberOfMedia !== 1) {
      pathParams.push(0);
      pathParams.push(numberOfMedia);
    }
    const path = pathParams.map((p) => encodeURIComponent(p)).join('/');
    const query = new URLSearchParams();
    const isPrismEstimate =
      isMinimaxH3PrismModel(params.model) || isMinimaxH3SingularityV3Model(params.model);
    const hasVideoInput =
      params.hasVideoInput === true ||
      (Boolean(params.referenceVideo) && (!isPrismEstimate || params.extendOutput !== undefined)) ||
      (Array.isArray(params.referenceVideoUrls) && params.referenceVideoUrls.length > 0);
    if (params.sourceWidth !== undefined && params.sourceHeight !== undefined) {
      query.set('sourceWidth', String(params.sourceWidth));
      query.set('sourceHeight', String(params.sourceHeight));
    }
    if (hasVideoInput) {
      query.set('hasVideoInput', '1');
    }
    if (
      Number.isFinite(params.referenceImageCount) &&
      (params.referenceImageCount as number) >= 0
    ) {
      query.set('referenceImageCount', String(Math.floor(params.referenceImageCount as number)));
    }
    if (
      Number.isFinite(params.referenceVideoCount) &&
      (params.referenceVideoCount as number) >= 0
    ) {
      query.set('referenceVideoCount', String(Math.floor(params.referenceVideoCount as number)));
    }
    if (
      Number.isFinite(params.referenceVideoDurationSeconds) &&
      (params.referenceVideoDurationSeconds as number) >= 0
    ) {
      query.set(
        'referenceVideoDurationSeconds',
        String(params.referenceVideoDurationSeconds as number)
      );
    }
    const keyframeCount =
      params.keyframeCount ??
      (Array.isArray(params.keyframes) ? params.keyframes.length : undefined);
    if (Number.isFinite(keyframeCount) && (keyframeCount as number) > 0) {
      query.set('keyframeCount', String(Math.floor(keyframeCount as number)));
    }
    // SAM 3 video options that change the price; the server holds them to the
    // limits admission applies to the same prompt.
    const sam3VideoPrompt = params.sam3VideoPrompt;
    if (sam3VideoPrompt && Array.isArray(sam3VideoPrompt.objects)) {
      query.set('sam3ObjectCount', String(sam3VideoPrompt.objects.length));
    }
    if (sam3VideoPrompt?.memory !== undefined) {
      query.set('sam3Memory', String(sam3VideoPrompt.memory));
    }
    // Unpinned, the job renders on the connection's network, so quote that one.
    const network = params.network ?? this._currentNetworkType;
    if (network) query.set('network', network);
    if (params.billingMode) query.set('billingMode', params.billingMode);
    if (params.priorityMode !== undefined) query.set('priorityMode', String(params.priorityMode));
    if (params.includeMonthlyFairUse === true) query.set('includeMonthlyFairUse', 'true');
    if (params.seedanceDraft === true) query.set('seedanceDraft', '1');
    if (params.seedanceDraftJobId !== undefined) {
      query.set('seedanceDraftJobId', params.seedanceDraftJobId);
    }
    if (params.seedanceDraftFinalResolution !== undefined) {
      query.set('seedanceDraftFinalResolution', params.seedanceDraftFinalResolution);
    }
    if (params.referenceTaskType !== undefined) {
      query.set('referenceTaskType', params.referenceTaskType);
    }
    const activeLoraCount = resolveEstimateLoraCount(params);
    if (activeLoraCount > 0) {
      query.set('loraCount', String(activeLoraCount));
    }
    if (params.forecastCache !== undefined) {
      const validatedForecastCache = validateForecastCache(params.forecastCache, params.model);
      if (validatedForecastCache !== undefined) {
        query.set('forecastCache', validatedForecastCache);
      }
    }
    const queryString = query.toString();
    const r = await this.client.socket.get<EstimationResponse>(
      `/api/v1/job-video/estimate/${path}${queryString ? `?${queryString}` : ''}`
    );
    return {
      token: r.quote.project.costInToken,
      usd: r.quote.project.costInUSD,
      spark: r.quote.project.costInSpark,
      sogni: r.quote.project.costInSogni,
      estimatedRenderSeconds: r.benchmark?.estimatedRenderTimeSec,
      estimatedTotalSeconds: r.benchmark?.estimatedTotalTimeSec,
      dailyFairUsePct: r.dailyFairUse?.pct,
      ...(r.monthlyFairUse ? { monthlyFairUsePct: r.monthlyFairUse.pct } : {}),
      ...extractLoraPricing(r)
    };
  }

  /**
   * Estimate the cost of an audio generation job.
   *
   * @param {AudioEstimateRequest} params - The parameters required for audio cost estimation. This includes:
   *   - tokenType: The type of token to be used for generation.
   *   - model: The model to be used for audio generation.
   *   - duration: Duration of the audio in seconds.
   *   - steps: Number of inference steps.
   *   - numberOfMedia: Number of audio tracks to generate.
   *   - characters: Billable characters per speech take. Omit to quote the model's default length.
   * @return {Promise<CostEstimation>} Returns an object containing the estimated costs in different units.
   */
  async estimateAudioCost(params: AudioEstimateRequest): Promise<CostEstimation> {
    const pathParams = [
      params.tokenType,
      params.model,
      params.duration,
      params.steps,
      params.numberOfMedia
    ];
    const path = pathParams.map((p) => encodeURIComponent(p)).join('/');
    const query = new URLSearchParams();
    if (params.activateVoice) query.set('activateVoice', 'true');
    const { characters } = params;
    if (characters !== undefined && Number.isSafeInteger(characters) && characters > 0) {
      query.set('characters', String(characters));
    }
    // Unpinned, the job renders on the connection's network, so quote that one.
    const network = params.network ?? this._currentNetworkType;
    if (network) query.set('network', network);
    if (params.billingMode) query.set('billingMode', params.billingMode);
    if (params.priorityMode !== undefined) query.set('priorityMode', String(params.priorityMode));
    if (params.includeMonthlyFairUse === true) query.set('includeMonthlyFairUse', 'true');
    const queryString = query.toString();
    const r = await this.client.socket.get<EstimationResponse>(
      `/api/v1/job-audio/estimate/${path}${queryString ? `?${queryString}` : ''}`
    );
    return {
      token: r.quote.project.costInToken,
      usd: r.quote.project.costInUSD,
      spark: r.quote.project.costInSpark,
      sogni: r.quote.project.costInSogni,
      estimatedRenderSeconds: r.benchmark?.estimatedRenderTimeSec,
      estimatedTotalSeconds: r.benchmark?.estimatedTotalTimeSec,
      dailyFairUsePct: r.dailyFairUse?.pct,
      ...(r.monthlyFairUse ? { monthlyFairUsePct: r.monthlyFairUse.pct } : {})
    };
  }

  // ============================================
  // URL HELPERS
  // ============================================

  /**
   * Request a presigned upload URL for an image asset (reference image,
   * starting image, ControlNet image, context image, etc.). The caller
   * uploads the image bytes via `PUT` to the returned URL before
   * starting a project or workflow that references the asset.
   *
   * @param {ImageUrlParams} params - Image asset coordinates:
   *   - imageId: Identifier for the asset (e.g. `"media_ref_1"`). The same
   *     id is later used to reference the asset in workflow inputs. It does
   *     not select a storage slot: every role except `'preview'` and
   *     `'complete'` holds one image per `jobId` and `type`, so a second
   *     upload with the same pair replaces the first, whatever its `imageId`.
   *     To send several images in one role, give each its own `jobId`.
   *   - jobId: Caller-generated job/correlation id (e.g.
   *     `"sogni-agent-1735000000-1-abcdef"`). Ties the asset to a
   *     specific request.
   *   - type: Asset role. Supported values include `'referenceImage'`,
   *     `'referenceImageEnd'`, `'startingImage'`, `'cnImage'`,
   *     `'contextImage1'`..`'contextImage16'`, `'keyframeImage1'`..`'keyframeImage8'`
   *     (MiniMax H3 intermediate keyframes), `'preview'`, `'complete'`.
   *   - contentType: Optional MIME type the caller will `PUT` (e.g.
   *     `"image/png"`). Forwarded so the storage layer can pin the
   *     Content-Type on the presigned URL.
   * @return {Promise<string>} Presigned `PUT` URL the caller should
   *   upload the image bytes to. Short-lived; use immediately.
   */
  async uploadUrl(params: ImageUrlParams) {
    this._assertPreparingSession(params.jobId);
    const r = await this.client.rest.get<ApiResponse<{ uploadUrl: string }>>(
      `/v1/image/uploadUrl`,
      params
    );
    this._assertPreparingSession(params.jobId);
    return r.data.uploadUrl;
  }

  /**
   * Request a presigned download URL for a stored image asset.
   *
   * @param {ImageUrlParams} params - Same shape as
   *   {@link ProjectsApi.uploadUrl}; `imageId`, `jobId`, and `type`
   *   must match the values used at upload time.
   * @return {Promise<string>} Presigned `GET` URL for the image.
   *   Throws if the server response does not include a `downloadUrl`.
   */
  async downloadUrl(params: ImageUrlParams) {
    const r = await this.client.rest.get<ApiResponse<{ downloadUrl: string }>>(
      `/v1/image/downloadUrl`,
      params
    );
    if (!r?.data?.downloadUrl) {
      throw new Error(`API returned no downloadUrl: ${JSON.stringify(r)}`);
    }
    return r.data.downloadUrl;
  }

  /**
   * Request a presigned upload URL for an audio or video asset
   * (reference audio, reference video, finished media artifacts, etc.).
   * The caller uploads the media bytes via `PUT` to the returned URL
   * before starting a project or workflow that references the asset.
   *
   * @param {MediaUrlParams} params - Media asset coordinates:
   *   - id: Identifier for the asset (e.g. `"media_ref_1"`). Optional for
   *     some asset roles. For `'referenceAudio'` and `'referenceVideo'`, only
   *     `referenceAudio1`..`referenceAudio3` and
   *     `referenceVideo1`..`referenceVideo3` select their own slot. Any other
   *     id shares the role's one slot per `jobId`, so a second upload there
   *     replaces the first.
   *   - jobId: Caller-generated job/correlation id.
   *   - type: Asset role. Supported values are `'referenceAudio'`,
   *     `'referenceVideo'`, `'preview'`, `'complete'`.
   *   - contentType: Optional MIME type the caller will `PUT`
   *     (e.g. `"audio/mp4"` or `"video/mp4"`).
   * @return {Promise<string>} Presigned `PUT` URL the caller should
   *   upload the media bytes to.
   */
  async mediaUploadUrl(params: MediaUrlParams) {
    const r = await this.client.rest.get<ApiResponse<{ uploadUrl: string }>>(
      `/v1/media/uploadUrl`,
      params
    );
    return r.data.uploadUrl;
  }

  /**
   * Request a presigned download URL for a stored audio or video asset.
   *
   * @param {MediaUrlParams} params - Same shape as
   *   {@link ProjectsApi.mediaUploadUrl}; `id`, `jobId`, and `type`
   *   must match the values used at upload time.
   * @return {Promise<string>} Presigned `GET` URL for the media.
   *   Throws if the server response does not include a `downloadUrl`.
   */
  async mediaDownloadUrl(params: MediaUrlParams) {
    const r = await this.client.rest.get<ApiResponse<{ downloadUrl: string }>>(
      `/v1/media/downloadUrl`,
      params
    );
    if (!r?.data?.downloadUrl) {
      throw new Error(`API returned no downloadUrl: ${JSON.stringify(r)}`);
    }
    return r.data.downloadUrl;
  }

  // ============================================
  // MODEL/PRESET HELPERS
  // ============================================

  /** Quote a translation against the server's saved copy of the source video. */
  async quoteSeedAudioTranslation(referenceVideoUrl: string, modelId = 'seed-audio-1-5') {
    return this.quoteSeedAudio(
      { seedAudioOperation: 'translate', referenceVideoUrls: [referenceVideoUrl] },
      modelId
    );
  }

  /** Quote one project in Spark. A variable operation reserves the maximum billable seconds. */
  async quoteSeedAudio(
    inputs:
      | { seedAudioOperation: 'translate'; referenceVideoUrls: string[] }
      | {
          seedAudioOperation: 'generate' | 'separate';
          maxBilledSeconds: number;
          referenceAudioUrls?: string[];
          referenceVideoUrls?: string[];
          referenceImageUrls?: string[];
        },
    modelId = 'seed-audio-1-5'
  ) {
    return this.client.socket.post<{
      quoteId: string;
      durationMs: number;
      expiresAt: string;
      quote: Pick<EstimationResponse['quote'], 'project' | 'job'>;
    }>(
      '/api/v1/job-audio/quote',
      {
        model: modelId,
        ...inputs,
        tokenType: 'spark',
        numberOfMedia: 1
      },
      { timeoutMs: 190_000 }
    );
  }

  async getSupportedModels(forceRefresh = false) {
    if (
      this._supportedModels.data &&
      !forceRefresh &&
      Date.now() - this._supportedModels.updatedAt.getTime() < MODELS_REFRESH_INTERVAL
    ) {
      return this._supportedModels.data;
    }
    const models = await this.client.socket.get<SupportedModel[]>(`/api/v1/models/list`);
    this._supportedModels = { data: models, updatedAt: new Date() };
    return models;
  }

  private async _getModelTiers(forceRefresh = false) {
    if (
      this._modelTiers.data &&
      !forceRefresh &&
      Date.now() - this._modelTiers.updatedAt.getTime() < MODELS_REFRESH_INTERVAL
    ) {
      return this._modelTiers.data;
    }
    const tiers = await this.client.socket.get<ModelTiersRaw>(`/api/v2/models/tiers`);
    this._modelTiers = { data: tiers, updatedAt: new Date() };
    return tiers;
  }

  /**
   * Get supported size presets for the model and network. Size presets are cached for 10 minutes.
   *
   * @example
   * ```ts
   * const presets = await sogni.projects.getSizePresets('fast', 'flux1-schnell-fp8');
   * console.log(presets);
   * ```
   *
   * @param network - 'fast' or 'relaxed'
   * @param modelId - model id (e.g. 'flux1-schnell-fp8')
   * @param forceRefresh - force refresh cache
   * @returns {Promise<{
   *   label: string;
   *   id: string;
   *   width: number;
   *   height: number;
   *   ratio: string;
   *   aspect: string;
   * }[]>}
   */
  async getSizePresets(network: SupernetType, modelId: string, forceRefresh = false) {
    const key = `${network}-${modelId}`;
    const cached = sizePresetCache.read(key);
    if (cached && !forceRefresh) {
      return cached;
    }
    const data = await this.client.socket.get<SizePreset[]>(
      `/api/v1/size-presets/network/${network}/model/${modelId}`
    );
    sizePresetCache.write(key, data);
    return data;
  }

  /**
   * Retrieves the video asset configuration for a given video model identifier.
   * Validates whether the provided model ID corresponds to a video model. If it does,
   * returns the appropriate video asset configuration based on the workflow type.
   *
   * @example Returned object for a MiniMax H3 image-to-video model:
   * ```json
   * {
   *   "workflowType": "i2v",
   *   "assets": {
   *     "referenceImage": "optional",
   *     "referenceImageEnd": "optional",
   *     "referenceAudio": "forbidden",
   *     "referenceAudioIdentity": "forbidden",
   *     "referenceVideo": "forbidden",
   *     "referenceMask": "forbidden"
   *   }
   * }
   * ```
   * MiniMax H3 requires at least one of `referenceImage` or
   * `referenceImageEnd`; each field is independently optional so callers can
   * request first-frame-only, last-frame-only, or first-and-last-frame input.
   *
   * Requirements are resolved per model, not per workflow type alone: the `r2v`
   * workflow type is shared by HappyHorse, which is image-only, and MiniMax H3
   * (every `r2v` id, such as `minimax-h3-ref2va-fp8_r2v` or
   * `minimax-h3-fastvideo-omni-int8_r2v_turbo`), which also takes reference
   * video and reference audio.
   *
   * This table describes the first upload slot only. MiniMax H3 r2v also uses
   * `contextImages`, `referenceVideos`, and `referenceAudios`; callers should
   * read those fields on `VideoProjectParams` for the multi-reference limits.
   * Every MiniMax H3 id except text-to-video also accepts optional intermediate
   * `keyframes`, which the table does not list: `isMinimaxH3KeyframeModel()`
   * tells which ids take them, and `VideoProjectParams.keyframes` gives the rules.
   *
   * @param {string} modelId - The identifier of the video model to retrieve the configuration for.
   * @return {Object} The video asset configuration object where key is asset field and value is
   * either `required`, `forbidden` or `optional`. Returns `null` if no rules defined for the model.
   * @throws {ApiError} Throws an error if the provided model ID is not a video model.
   */
  async getVideoAssetConfig(modelId: string) {
    if (!this.isVideoModelId(modelId)) {
      throw new ApiError(400, {
        status: 'error',
        errorCode: 0,
        message: `Model ${modelId} is not a video model`
      });
    }
    const workflow = getVideoWorkflowType(modelId);
    if (!workflow) {
      return {
        workflowType: null
      };
    }
    return {
      workflowType: workflow,
      assets: getVideoAssetRequirements(modelId)
    };
  }

  /**
   * Get available models and their worker counts. Normally, you would get list once you connect
   * to the server, but you can also call this method to get the list of available models manually.
   * @param network
   */
  async getAvailableModels(network: SupernetType): Promise<AvailableModel[]> {
    const workersByModelSid = await this.client.socket.get<Record<string, number>>(
      `/api/v1/status/network/${network}/models`
    );
    const supportedModels = await this.getSupportedModels();
    return Object.entries(workersByModelSid).map(([sid, workerCount]) => {
      const SID = Number(sid);
      const model = supportedModels.find((m) => m.SID === SID);
      return {
        id: model?.id || sid,
        name: model?.name || sid.replace(/-/g, ' '),
        workerCount,
        media: model?.media || 'image'
      };
    });
  }

  /**
   * Returns the server-advertised controls for a model. Video options include
   * width and height ranges and the optional total-pixel budget so clients can
   * build selectors from the same constraints enforced by the Supernet.
   *
   * The model list and tier table are cached for 24 hours. Pass
   * `{ forceRefresh: true }` to expire both caches before the lookup.
   * They are read again in the same order as after normal expiry.
   */
  async getModelOptions(
    modelId: string,
    options: { forceRefresh?: boolean } = {}
  ): Promise<ModelOptions> {
    if (options?.forceRefresh === true) {
      this._supportedModels = { ...this._supportedModels, updatedAt: new Date(0) };
      this._modelTiers = { ...this._modelTiers, updatedAt: new Date(0) };
    }
    const models = await this.getSupportedModels();
    const tiers = await this._getModelTiers();
    const model = models.find((m) => m.id === modelId);
    if (!model) {
      throw new Error(`Model ${modelId} not supported`);
    }
    const tier = tiers[model.tier];
    if (!tier) {
      throw new Error(`Unable to find model tier "${model.tier}" please contact support`);
    }
    if (isImageTier(tier)) {
      return mapImageTier(tier);
    }
    if (isVideoTier(tier)) {
      return mapVideoTier(tier);
    }
    if (isComfyImageTier(tier)) {
      const options = mapComfyImageTier(tier);
      if (modelId === MING_LAYER_MODEL_ID) {
        options.mingLayerModes = tier.mingLayerModes ?? [];
        options.mingLayerPlan = tier.mingLayerPlan === true;
      }
      if (
        modelId === MING_LAYER_MODEL_ID &&
        tier.mingLayerPricing?.warmSecondsByBucketAndLayerCount
      ) {
        options.mingLayerCounts = {};
        for (const bucket of [512, 1024] as const) {
          const cells = tier.mingLayerPricing.warmSecondsByBucketAndLayerCount[bucket];
          if (cells)
            options.mingLayerCounts[bucket] = Object.entries(cells)
              .filter(([, seconds]) => Number.isFinite(seconds) && seconds > 0)
              .map(([count]) => Number(count));
        }
      }
      return options;
    }
    if (isAudioTier(tier)) {
      return mapAudioTier(tier);
    }
    throw new Error(`Unsupported model tier "${model.tier}"`);
  }

  /**
   * List the LoRAs available for a model, with the strength contract of each.
   *
   * Pass the result's `loraId` values to {@link ProjectParams.loras}, and use
   * each entry's `ui.min`/`ui.max` and `ui.recommendedMin`/`ui.recommendedMax`
   * to bound the matching {@link ProjectParams.loraStrengths}. Do not assume a
   * 0-1 range: most Krea 2 LoRAs are bipolar sliders where a negative strength
   * applies the inverse effect.
   *
   * The catalog is public, so this works on an unauthenticated client. Results
   * are cached for 5 minutes per filter.
   *
   * @example
   * ```ts
   * const { loras } = await sogni.projects.availableLoras({
   *   modelId: 'krea2_turbo_fp8_scaled'
   * });
   * for (const lora of loras) {
   *   console.log(lora.loraId, lora.ui.min, lora.ui.max, lora.ui.default);
   * }
   * ```
   *
   * @param params.modelId - restrict to the LoRAs this model accepts. An
   *   unrecognized id, or a model with no LoRAs, yields an empty `loras` array.
   * @param params.forceRefresh - bypass the cache
   */
  async availableLoras(params: AvailableLorasParams = {}): Promise<LoraCatalog> {
    if (params.includePersonal) {
      const catalog = await this.availableLoras({ ...params, includePersonal: false });
      const personal = await this.personalLoras.catalog();
      return {
        ...catalog,
        loras: [
          ...catalog.loras,
          ...personal.loras.filter(
            (row) => !params.modelId || row.modelIds.includes(params.modelId)
          )
        ],
        models: [
          ...new Set([...catalog.models, ...deriveLoraCapableModelIds(personal.loras)])
        ].sort()
      };
    }
    const { modelId, forceRefresh } = params;
    const cacheKey = modelId ?? '';
    const cached = loraCatalogCache.read(cacheKey);
    if (cached && !forceRefresh) {
      return cached;
    }
    const res = await this.client.rest.get<ApiResponse<LoraCatalog>>(
      '/v1/loras/comfy',
      modelId ? { modelId } : {}
    );
    const loras = res.data.loras ?? [];
    // The server applies `modelId`, but every row also carries the authoritative
    // `modelIds` it was joined from. Re-applying the predicate here keeps the
    // result correct against an API deployment that predates the query
    // parameter and would otherwise silently return the whole catalog.
    const scoped = modelId ? loras.filter((lora) => lora.modelIds?.includes(modelId)) : loras;
    const catalog: LoraCatalog = {
      lastUpdated: res.data.lastUpdated,
      loras: scoped,
      // Both are catalog-level facts the server advertises so clients need not
      // hard-code them. An API predating them leaves the derived model set
      // (from the rows we did get) and the loader's own documented limits.
      models: res.data.models ?? deriveLoraCapableModelIds(loras),
      constraints: res.data.constraints ?? DEFAULT_LORA_CONSTRAINTS
    };
    loraCatalogCache.write(cacheKey, catalog);
    return catalog;
  }

  /**
   * Look up one LoRA's catalog entry by id, or `undefined` if the catalog does
   * not carry it. Shares the {@link availableLoras} cache.
   *
   * @example
   * ```ts
   * const lora = await sogni.projects.getLora('krea2-warm-light');
   * console.log(lora?.ui.rangeLabels); // { min: 'Cooler & Darker', max: 'Warmer & Golden' }
   * ```
   */
  async getLora(loraId: string): Promise<LoraCatalogEntry | undefined> {
    if (loraId.startsWith('personal-')) {
      const { loras } = await this.personalLoras.catalog();
      return loras.find((row) => row.loraId === loraId);
    }
    const { loras } = await this.availableLoras();
    return loras.find((lora) => lora.loraId === loraId);
  }

  /**
   * Whether a model accepts LoRAs at all — use it to decide whether to offer a
   * LoRA control, instead of hard-coding a model list that goes stale the next
   * time a LoRA ships for a new model. Shares the {@link availableLoras} cache.
   *
   * @example
   * ```ts
   * if (await sogni.projects.supportsLoras(modelId)) {
   *   // render the LoRA picker
   * }
   * ```
   */
  async supportsLoras(modelId: string): Promise<boolean> {
    const { models } = await this.availableLoras();
    return models.includes(modelId);
  }

  /**
   * The limits that apply to every LoRA request: how many stack on one render,
   * and the loader's hard strength bounds. Shares the {@link availableLoras}
   * cache.
   *
   * @example
   * ```ts
   * const { maxPerRequest } = await sogni.projects.loraConstraints();
   * console.log(`Attach up to ${maxPerRequest} LoRAs`);
   * ```
   */
  async loraConstraints(): Promise<LoraConstraints> {
    const { constraints } = await this.availableLoras();
    return constraints;
  }
}

export default ProjectsApi;
