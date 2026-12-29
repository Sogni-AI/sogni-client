const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const repoRoot = path.resolve(__dirname, '..');
const workflow = path.join(repoRoot, 'examples', 'workflow_minimax_h3_video.mjs');
const missingVideo = path.join(os.tmpdir(), 'sogni-h3-policy-soundtracked-reference.mp4');

function run(args) {
  return spawnSync(process.execPath, [workflow, ...args], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
}

const baseArgs = [
  '--mode', 'r2v',
  '--ref-video', missingVideo,
  '--duration', '15',
  '--print-prompt',
  '--no-interactive',
];

const missingPolicy = run(baseArgs);
assert.equal(missingPolicy.status, 1);
assert.match(
  `${missingPolicy.stdout}${missingPolicy.stderr}`,
  /source audio is attached.*--source-audio-policy/is,
);

const generatedReuse = run([...baseArgs, '--source-audio-policy', 'reuse']);
assert.equal(generatedReuse.status, 0, generatedReuse.stderr);
assert.match(generatedReuse.stdout, /\[reference generation \+ audio reuse\]/);
assert.match(generatedReuse.stdout, /<Audio 1>:\s*fully_copy/);
assert.match(generatedReuse.stdout, /non_diegetic_music:[\s\S]*Directly reuse/i);
assert.doesNotMatch(generatedReuse.stdout, /<d>\[English\]/);
assert.doesNotMatch(generatedReuse.stdout, /Generate no replacement music/i);

const ambiguousReuse = run([
  ...baseArgs,
  '--ref-video', path.join(os.tmpdir(), 'sogni-h3-policy-second-soundtracked-reference.mp4'),
  '--source-audio-policy', 'reuse',
]);
assert.equal(ambiguousReuse.status, 1);
assert.match(
  `${ambiguousReuse.stdout}${ambiguousReuse.stderr}`,
  /reuse requires exactly one source soundtrack; found 2/i,
);

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sogni-h3-policy-test-'));
try {
  const speechOnlyReusePath = path.join(tempDir, 'speech-only-reuse.txt');
  fs.writeFileSync(
    speechOnlyReusePath,
    `subject_definitions:\n<Video 1> is the source interview. <Audio 1> is the original speech track.\n\nsummary:\n[video editing + audio reuse] The target video is an edited version of <Video 1>.\n\nretention_analysis:\n<Video 1>: partially_preserved - keeps camera and timing.\n<Audio 1> (soundtrack of <Video 1>): fully_copy - preserves exact speech.\n\ndetailed_description:\n[Shot 1] Live-action medium shot of the speaker in the studio.\n\noverall_soundscape:\nDirectly reuse <Audio 1> unchanged in its original timing.\n\nnon_diegetic_music:\nN/A\n`,
  );
  const acceptedSpeechReuse = run([
    ...baseArgs,
    '--prompt-file', speechOnlyReusePath,
    '--source-audio-policy', 'reuse',
  ]);
  assert.equal(acceptedSpeechReuse.status, 0, acceptedSpeechReuse.stderr);

  const missingAudioReusePath = path.join(tempDir, 'missing-audio-reuse.txt');
  fs.writeFileSync(
    missingAudioReusePath,
    `subject_definitions:\n<Video 1> is the source clip. <Audio 1> is the soundtrack.\n\nsummary:\n[video editing + audio reuse] The target video is an edited version of <Video 1>.\n\nretention_analysis:\n<Video 1>: partially_preserved - keeps camera.\n<Audio 1>: fully_copy - keeps audio.\n\ndetailed_description:\n[Shot 1] Live-action shot.\n\noverall_soundscape:\nRoom tone only.\n\nnon_diegetic_music:\nN/A\n`,
  );
  const rejectedMissingAudio = run([
    ...baseArgs,
    '--prompt-file', missingAudioReusePath,
    '--source-audio-policy', 'reuse',
  ]);
  assert.equal(rejectedMissingAudio.status, 1);
  assert.match(
    `${rejectedMissingAudio.stdout}${rejectedMissingAudio.stderr}`,
    /requires overall_soundscape or non_diegetic_music to name <Audio 1> directly/,
  );

  const badPromptPath = path.join(tempDir, 'bad-reference-prompt.txt');
  fs.writeFileSync(
    badPromptPath,
    `subject_definitions:\n<Video 1> supplies motion. <Audio 1> supplies rhythm.\n\nsummary:\n[reference generation + audio reference] Generate a new dance.\n\nretention_analysis:\n<Video 1>: weak_reference - motion only.\n<Audio 1>: reference - tempo only.\n\ndetailed_description:\n[Shot 1] One continuous dance shot.\n\noverall_soundscape:\nGenerated movement sounds.\n\nnon_diegetic_music:\nGenerate a new song from <Audio 1>.\n`,
  );
  const rejectedReplacement = run([
    ...baseArgs,
    '--prompt-file', badPromptPath,
    '--source-audio-policy', 'reuse',
  ]);
  assert.equal(rejectedReplacement.status, 1);
  const output = `${rejectedReplacement.stdout}${rejectedReplacement.stderr}`;
  assert.match(output, /requires the official "audio reuse" summary task/);
  assert.match(output, /requires <Audio 1>: fully_copy/);
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}

console.log('MiniMax H3 source-audio policy guard passed.');
