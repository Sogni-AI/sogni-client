'use strict';
const assert = require('node:assert/strict');
const serialize = require('../dist/Projects/createJobRequestMessage.js').default;
const Projects = require('../dist/Projects/index.js').default;
const Job = require('../dist/Projects/Job.js').default;
const { isAudioModel } = require('../dist/Projects/utils/index.js');

async function verify(modelId = 'seed-audio-1-5') {
  const source = 'https://example.com/scene.mp4';
  const options = { type: 'audio', steps: { min: 1, max: 1, default: 1 } };
  const quote = { quoteId: 'quote-1', durationMs: 30000, expiresAt: '2030-01-01T00:00:00Z' };
  const result = await Projects.prototype.quoteSeedAudioTranslation.call(
    {
      quoteSeedAudio: Projects.prototype.quoteSeedAudio,
      client: {
        socket: {
          post: async (path, body, options) => {
            assert.equal(path, '/api/v1/job-audio/quote');
            assert.equal(options.timeoutMs, 190_000);
            assert.deepEqual(body, {
              model: modelId,
              seedAudioOperation: 'translate',
              referenceVideoUrls: [source],
              tokenType: 'spark',
              numberOfMedia: 1
            });
            return quote;
          }
        }
      }
    },
    source,
    ...(modelId.endsWith('uncensored') ? [modelId] : [])
  );
  assert.equal(result, quote);
  for (const [operation, refs] of [
    ['generate', {}],
    ['generate', { referenceVideoUrls: [source] }],
    ['separate', { referenceAudioUrls: ['https://example.com/mix.wav'] }]
  ]) {
    const inputs = { seedAudioOperation: operation, maxBilledSeconds: 30, ...refs };
    await Projects.prototype.quoteSeedAudio.call(
      {
        client: {
          socket: {
            post: async (_path, body) => {
              assert.deepEqual(body, {
                ...inputs,
                model: modelId,
                tokenType: 'spark',
                numberOfMedia: 1
              });
              return quote;
            }
          }
        }
      },
      inputs,
      modelId
    );
  }
  const input = {
    type: 'audio',
    modelId,
    positivePrompt: '',
    seedAudioQuoteId: result.quoteId,
    seedAudioOperation: 'translate',
    seedAudioInclude: ['video_url', 'subtitles.srt'],
    seedAudioDubbing: { targetLanguage: 'es-MX' },
    outputFormat: 'wav'
  };
  const frame = serialize('project', input, options).keyFrames[0];
  for (const field of [
    'seedAudioQuoteId',
    'seedAudioOperation',
    'seedAudioDubbing',
    'seedAudioInclude'
  ])
    assert.deepEqual(frame[field], input[field]);
  assert(isAudioModel(modelId));
  assert.equal(
    serialize('other', { ...input, modelId: 'minimax_music3' }, options).keyFrames[0]
      .seedAudioQuoteId,
    undefined
  );
  const artifact = {
    id: 'target-srt',
    kind: 'subtitle',
    format: 'srt',
    languageRole: 'target',
    sizeBytes: 800
  };
  const job = new Job(
    { id: 'job', projectId: 'project', status: 'completed', seedAudioArtifacts: [artifact] },
    {
      api: {
        mediaDownloadUrl: async (params) => {
          assert.deepEqual(params, {
            jobId: 'project',
            id: 'job',
            type: 'complete',
            artifact: 'seedAudio',
            seedAudioArtifactId: 'target-srt'
          });
          return 'signed-url';
        }
      }
    }
  );
  const reopened = Job.fromRaw(
    { id: 'project', stepCount: 1 },
    {
      imgID: 'job',
      worker: { name: '' },
      status: 'jobCompleted',
      result: { seedAudioArtifacts: [artifact] }
    },
    { api: job._api, project: { params: { modelId } } }
  );
  assert.deepEqual(reopened.seedAudioArtifacts, [artifact]);
  assert.equal(await reopened.getSeedAudioArtifactUrl(artifact.id), 'signed-url');
  assert.equal(await job.getSeedAudioArtifactUrl(artifact.id), 'signed-url');
  await assert.rejects(job.getSeedAudioArtifactUrl('source-jsonl'));
}
Promise.all([verify(), verify('seed-audio-1-5-uncensored')])
  .then(() => console.log('Seed Audio quote, transport and signed job artifact checks passed.'))
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
