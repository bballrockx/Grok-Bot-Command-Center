import { check, fields, record } from './common.mjs';

export const nsPattern = /^[a-z][a-z0-9-]{0,31}$/;
const idPattern = /^[a-z][a-z0-9-]{0,31}\.[a-z][a-z0-9-]{0,47}$/;
const release = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
const vector = /^vector@1\/[a-z0-9][a-z0-9._-]{0,63}\/([1-9]\d{0,4})$/;
export function exactRef(ref) {
  if (typeof ref !== 'string') return false;
  const parts = ref.split('@');
  return parts.length === 2 && idPattern.test(parts[0]) && release.test(parts[1]);
}
function known(type) {
  if (typeof type !== 'string') return false;
  const size = vector.exec(type)?.[1];
  return ['text@1','object@1','hits@1'].includes(type) || (size && Number(size) <= 32768);
}
export function validateManifest(m) {
  fields(m, ['api','id','version','platforms','driver','input','output'], 'manifest');
  check(m.api === 1 && typeof m.id === 'string' && idPattern.test(m.id) && typeof m.version === 'string' && release.test(m.version), 'MANIFEST', 'Expected API 1, namespace.name and an exact numeric release');
  check(Array.isArray(m.platforms) && m.platforms.length && m.platforms.every(p => ['linux','darwin','win32'].includes(p)), 'MANIFEST', 'Invalid supported platforms');
  check(known(m.input) && known(m.output), 'CONTRACT', 'Unknown contract version or vector space');
  const drivers = {
    'ollama-chat': m.input === 'text@1' && m.output === 'text@1',
    'ollama-embed': m.input === 'text@1' && vector.test(m.output),
    'qdrant-query': vector.test(m.input) && m.output === 'hits@1',
    'mcp-tool': m.input === 'object@1' && m.output === 'object@1',
    'webhook': true
  };
  check(typeof m.driver === 'string' && Object.hasOwn(drivers,m.driver) && drivers[m.driver] === true, 'CONTRACT', 'Unsupported driver or driver contract');
  return m;
}
export function assertValue(type, value) {
  const dim = vector.exec(type)?.[1];
  let ok = false;
  if (dim) ok = Array.isArray(value) && value.length === Number(dim) && value.every(Number.isFinite);
  if (type === 'text@1') ok = typeof value === 'string';
  if (type === 'object@1') ok = record(value);
  if (type === 'hits@1') ok = Array.isArray(value) && value.every(v => record(v) && (typeof v.id === 'string' || Number.isSafeInteger(v.id)) && Number.isFinite(v.score));
  check(ok, 'CONTRACT', 'Payload does not satisfy ' + type);
}

