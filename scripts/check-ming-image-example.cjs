const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const test = require('node:test');

function run(...args) {
  const result = spawnSync(process.execPath, [
    '--experimental-loader', require.resolve('./fixtures/text-to-image-example.mjs'),
    path.resolve(__dirname, '../examples/workflow_text_to_image.mjs'),
    'A label', '--model', 'ming-image-design', '--no-interactive', '--output', '.', ...args
  ], {
    encoding: 'utf8', timeout: 10000,
    env: { SOGNI_APP_ID: 'example-test', SOGNI_SOCKET_ENDPOINT: 'https://quote.invalid' }
  });
  if (result.error) throw result.error;
  return result;
}

test('the Ming example quotes and submits its fixed recipe', () => {
  for (const [width, height, args] of [[1024, 1024, []], [1536, 672, ['--width', '1536', '--height', '672']]]) {
    const { status, stdout, stderr } = run(...args);
    assert.equal(status, 0, stdout + stderr);
    assert.ok(stdout.includes(
      `fixture quote /api/v3/job/estimate/spark/fast/ming_image_02_design_int8_convrot/1/12/0/false/1/${width}/${height}/1/euler/0\n`
    ), stdout);
    const project = JSON.parse(stdout.split('fixture project ')[1]);
    assert.deepEqual([project.steps, project.guidance, project.sampler, project.scheduler],
      [12, 1, 'euler', 'simple']);
  }
});

test('the Ming example refuses invalid sizes and sampling before quoting', () => {
  for (const [args, error] of [
    [['--width', '2048', '--height', '512'], /512 and 1536/],
    [['--width', '512', '--height', '2048'], /512 and 1536/],
    [['--width', '1001'], /multiples of 16/],
    [['--width', '1040'], /1048576 pixels/],
    [['--guidance', '0'], /guidance set to 1/],
    [['--steps', '11'], /steps set to 12/],
    [['--sampler', 'heun'], /sampler set to euler/],
    [['--scheduler', 'karras'], /scheduler set to simple/]
  ]) {
    const { status, stderr, stdout } = run(...args);
    assert.equal(status, 1, stdout + stderr);
    assert.match(stderr, error);
    assert.doesNotMatch(stdout, /fixture quote|fixture project/);
  }
});
