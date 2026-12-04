import type { ImageProjectParams, MingLayerOptions } from '../types/index.js';

export const MING_LAYER_MODEL_ID = 'ming_image_02_design_layer_int8_convrot';

export function validateMingLayerOptions(
  model: string,
  options?: MingLayerOptions,
  qualifiedCounts?: Partial<Record<512 | 1024, number[]>>
) {
  if (model !== MING_LAYER_MODEL_ID || options === undefined) return;
  if (
    !options ||
    typeof options !== 'object' ||
    Array.isArray(options) ||
    Object.keys(options).some((key) => !['mode', 'bucket', 'layerCount', 'layers'].includes(key))
  ) {
    throw new Error('Invalid mingLayers options');
  }
  const { mode = 'general', bucket, layers } = options;
  if (!['general', 'rigging', 'boxes'].includes(mode))
    throw new Error('mingLayers.mode must be general, rigging or boxes');
  if (bucket !== undefined && bucket !== 512 && bucket !== 1024)
    throw new Error('mingLayers.bucket must be 512 or 1024');
  if (layers !== undefined && (!Array.isArray(layers) || !layers.length)) {
    throw new Error('mingLayers.layers must be a nonempty ordered list');
  }
  if (mode !== 'general' && !layers)
    throw new Error(`mingLayers ${mode} mode requires an ordered layer list`);
  const { layerCount = layers?.length ?? 6 } = options;
  if (
    !Number.isSafeInteger(layerCount) ||
    layerCount < 1 ||
    (layers && layers.length !== layerCount)
  ) {
    throw new Error('mingLayers.layerCount must be a positive integer matching the ordered list');
  }
  if (!layers && layerCount > 6)
    throw new Error('Count-only requests support up to 6 layers. Supply an ordered list for more.');
  if (layerCount < 3 || layerCount > 8)
    throw new Error('Ming Image 0.2 Design-Layer supports 3 to 8 layers');
  // An omitted bucket selects the server's current default. Older tier responses
  // can also omit the capability; in both cases the server validates availability.
  if (bucket !== undefined && qualifiedCounts && !qualifiedCounts[bucket]?.includes(layerCount)) {
    throw new Error(
      `Ming Image 0.2 Design-Layer has no qualified price for bucket ${bucket} with ${layerCount} layers`
    );
  }
  for (const [index, part] of (layers ?? []).entries()) {
    if (
      !part ||
      typeof part !== 'object' ||
      Array.isArray(part) ||
      Object.keys(part).some((key) => !['description', 'name', 'box'].includes(key)) ||
      typeof part.description !== 'string' ||
      !part.description.trim() ||
      (part.name !== undefined && typeof part.name !== 'string')
    ) {
      throw new Error(`Invalid description or name for layer ${index + 1}`);
    }
    if (
      part.name !== undefined &&
      new TextEncoder().encode(JSON.stringify(part.name)).length > 1024
    )
      throw new Error(`Name for layer ${index + 1} exceeds 1024 encoded bytes`);
    const box = part.box;
    if (box !== undefined) {
      if (
        mode !== 'boxes' ||
        !Array.isArray(box) ||
        box.length !== 4 ||
        !Array.from(box).every((v) => Number.isInteger(v) && v >= 0 && v <= 999) ||
        box[0] >= box[2] ||
        box[1] >= box[3]
      )
        throw new Error(`Invalid xyxy box for layer ${index + 1}`);
    } else if (mode === 'boxes' && index < layerCount - 1) {
      throw new Error(`Missing foreground box for layer ${index + 1}`);
    }
  }
}

export function validateMingLayerRecipe(
  params: Pick<
    ImageProjectParams,
    | 'steps'
    | 'guidance'
    | 'startingImageStrength'
    | 'outputFormat'
    | 'numberOfMedia'
    | 'sampler'
    | 'scheduler'
  >
) {
  if (params.outputFormat !== undefined && params.outputFormat !== 'png') {
    throw new Error('Ming Image 0.2 Design-Layer outputs transparent PNG layers');
  }
  if ((params.numberOfMedia ?? 1) !== 1)
    throw new Error('Ming Image 0.2 Design-Layer requires one output job');
  if (params.steps !== undefined && params.steps !== 12)
    throw new Error('Ming Image 0.2 Design-Layer uses 12 steps');
  if (params.guidance !== undefined && params.guidance !== 2)
    throw new Error('Ming Image 0.2 Design-Layer uses guidance 2');
  if (params.sampler !== undefined && params.sampler !== 'euler')
    throw new Error('Ming Image 0.2 Design-Layer uses the euler sampler');
  if (params.scheduler !== undefined && params.scheduler !== 'simple')
    throw new Error('Ming Image 0.2 Design-Layer uses the simple scheduler');
  if (params.startingImageStrength !== undefined)
    throw new Error('Ming Image 0.2 Design-Layer does not take starting image strength');
}
