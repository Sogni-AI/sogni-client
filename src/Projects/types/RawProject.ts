import type { MingLayerSet } from './index.js';
import { SupernetType } from '../../ApiClient/WebSocketClient/types.js';
import type { ProjectFailure } from '../index.js';
import type { JobProvenance } from './JobProvenance.js';
import type { WaitingReason, JobWaitingReason } from './WaitingReason.js';

export interface RawProject {
  /** Missing on older projects or clients that do not report prompt preparation. */
  promptExpanded?: boolean;
  priorityMode?: boolean;
  waitingReason?: WaitingReason | null;
  jobWaitingReasons?: JobWaitingReason[];
  id: string;
  /** True when the project's input and result media are encrypted. */
  mediaEncrypted?: boolean;
  SID: number;
  artist: Account;
  model: ProjectModel;
  imageCount: number;
  stepCount: number;
  previewCount: number;
  hasGuideImage: boolean;
  denoiseStrength: string;
  costEstimate: CostEstimate;
  costActual: CostActual;
  createTime: number;
  updateTime: number;
  endTime: number;
  status: RawProjectStatus;
  reason: 'allJobsCompleted' | 'artistCanceled';
  failure?: ProjectFailure;
  network: SupernetType;
  txId: string;
  workerJobs: RawJob[];
  completedWorkerJobs: RawJob[];
  /** Undefined on older projects whose BYOL usage was not recorded. */
  byolUsed?: boolean;
  personalLoras?: ProjectLoraSource[];
  reusedAssetCount?: number;
}

/** Immutable public-source snapshot; deleting a library entry does not erase it. */
export interface ProjectLoraSource {
  loraId: string;
  name: string;
  provider: 'huggingface' | 'civitai';
  sourceUrl: string;
  sourceVersion: string;
  sha256: string;
  modelId: string;
  strength?: number;
}

type RawProjectStatus =
  | 'pending'
  | 'authorized'
  | 'active'
  | 'queued'
  | 'assigned'
  | 'progress'
  | 'errored'
  | 'completed'
  | 'cancelled';

export interface Account {
  id?: string;
  clientSID?: number;
  address?: string;
  addressSID?: number;
  name?: string;
  username?: string;
}

export interface RawJob {
  waitingReason?: WaitingReason | null;
  jobIndex?: number;
  id: string;
  SID: string;
  imgID?: string;
  worker: Account;
  createTime: number;
  startTime: number | null;
  updateTime: number;
  endTime: number;
  status: WorkerJobStatus;
  reason: WorkerJobReason;
  performedSteps: number;
  triggeredNSFWFilter: boolean;
  /**
   * A safety signal fired on media that was delivered anyway, because the
   * artist rendered with the Sensitive Content Filter off. Advisory label.
   */
  nsfwDetected?: boolean;
  /** Which signals fired: 'prompt' and/or 'image'. */
  nsfwSources?: string[];
  seedUsed: number;
  costActual: CostActual;
  network: SupernetType;
  txId?: string;
  resultUrl?: string | null;
  resultKey?: string | null;
  lastFrameUrl?: string;
  hasSpeechCaptions?: boolean;
  lastFrameKey?: string;
  outputFormat?: string;
  /** Seedance 2.5: this job is a draft that can be finalized at 1080p. */
  seedanceDraft?: boolean;
  /** Seedance 2.5 draft: ISO 8601 time after which it can no longer be finalized. */
  seedanceDraftExpiresAt?: string;
  /** Seedance 2.5 final: the Sogni job id of the draft it finalized. */
  seedanceDraftJobId?: string;
  seedanceDraftFinalResolution?: '1080p' | '4k';
  result?: JobProvenance &
    Record<string, unknown> & {
      layerSet?: MingLayerSet;
      seedAudioArtifacts?: import('./index.js').SeedAudioArtifact[];
    };
}

export interface CostActual {
  costInSpark?: string;
  costInRenderSec: string;
  costInUSD: string;
  costInToken: string;
  calculatedStepCount?: number;
}

export type WorkerJobReason =
  | 'artistCanceled'
  | 'artistDisconnected'
  | 'genfailure'
  | 'imgUploadFailure'
  | 'jobCompleted'
  | 'jobTimedOut'
  | 'workerDisconnected'
  | 'workerReconnected';

export type WorkerJobStatus =
  | 'created'
  | 'queued'
  | 'assigned'
  | 'initiatingModel'
  | 'jobStarted'
  | 'jobProgress'
  | 'jobCompleted'
  | 'jobError';

export interface CostEstimate {
  rate: Rate;
  quote: Quote;
}

export interface Quote {
  model: QuoteModel;
  job: CostActual;
  project: CostActual;
}

export interface QuoteModel {
  weight: string;
  secPerStep: string;
  secPerPreview: string;
  secForCN: string;
}

export interface Rate {
  costPerBaseHQRenderInUSD: string;
  tokenMarkePriceUSD: string;
  costPerRenderSecUSD: string;
  costPerRenderSecToken: string;
  network: SupernetType;
  networkCostMultiplier: string;
}

export interface ProjectModel {
  id: string;
  SID: number;
  name: string;
}
