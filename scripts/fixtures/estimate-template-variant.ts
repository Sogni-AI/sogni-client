import type { EstimateRequest, SogniClient } from '@sogni-ai/sogni-client';

declare const sdk: SogniClient;
const pixal = {
  model: 'pixal3d_int8_i23d',
  templateVariant: 'i23d-birefnet',
  imageCount: 1,
  stepCount: 1,
  previewCount: 0,
  width: 1024,
  height: 1024
} as const;

const estimate: EstimateRequest = pixal;
sdk.projects.estimateCost(estimate);
sdk.projects.estimateCost(pixal);
