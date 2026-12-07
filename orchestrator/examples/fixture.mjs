// Disposable loopback services for the offline demo and protocol tests.
import { createServer } from 'node:http';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';

export async function fixture() {
  const calls = [], sessions = new Set();
  const server = createServer(async (req,res) => {
    function reply(status,value,headers={}) {
      res.writeHead(status,{'content-type':'application/json',...headers});
      res.end(value === undefined ? undefined : JSON.stringify(value));
    }
    try {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      const body = raw ? JSON.parse(raw) : {};
      calls.push({path:req.url,method:req.method,body});
      if (req.url === '/api/tags') return reply(200,{models:[{name:'embeddinggemma:latest'},{name:'gemma3:latest'}]});
      if (req.url === '/api/chat' && body.stream === false) return reply(200,{message:{content:'Fixture reply to ' + body.messages[0].content}});
      if (req.url === '/api/embed' && typeof body.input === 'string') return reply(200,{embeddings:[Array(768).fill(0.125)]});
      if (req.url === '/collections/notes') return reply(200,{result:{config:{params:{vectors:{size:768}}}}});
      if (req.url === '/collections/notes/points/query' && body.query?.length === 768)
        return reply(200,{result:{points:[{id:1,score:0.91,payload:{text:'Review the draft.'}}]}});
      if (req.url === '/webhook/retrieval' && Array.isArray(body.value)) return reply(200,{received:body.value.length,top:body.value[0].payload.text});
      if (req.url !== '/mcp') return reply(404,{});
      const id = body.id;
      const result = value => reply(200,{jsonrpc:'2.0',id,result:value});
      const sid = req.headers['mcp-session-id'];
      if (body.method === 'initialize') {
        const session = randomUUID(); sessions.add(session);
        return reply(200,{jsonrpc:'2.0',id,result:{protocolVersion:'2025-06-18',capabilities:{tools:{}},serverInfo:{name:'fixture',version:'1'}}},{'mcp-session-id':session});
      }
      if (!sessions.has(sid) || req.headers['mcp-protocol-version'] !== '2025-06-18') return reply(400,{});
      if (req.method === 'DELETE') { sessions.delete(sid); return reply(204); }
      if (body.method === 'notifications/initialized') return reply(202);
      if (body.method === 'tools/list') {
        if (!body.params.cursor) return result({tools:[],nextCursor:'2'});
        return result({tools:[{name:'orbital_capabilities',inputSchema:{type:'object'}},
          {name:'orbital_get_mission',inputSchema:{type:'object',required:['taskId']}}]});
      }
      if (body.method === 'tools/call') {
        const data = body.params.name === 'orbital_capabilities' ? {fixture:true,capabilities:['Astra_clarification_planning_verification','Jev_routing_when_connected']} :
          {fixture:true,taskId:body.params.arguments.taskId,status:'awaiting_operator'};
        const msg = {jsonrpc:'2.0',id,result:{content:[{type:'text',text:JSON.stringify(data)}],structuredContent:data}};
        res.writeHead(200,{'content-type':'text/event-stream'});
        res.write(': fixture keepalive\r\n\r\n');
        res.end('event: message\r\ndata: ' + JSON.stringify(msg) + '\r\n\r\n');
        return;
      }
      reply(400,{});
    } catch { if (!res.headersSent) reply(400,{}); else res.end(); }
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  return {origin:'http://127.0.0.1:' + server.address().port,calls,sessions,
    close:() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); })};
}

