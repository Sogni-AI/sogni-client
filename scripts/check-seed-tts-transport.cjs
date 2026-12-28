'use strict';
const assert = require('node:assert/strict');
const serialize = require('../dist/Projects/createJobRequestMessage.js').default;
const Job = require('../dist/Projects/Job.js').default;
const options = { type: 'audio', steps: { min: 1, max: 1, default: 1 } };
const params = { type: 'audio', modelId: 'seed-tts-3-0', positivePrompt: '  [whispering] Nine. 🚢  ',
  speaker: 'multi_female_stokie_v3_uranus_bigtts', language: 'en', instruct: 'Reassure the passenger.',
  outputFormat: 'wav', speechOptions: { sampleRate: 44100, trailingSilenceMs: 250 },
  speechCaptions: true, speechDelivery: { speed: 0.95, volume: 1.1, pitch: -2 } };
const payload = serialize('speech-wire', params, options);
const frame = payload.keyFrames[0];
for (const field of ['positivePrompt', 'speaker', 'language', 'instruct', 'speechDelivery', 'speechCaptions', 'speechOptions']) {
  assert.deepEqual(frame[field], params[field], field);
}
assert.equal(payload.outputFormat, 'wav');
assert.equal(Object.hasOwn(serialize('existing-speech', {
  type: 'audio', modelId: 'qwen3_tts_1.7b_custom_voice_bf16', positivePrompt: 'Nine.'
}, options).keyFrames[0], 'speechDelivery'), false);
async function checkLibrary() {
  const SeedSpeech = require('../dist/Projects/SeedSpeech.js').default;
  const calls = [];
  const rest = Object.fromEntries(['get', 'post', 'delete'].map(method => [method, async (...args) => {
    calls.push([method, ...args]); return { data: { revision: 2 } };
  }]));
  const library = new SeedSpeech(rest);
  const recording = { name: 'Narrator', audio: 'AQI=', format: 'wav', language: 1, rightsConfirmed: true };
  await library.enroll('voice', recording);
  await library.rename('voice', 'Renamed');
  await library.voice('voice');
  await library.voices('cursor');
  assert.deepEqual(await library.saveDictionary(['omg/oh my god'], 1), { revision: 2 });
  await library.dictionary();
  await library.remove('voice');
  assert.deepEqual(calls, [
    ['post','/v1/seed-speech/voices/voice',recording], ['post','/v1/seed-speech/voices/voice/name',{name:'Renamed'}],
    ['get','/v1/seed-speech/voices/voice'], ['get','/v1/seed-speech/voices',{after:'cursor'}],
    ['post','/v1/seed-speech/dictionary',{tone:['omg/oh my god'],revision:1}], ['get','/v1/seed-speech/dictionary'],
    ['delete','/v1/seed-speech/voices/voice']
  ]);
  const speechOptions = {
    privateVoiceId: 'voice',
    activateVoice: true,
    similarityBoost: true,
    sessionId: 'chapter-1-session',
    dictionaryRevision: 2,
    streamPlayback: true
  };
  assert.deepEqual(serialize('private', { ...params, speaker: undefined, speechOptions }, options).keyFrames[0].speechOptions, speechOptions);
}
async function checkReopenedTake() {
  const calls = [];
  const api = { mediaDownloadUrl: async request => {
    calls.push(request);
    return 'https://storage.example/' + request.artifact;
  } };
  const job = Job.fromRaw({ id: 'speech-project', stepCount: 1 }, {
    imgID: 'take', worker: { name: 'Seed TTS' }, result: { hasSpeechCaptions: true }
  }, { api, project: { params }, logger: {} });
  assert.equal(job.hasSpeechCaptions, true);
  assert.equal(await job.getSpeechCaptionsUrl('srt'), 'https://storage.example/speechCaptionsSrt');
  assert.equal(await job.getSpeechCaptionsUrl('json'), 'https://storage.example/speechCaptionsJson');
  assert.deepEqual(calls, ['speechCaptionsSrt', 'speechCaptionsJson'].map(artifact => ({
    jobId: 'speech-project', id: 'take', type: 'complete', artifact
  })));
}
Promise.all([checkLibrary(), checkReopenedTake()]).then(() => console.log('Speech project transport and reopened captions passed.'))
  .catch(error => { console.error(error); process.exitCode = 1; });
