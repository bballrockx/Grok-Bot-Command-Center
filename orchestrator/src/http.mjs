import { check, fields, jsonBytes, OrchError, parseJSON } from './common.mjs';

const limit = 2 * 1024 * 1024;
export function validateBinding(m,b) {
  fields(b,['driver','url','allowRemote','model','tool','auth','tokenEnv'],'operator binding');
  check(b.driver === m.driver,'BINDING','Binding must authorize the installed driver');
  let url;
  try { url = new URL(b.url); } catch { throw new OrchError('BINDING','Set the full endpoint URL in the local binding'); }
  const local = ['127.0.0.1','[::1]'].includes(url.hostname);
  check(!url.username && !url.password && !url.hash && !url.search,'BINDING','Use a URL without credentials, fragments or query parameters');
  check((local && ['http:','https:'].includes(url.protocol)) || (url.protocol === 'https:' && b.allowRemote === true),'ENDPOINT_POLICY','Use a loopback IP, or explicitly authorize a remote HTTPS binding');
  if (m.driver.startsWith('ollama-')) {
    const path = m.driver === 'ollama-chat' ? '/api/chat' : '/api/embed';
    check(typeof b.model === 'string' && b.model.length > 0 && b.model.length <= 256 && url.pathname.endsWith(path),'BINDING','Specify an Ollama model and the matching API endpoint');
  }
  if (m.driver === 'qdrant-query') check(/\/collections\/[A-Za-z0-9_-]+\/points\/query$/.test(url.pathname),'BINDING','Expected a Qdrant collection query endpoint');
  if (m.driver === 'mcp-tool') check(typeof b.tool === 'string' && /^[\w.-]{1,128}$/.test(b.tool),'BINDING','Bind one exact MCP tool name');
  if (b.auth !== undefined || b.tokenEnv !== undefined) {
    check(['bearer','api-key'].includes(b.auth) && typeof b.tokenEnv === 'string' && /^[A-Z][A-Z0-9_]{0,127}$/.test(b.tokenEnv),'BINDING','Configure bearer or api-key with a tokenEnv name');
  }
}
export function bindingToken(b) {
  if (!b.auth) return;
  const token = process.env[b.tokenEnv];
  check(typeof token === 'string' && token.length > 0 && !/[\r\n]/.test(token),'CREDENTIAL','Set the configured credential environment variable');
  return token;
}
export async function request(b,{url=b.url,method='POST',body,headers={},receive}) {
  const out = {...headers};
  const token = bindingToken(b);
  if (token) {
    if (b.auth === 'bearer') out.authorization = 'Bearer ' + token;
    else out['api-key'] = token;
  }
  let raw;
  if (body !== undefined) { raw = jsonBytes(body,limit); out['content-type'] = 'application/json'; }
  const signal = AbortSignal.timeout(15000);
  let response;
  try {
    response = await fetch(url,{method,headers:out,body:raw,redirect:'error',signal});
    check(response.ok,'UPSTREAM_HTTP','Endpoint returned HTTP ' + response.status);
    if (receive) return await receive(response);
    return parseJSON(await readBody(response),'endpoint response');
  } catch (err) {
    if (err instanceof OrchError) throw err;
    throw new OrchError(signal.aborted ? 'TIMEOUT' : 'UNAVAILABLE',signal.aborted ? 'Endpoint exceeded the 15-second deadline' : 'Endpoint connection, TLS or redirect policy failed');
  } finally {
    if (response?.body && !response.body.locked) await response.body.cancel().catch(() => {});
  }
}
export async function readBody(r) {
  let size = 0;
  const chunks = [];
  for await (const chunk of r.body || []) {
    size += chunk.length;
    check(size <= limit,'LIMIT','Endpoint response exceeds 2 MiB');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks,size);
}
export async function eventResult(response, id) {
  const decoder = new TextDecoder('utf-8',{fatal:true});
  let buffer = '', count = 0;
  for await (const chunk of response.body) {
    count += chunk.length;
    check(count <= limit,'LIMIT','MCP event stream exceeds 2 MiB');
    buffer += decoder.decode(chunk,{stream:true});
    let match;
    while ((match = /\r?\n\r?\n/.exec(buffer))) {
      const block = buffer.slice(0,match.index);
      buffer = buffer.slice(match.index + match[0].length);
      const data = block.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).replace(/^ /,'')).join('\n');
      if (!data) continue;
      const msg = parseJSON(Buffer.from(data),'MCP event');
      if (msg?.id === id && ('result' in msg || 'error' in msg)) return msg;
    }
  }
  throw new OrchError('MCP_PROTOCOL','Stream ended before the matching reply');
}

