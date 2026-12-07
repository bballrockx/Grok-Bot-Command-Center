import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto';
import { bytes64, check, fields, jsonBytes, OrchError, parseJSON, publicError } from './common.mjs';
import { transaction } from './store.mjs';

const magic = Buffer.from('LOS1');
const aad = Buffer.from('local-orchestrator/group-state/v1/LOS1');
const maxPlain = 4 * 1024 * 1024;
export const snapshotLimit = maxPlain + 32;
const maxEvents = 4096;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const label = x => typeof x === 'string' && x.length >= 1 && x.length <= 128 && !/[\u0000-\u001f\u007f]/.test(x);
export const groupKey = () => randomBytes(32).toString('base64') + '\n';
export function loadKey(text) {
  const key = bytes64(String(text).trim(),32,'group key');
  check(key.length === 32, 'KEY_FORMAT','Expected a 32-byte group key');
  return key;
}
function seal(key, data) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm',key,nonce,{authTagLength:16});
  cipher.setAAD(aad);
  const encrypted = Buffer.concat([cipher.update(jsonBytes(data,maxPlain)),cipher.final()]);
  return Buffer.concat([magic,nonce,cipher.getAuthTag(),encrypted]);
}
function unseal(key, input) {
  const data = Buffer.from(input);
  check(data.length > 32 && data.length <= snapshotLimit && data.subarray(0,4).equals(magic),'STATE_FORMAT','Unsupported or truncated state envelope');
  let plain;
  try {
    const cipher = createDecipheriv('aes-256-gcm',key,data.subarray(4,16),{authTagLength:16});
    cipher.setAAD(aad);
    cipher.setAuthTag(data.subarray(16,32));
    plain = Buffer.concat([cipher.update(data.subarray(32)),cipher.final()]);
  } catch { throw new OrchError('STATE_AUTH','Authentication failed. Verify the group key and snapshot integrity'); }
  return parseJSON(plain,'state');
}
// Parents precede their children in every snapshot. Union appends unseen events in peer order.
function inspect(events) {
  check(Array.isArray(events) && events.length <= maxEvents,'LIMIT','State exceeds the event limit or has invalid format');
  const byId = new Map(), heads = new Map();
  for (const e of events) {
    fields(e,['id','key','agent','parents','deleted','value'],'state event');
    check(typeof e.id === 'string' && uuid.test(e.id) && !byId.has(e.id) && label(e.key) && label(e.agent),'STATE_FORMAT','Invalid or repeated event');
    check(Array.isArray(e.parents) && new Set(e.parents).size === e.parents.length && typeof e.deleted === 'boolean' && Object.hasOwn(e,'value') && (!e.deleted || e.value === null),'STATE_FORMAT','Invalid event shape');
    jsonBytes(e.value,256 * 1024);
    if (!heads.has(e.key)) heads.set(e.key,new Set());
    const current = heads.get(e.key);
    for (const parent of e.parents) {
      check(byId.get(parent)?.key === e.key,'STATE_FORMAT','Missing or unrelated parent event');
      current.delete(parent);
    }
    current.add(e.id);
    byId.set(e.id,e);
  }
  return {byId,heads};
}
function load(db,key) {
  try {
    const row = db.prepare('SELECT sealed FROM state WHERE id=1').get();
    return row ? unseal(key,row.sealed) : [];
  } catch (err) { throw publicError(err); }
}
function save(db,key,events) {
  const wire = seal(key,events);
  db.prepare('INSERT INTO state VALUES(1,?) ON CONFLICT(id) DO UPDATE SET sealed=excluded.sealed').run(wire);
}
function view(index,name) {
  const ids = [...(index.heads.get(name) || [])].sort();
  return {key:name, status: ids.length > 1 ? 'conflict' : !ids.length || index.byId.get(ids[0]).deleted ? 'absent' : 'present',
    heads: ids.map(id => { const {agent,value,deleted} = index.byId.get(id); return {id,agent,value,deleted}; })};
}
export function getState(db,key,name) {
  check(label(name),'FORMAT','Invalid state key');
  return view(inspect(load(db,key)),name);
}
export function changeState(db,key,{name,value,agent,deleted=false,expected}) {
  check(label(name) && label(agent),'FORMAT','Supply a state key and agent name of 1–128 characters');
  check(typeof deleted === 'boolean' && (!deleted || value === null),'FORMAT','Deletion requires a null value');
  jsonBytes(value,256 * 1024);
  return transaction(db, () => {
    const events = load(db,key), index = inspect(events);
    const parents = [...(index.heads.get(name) || [])].sort();
    if (expected !== undefined) {
      check(Array.isArray(expected) && expected.every(id => typeof id === 'string' && uuid.test(id)), 'FORMAT','Expected an array of head IDs');
      check(JSON.stringify([...expected].sort()) === JSON.stringify(parents),'STALE','State changed. Read current heads and reconsider the update');
    } else check(parents.length <= 1,'CONFLICT','Resolve concurrent edits by supplying every observed head ID');
    check(events.length < maxEvents,'LIMIT','State event limit reached');
    events.push({id:randomUUID(),key:name,agent,parents,deleted,value});
    save(db,key,events);
    return view(inspect(events),name);
  });
}
export function exportState(db,key) {
  const events = load(db,key);
  inspect(events);
  return seal(key,events);
}
export function importState(db,key,wire) {
  const incoming = unseal(key,wire);
  inspect(incoming);
  return transaction(db, () => {
    const local = load(db,key), index = inspect(local);
    let added = 0;
    for (const e of incoming) {
      const prior = index.byId.get(e.id);
      if (prior) {
        check(JSON.stringify(prior) === JSON.stringify(e),'STATE_CONFLICT','An event ID has conflicting content');
      } else { local.push(e); added++; }
    }
    const merged = inspect(local);
    if (added || !db.prepare('SELECT 1 FROM state').get()) save(db,key,local);
    return {added,conflicts:[...merged.heads].filter(([,h]) => h.size > 1).map(([name]) => name).sort()};
  });
}

