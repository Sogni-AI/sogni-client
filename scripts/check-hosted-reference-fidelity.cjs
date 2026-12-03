const assert = require('node:assert/strict');
const ChatApi = require('../dist/Chat').default;
const WorkflowsApi = require('../dist/CreativeWorkflows').default;

async function main() {
  const captured = [];
  const listeners = {on() {}, off() {}};
  const client = {...listeners, appSource:'sdk-test', auth:listeners, socket:listeners,
    rest: {post: async (_path, body) => captured.push(body)}};
  const chat = new ChatApi({client, eip712:{}});
  const workflows = new WorkflowsApi({client, eip712:{}});
  workflows.request = async (_path, init) => {
    captured.push(JSON.parse(init.body));
    return {data:{workflow:{}}};
  };
  for (const [send, field] of [
    [option => chat.hosted.executeTool({tool:'enhance_prompt', arguments:{prompt:'An owl.'}, ...option}), 'referenceFidelity'],
    [option => workflows.start({workflowId:'owl', ...option}), 'reference_fidelity'],
  ]) {
    await send({});
    await send({referenceFidelity:false});
    await send({referenceFidelity:true});
    const [legacy, disabled, enabled] = captured.splice(0);
    assert.ok(!(field in legacy));
    assert.deepEqual(disabled, legacy);
    assert.deepEqual(enabled, {...legacy,[field]:true});
  }
  console.log('Passed SDK hosted tool and durable workflow absent, false and true wire cases.');
}
main().catch(error => {console.error(error); process.exitCode = 1;});
