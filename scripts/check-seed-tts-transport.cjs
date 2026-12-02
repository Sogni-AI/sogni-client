'use strict';
const assert = require('node:assert/strict');
const serialize = require('../dist/Projects/createJobRequestMessage.js').default;
const options = { type: 'audio', steps: { min: 1, max: 1, default: 1 } };
const params = { type: 'audio', modelId: 'seed-tts-3-0', positivePrompt: '  [whispering] Nine. 🚢  ',
  speaker: 'multi_female_stokie_v3_uranus_bigtts', language: 'en', instruct: 'Reassure the passenger.',
  outputFormat: 'wav', speechDelivery: { speed: 0.95, volume: 1.1, pitch: -2 } };
const payload = serialize('speech-wire', params, options);
const frame = payload.keyFrames[0];
for (const field of ['positivePrompt', 'speaker', 'language', 'instruct', 'speechDelivery']) {
  assert.deepEqual(frame[field], params[field], field);
}
assert.equal(payload.outputFormat, 'wav');
assert.equal(Object.hasOwn(serialize('existing-speech', {
  type: 'audio', modelId: 'qwen3_tts_1.7b_custom_voice_bf16', positivePrompt: 'Nine.'
}, options).keyFrames[0], 'speechDelivery'), false);
console.log('Speech project transport passed for Seed and Qwen.');
