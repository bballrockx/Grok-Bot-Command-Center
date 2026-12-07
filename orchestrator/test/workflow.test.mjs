import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { probe, run, verifyWorkflow } from '../src/index.mjs';
import { fixture } from '../examples/fixture.mjs';
import { example, manifest, seed, store } from '../test-support/harness.mjs';

const flow = (...steps) => ({api:1,steps});
const echoRef = 'demo.echo@1.0.0';
const echoFlow = flow(echoRef);
const bind = url => ({[echoRef]:{driver:'webhook',url}});
async function local(t,handler) {
  const s = createServer(handler);
  s.listen(0,'127.0.0.1'); await once(s,'listening');
  t.after(() => new Promise(resolve => { s.close(resolve); s.closeAllConnections(); }));
  return 'http://127.0.0.1:' + s.address().port;
}
async function setup(t) {
  const db = store(t), service = await fixture(); t.after(service.close);
  const bindings = example('bindings.json');
  seed(db,Object.keys(bindings).map(ref => example('manifests/' + ref.split('@')[0] + '.json')));
  for (const b of Object.values(bindings)) b.url = service.origin + new URL(b.url).pathname;
  return {db,service,bindings};
}
test('offline preflight checks every step before issuing any requests',async t => {
  const {db,service,bindings} = await setup(t);
  const bad = flow('local.chat@1.0.0','local.search@1.0.0');
  await assert.rejects(run(db,bad,bindings,'text'),{code:'INCOMPATIBLE'});
  await assert.rejects(run(db,example('retrieve.json'),bindings,42),{code:'CONTRACT'});
  assert.equal(service.calls.length,0);
  const missing = flow('local.embed@9.9.9');
  assert.throws(() => verifyWorkflow(db,missing,bindings),{code:'PLUGIN_MISSING'});
});
test('vector dimensions and embedding space identifiers are both part of compatibility',t => {
  const db = store(t), input = 'vector@1/model-a/8', embed = manifest({id:'demo.embed',driver:'ollama-embed',output:input});
  for (const [i,other] of ['vector@1/model-b/8','vector@1/model-a/7'].entries()) {
    const m = manifest({id:'demo.search-' + i,input:other,driver:'qdrant-query',output:'hits@1'});
    // Use separate namespaces per scenario to pin each signer independently.
    const a = {...embed,id:'ns' + i + '.embed'}, b = {...m,id:'ns' + i + '.search'};
    seed(db,[a,b]);
    const ar = a.id + '@1.0.0', br = b.id + '@1.0.0';
    const bindings = {[ar]:{driver:a.driver,model:'model-a',url:'http://127.0.0.1/api/embed'},[br]:{driver:b.driver,url:'http://127.0.0.1/collections/notes/points/query'}};
    assert.throws(() => verifyWorkflow(db,flow(ar,br),bindings),{code:'INCOMPATIBLE'});
  }
});
test('wrong platform, unauthorized drivers and network destinations fail closed',t => {
  const db = store(t);
  seed(db,[manifest(),manifest({id:'demo.foreign',platforms:[process.platform === 'linux' ? 'win32' : 'linux']})]);
  assert.throws(() => verifyWorkflow(db,flow('demo.foreign@1.0.0'),{}),{code:'PLATFORM'});
  for (const url of ['http://example.com/hook','https://example.com/hook','file:///tmp/no','http://u:p@127.0.0.1/','http://127.0.0.1/?token=1'])
    assert.throws(() => verifyWorkflow(db,echoFlow,bind(url)));
  const remote = bind('https://example.com/hook');
  remote[echoRef].allowRemote = true;
  assert.equal(verifyWorkflow(db,echoFlow,remote).length,1);
  remote[echoRef].driver = 'mcp-tool';
  assert.throws(() => verifyWorkflow(db,echoFlow,remote),{code:'BINDING'});
});
test('retrieval runs across three native endpoints and probe only reads metadata',async t => {
  const {db,service,bindings} = await setup(t);
  const w = example('retrieve.json');
  const checks = await probe(db,w,bindings);
  assert.equal(checks[2].checked,'binding verified offline');
  assert.deepEqual(service.calls.map(c => c.method),['GET','GET']);
  const val = await run(db,w,bindings,'queued work');
  assert.deepEqual(val,{received:1,top:'Review the draft.'});
  assert.deepEqual(service.calls.slice(2).map(c => c.path),['/api/embed','/collections/notes/points/query','/webhook/retrieval']);
  assert.equal(await run(db,example('chat.json'),bindings,'hello'),'Fixture reply to hello');
});
test('MCP negotiates a session, follows pagination, decodes SSE and preserves a pending decision',async t => {
  const {db,service,bindings} = await setup(t);
  const w = example('orbital-mission.json');
  await probe(db,w,bindings);
  assert.equal(service.calls.some(c => c.body.method === 'tools/call'),false);
  const res = await run(db,w,bindings,{taskId:'demo-id'});
  assert.deepEqual(res.structuredContent,{fixture:true,taskId:'demo-id',status:'awaiting_operator'});
  assert.equal(service.sessions.size,0);
  await assert.rejects(run(db,w,bindings,{}),{code:'CONTRACT'});
  assert.equal(service.calls.filter(c => c.body.method === 'tools/call').length,1);
});
test('absent coordinator stops its route before side effects and local routes stay usable',async t => {
  const {db,service,bindings} = await setup(t);
  bindings['orbital.status@1.0.0'].tool = 'unadvertised';
  const w = example('retrieve.json');
  await assert.rejects(run(db,flow(...w.steps,'orbital.status@1.0.0'),bindings,'question'),{code:'TOOL_MISSING'});
  assert.equal(service.calls.some(c => c.path === '/webhook/retrieval'),false);
  assert.equal(service.sessions.size,0);
  assert.equal((await run(db,w,bindings,'question')).received,1);
});
test('native responses are validated before reaching later tools',async t => {
  const {db,service,bindings} = await setup(t);
  const bad = await local(t,(req,res) => { res.end(JSON.stringify({embeddings:[[0.1,0.2]]})); });
  bindings['local.embed@1.0.0'].url = bad + '/api/embed';
  await assert.rejects(run(db,example('retrieve.json'),bindings,'question'),{code:'CONTRACT'});
  assert.equal(service.calls.length,0);
});
test('missing tokens, redirects and oversized replies fail without forwarding credentials',async t => {
  const db = store(t); seed(db,[manifest()]);
  let leaked = 0;
  const other = await local(t,(req,res) => { leaked++; res.end('"redirected"'); });
  const origin = await local(t,(req,res) => {
    if (req.url === '/big') return res.end('x'.repeat(2*1024*1024+1));
    res.writeHead(302,{location:other}); res.end();
  });
  const bound = bind(origin);
  Object.assign(bound[echoRef],{auth:'bearer',tokenEnv:'ORCH_FIXTURE_UNSET_TOKEN'});
  await assert.rejects(run(db,echoFlow,bound,'x'),{code:'CREDENTIAL'});
  await assert.rejects(run(db,echoFlow,bind(origin),'x'),{code:'UNAVAILABLE'});
  assert.equal(leaked,0);
  await assert.rejects(run(db,echoFlow,bind(origin + '/big'),'x'),{code:'LIMIT'});
});

