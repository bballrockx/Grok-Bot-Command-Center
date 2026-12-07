import { check, parseJSON, record } from './common.mjs';
import { eventResult, readBody, request } from './http.mjs';

const protocol = '2025-06-18';
export async function openTool(binding) {
  let sid, initialized = false, sequence = 0;
  function headers() {
    const h = {accept:'application/json, text/event-stream'};
    if (initialized) h['mcp-protocol-version'] = protocol;
    if (sid) h['mcp-session-id'] = sid;
    return h;
  }
  async function rpc(method,params,notification=false) {
    const id = ++sequence;
    const body = {jsonrpc:'2.0',method,params};
    if (!notification) body.id = id;
    return request(binding,{headers:headers(),body,receive:async r => {
      if (notification) { check(r.status === 202,'MCP_PROTOCOL','Expected notification acknowledgement'); return; }
      const mime = r.headers.get('content-type')?.split(';')[0].trim();
      check(['application/json','text/event-stream'].includes(mime),'MCP_PROTOCOL','Unknown MCP response type');
      const msg = mime === 'text/event-stream' ? await eventResult(r,id) : parseJSON(await readBody(r),'MCP reply');
      check(msg?.jsonrpc === '2.0' && msg.id === id,'MCP_PROTOCOL','Unexpected JSON-RPC reply');
      check(!msg.error && record(msg.result),'MCP_RPC','MCP server rejected the request or returned an invalid result');
      if (method === 'initialize') {
        sid = r.headers.get('mcp-session-id');
        check(!sid || /^[!-~]{1,512}$/.test(sid),'MCP_PROTOCOL','Invalid MCP session identifier');
      }
      return msg.result;
    }});
  }
  async function close() {
    if (sid) {
      // Session cleanup is best effort. A cleanup failure cannot safely replay a tool call.
      try { await request(binding,{method:'DELETE',headers:headers(),receive:() => null}); } catch {}
    }
  }
  try {
    const hello = await rpc('initialize',{protocolVersion:protocol,capabilities:{},clientInfo:{name:'local-orchestrator',version:'0.1.0'}});
    check(hello.protocolVersion === protocol && record(hello.capabilities?.tools),'MCP_PROTOCOL','Peer must negotiate MCP 2025-06-18 and expose tools');
    initialized = true;
    await rpc('notifications/initialized',{},true);
    let cursor;
    for (let page=0; page<32; page++) {
      const result = await rpc('tools/list',cursor ? {cursor} : {});
      check(Array.isArray(result.tools),'MCP_PROTOCOL','Invalid tool catalog');
      const tool = result.tools.find(t => t?.name === binding.tool);
      if (tool) {
        check(tool.inputSchema?.type === 'object','MCP_PROTOCOL','Bound tool must accept an object');
        return {close, call:async args => {
          const required = tool.inputSchema.required || [];
          check(Array.isArray(required) && required.every(k => Object.hasOwn(args,k)),'CONTRACT','A required MCP tool argument is missing');
          const res = await rpc('tools/call',{name:binding.tool,arguments:args});
          check(!res.isError,'TOOL_FAILED','Bound MCP tool reported a failure');
          check(Array.isArray(res.content),'MCP_PROTOCOL','Expected an MCP content array');
          return res;
        }};
      }
      cursor = result.nextCursor;
      if (!cursor) break;
      check(typeof cursor === 'string','MCP_PROTOCOL','Invalid catalog cursor');
    }
    check(false,'TOOL_MISSING','Bound MCP tool was absent from the inspected catalog');
  } catch (err) { await close(); throw err; }
}

