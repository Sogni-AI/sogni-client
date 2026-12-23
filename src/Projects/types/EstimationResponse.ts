export interface EstimationResponse {
  request: Request;
  rate: Rate;
  quote: Quote;
  /** Present only when the server has enough live samples for this exact model/settings combination. */
  benchmark?: Benchmark;
  /**
   * Share of the caller's daily fair-use capacity the project would draw, sent
   * only to a signed-in subscriber whose plan covers the project on Fast.
   */
  dailyFairUse?: { pct: number };
  /** Optional monthly capacity share requested by the caller. */
  monthlyFairUse?: { pct: number };
}

export interface Benchmark {
  estimatedRenderTimeSec: number;
  medianRenderTimeSec: number;
  sampleCount: number;
  confidence: number;
  /** Average current queue wait, when a wait benchmark exists for this model/network. */
  estimatedWaitTimeSec?: number;
  /** estimatedRenderTimeSec + estimatedWaitTimeSec, when both exist. */
  estimatedTotalTimeSec?: number;
}

export interface Quote {
  model: Model;
  job: Job;
  project: Job;
}

export interface Job {
  costInRenderSec: string;
  costInUSD: string;
  costInToken: string;
  costInSpark: string;
  costInSogni: string;
  calculatedStepCount?: number;
}

export interface Model {
  weight: string;
  secPerStep: string;
  secPerPreview: string;
  secForCN: string;
  /** Number of active (non-zero strength) LoRAs factored into this quote; omitted when 0. */
  loraCount?: number;
  /** Decimal multiplier applied for active LoRAs (e.g. '1.1', '1.2'); omitted when 0. */
  loraCostMultiplier?: string;
  /** Total LoRA surcharge percentage (e.g. 10, 20); omitted when 0. */
  loraSurchargePct?: number;
}

export interface Rate {
  costPerBaseHQRenderInUSD: string;
  tokenMarkePriceUSD: string;
  costPerRenderSecUSD: string;
  costPerRenderSecToken: string;
  network: string;
  networkCostMultiplier: string;
}

export interface Request {
  model: string;
  name: string;
  imageCount: number;
  stepCount: number;
  previewCount: number;
  cnEnabled: boolean;
  denoiseStrength: string;
  loraCount?: number;
  time: Date;
}
