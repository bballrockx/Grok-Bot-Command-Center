import { check, fields, jsonBytes, OrchError, record } from './common.mjs';
import { assertValue, exactRef } from './contracts.mjs';
import { bindingToken, request, validateBinding } from './http.mjs';
import { openTool } from './mcp.mjs';
import { resolvePlugin } from './registry.mjs';

function plan(db,workflow,bindings) {
  fields(workflow,['api','steps'],'workflow');
  check(workflow.api === 1 && Array.isArray(workflow.steps) && workflow.steps.length > 0 && workflow.steps.length <= 32,'FORMAT','Use 1–32 exact release references in steps');
  check(record(bindings),'FORMAT','Bindings must be an object');
  let previous;
  return workflow.steps.map((ref,i) => {
    check(exactRef(ref),'FORMAT','Invalid release reference');
    const plugin = resolvePlugin(db,ref);
    check(plugin.platforms.includes(process.platform),'PLATFORM','Unsupported platform for ' + ref);
    check(!previous || previous === plugin.input,'INCOMPATIBLE','Step ' + (i+1) + ' expects ' + plugin.input + ' and receives ' + previous);
    check(Object.hasOwn(bindings,ref),'BINDING','No operator binding for ' + ref);
    const binding = bindings[ref];
    validateBinding(plugin,binding);
    previous = plugin.output;
    return {ref,plugin,binding};
  });
}
export function verifyWorkflow(db,w,b) {
  return plan(db,w,b).map(({ref,plugin}) => ({ref,input:plugin.input,output:plugin.output}));
}
async function stepError(ref,action) {
  try { return await action(); }
  catch (err) {
    if (err instanceof OrchError) throw new OrchError(err.code,ref + ' — ' + err.message);
    throw err;
  }
}
export async function probe(db,w,b) {
  const result = [];
  for (const {ref,binding,plugin} of plan(db,w,b)) {
    const checked = await stepError(ref,async () => {
      if (plugin.driver === 'mcp-tool') { const t = await openTool(binding); await t.close(); return 'tool advertised'; }
      if (plugin.driver.startsWith('ollama-')) {
        const url = binding.url.replace(/\/api\/(chat|embed)$/,'/api/tags');
        const meta = await request(binding,{url,method:'GET'});
        const wanted = binding.model;
        check(Array.isArray(meta?.models) && meta.models.some(m => [wanted,wanted + ':latest'].includes(m?.name)),'MODEL_MISSING','Configured Ollama model is unavailable');
        return 'model installed';
      }
      if (plugin.driver === 'qdrant-query') {
        const meta = await request(binding,{url:binding.url.replace(/\/points\/query$/,''),method:'GET'});
        check(meta?.result?.config?.params?.vectors?.size === Number(plugin.input.split('/').at(-1)),'INCOMPATIBLE','Collection vector dimensions differ or a named vector is required');
        return 'collection dimensions match';
      }
      return 'binding verified offline';
    });
    result.push({ref,checked});
  }
  return result;
}
export async function run(db,w,b,input) {
  const steps = plan(db,w,b);
  jsonBytes(input,2*1024*1024);
  assertValue(steps[0].plugin.input,input);
  for (const {binding} of steps) bindingToken(binding);
  const sessions = new Map();
  let value = input;
  try {
    // Discover required coordinators before executing any workflow step.
    for (const s of steps) {
      if (s.plugin.driver === 'mcp-tool' && !sessions.has(s.ref))
        sessions.set(s.ref,await stepError(s.ref,() => openTool(s.binding)));
    }
    for (const {ref,plugin,binding} of steps) {
      value = await stepError(ref,async () => {
        let output;
        switch (plugin.driver) {
          case 'ollama-chat': {
            const reply = await request(binding,{body:{model:binding.model,messages:[{role:'user',content:value}],stream:false}});
            output = reply?.message?.content; break;
          }
          case 'ollama-embed': {
            const reply = await request(binding,{body:{model:binding.model,input:value}});
            output = reply?.embeddings?.[0]; break;
          }
          case 'qdrant-query': {
            const reply = await request(binding,{body:{query:value,limit:5,with_payload:true}});
            output = reply?.result?.points; break;
          }
          case 'webhook': output = await request(binding,{body:{value}}); break;
          case 'mcp-tool': output = await sessions.get(ref).call(value); break;
        }
        assertValue(plugin.output,output);
        jsonBytes(output,2*1024*1024);
        return output;
      });
    }
    return value;
  } finally { await Promise.all([...sessions.values()].map(s => s.close())); }
}

