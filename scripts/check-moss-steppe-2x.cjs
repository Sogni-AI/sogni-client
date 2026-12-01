const assert = require('node:assert/strict');
const createJobRequestMessage = require('../dist/Projects/createJobRequestMessage.js').default;
const { isComfyModel, getMaxContextImages } = require('../dist/lib/validation.js');
const { MOSS_IMAGE_STEPPE_2X_MODEL_ID } = require('../dist/index.js');

// MOSS Steppe 2x: separate opt-in id, delivered sizes 1024/2048 only, no rope scales.
const steppeId = 'moss_image_sft_int8_convrot_steppe_2x';
assert.equal(MOSS_IMAGE_STEPPE_2X_MODEL_ID, steppeId);
assert.equal(isComfyModel(steppeId), true);
assert.equal(getMaxContextImages(steppeId), 0);
const base = {
  type: 'image', modelId: steppeId, numberOfMedia: 1, positivePrompt: 'a lighthouse', negativePrompt: '',
  width: 1024, height: 1024, sizePreset: 'custom', steps: 50, guidance: 3, sampler: 'euler',
  scheduler: 'sgm_uniform', disableNSFWFilter: true
};
const options = {
  type: 'image', steps: { min: 50, max: 50, step: 1, default: 50 },
  guidance: { min: 3, max: 3, step: 0.1, default: 3 },
  sampler: { allowed: ['euler'], default: 'euler' },
  scheduler: { allowed: ['sgm_uniform'], default: 'sgm_uniform' }
};
for (const size of [1024, 2048]) {
  const req = createJobRequestMessage('steppe', { ...base, width: size, height: size,
    loras: ['moss-canon-ultrareal'], loraStrengths: [0.7] }, options);
  assert.equal(req.keyFrames[0].width, size);
  assert.equal(req.keyFrames[0].height, size);
  assert.deepEqual(req.keyFrames[0].loras, ['moss-canon-ultrareal']);
}
for (const [width, height] of [[512, 512], [1536, 1536], [1024, 2048], [2048, 1024]]) {
  assert.throws(() => createJobRequestMessage('s', { ...base, width, height }, options), /delivers 1024x1024 or 2048x2048/);
}
assert.throws(() => createJobRequestMessage('s', { ...base, mossRopeScaleX: 2 }, options), /only supported by MOSS-Image/);
assert.throws(() => createJobRequestMessage('s', { ...base, contextImages: ['x'] }, options), /does not accept guide or reference images/);
// Existing MOSS ids keep their free 512-2048 sizes and rope scales.
const moss = { ...base, modelId: 'moss_image_sft_int8_convrot', width: 1536, height: 1536 };
assert.equal(createJobRequestMessage('m', moss, options).keyFrames[0].width, 1536);
assert.equal(createJobRequestMessage('m', { ...moss, mossRopeScaleX: 2 }, options).keyFrames[0].mossRopeScaleX, 2);
console.log('moss steppe 2x checks passed');
