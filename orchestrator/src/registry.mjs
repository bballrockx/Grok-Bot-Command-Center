import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto';
import { bytes64, check, fields, jsonBytes, OrchError, parseJSON } from './common.mjs';
import { nsPattern, validateManifest } from './contracts.mjs';
import { transaction } from './store.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
const domain = Buffer.from('local-orchestrator:manifest:v1\0');
export const authorKey = () => generateKeyPairSync('ed25519').privateKey.export({type:'pkcs8', format:'pem'});
function edKey(input, privatePart) {
  try {
    const key = privatePart ? createPrivateKey(input) : createPublicKey(input);
    if (key.asymmetricKeyType === 'ed25519') return key;
  } catch {}
  throw new OrchError('KEY_FORMAT', 'Expected an Ed25519 PEM key');
}
export function authorPublic(privatePem) {
  return createPublicKey(edKey(privatePem, true)).export({type:'spki', format:'pem'});
}
export function trust(db, namespace, publicPem) {
  check(typeof namespace === 'string' && nsPattern.test(namespace), 'FORMAT', 'Invalid publisher namespace');
  check(String(publicPem).startsWith('-----BEGIN PUBLIC KEY-----'), 'KEY_FORMAT', 'Supply the public key file');
  const key = edKey(publicPem, false);
  const pem = key.export({type:'spki', format:'pem'});
  return transaction(db, () => {
    const row = db.prepare('SELECT pem FROM trust WHERE namespace=?').get(namespace);
    check(!row || row.pem === pem, 'TRUST_CONFLICT', 'Namespace is pinned to another publisher. Review before revoking');
    db.prepare('INSERT OR IGNORE INTO trust VALUES(?,?)').run(namespace,pem);
    return {namespace, fingerprint: hash(key.export({type:'spki',format:'der'}))};
  });
}
export function revoke(db, namespace) {
  return transaction(db, () => ({removed: db.prepare('DELETE FROM trust WHERE namespace=?').run(namespace).changes}));
}
export function makeFeed(privatePem, manifests) {
  const key = edKey(privatePem,true);
  check(manifests.length > 0 && manifests.length <= 256, 'LIMIT', 'A feed holds 1–256 releases');
  const entries = manifests.map(m => {
    const payload = jsonBytes(validateManifest(m),8192);
    return {payload: payload.toString('base64'), signature: sign(null,Buffer.concat([domain,payload]),key).toString('base64')};
  });
  return {api:1, entries};
}
export function install(db, feeds) {
  check(Array.isArray(feeds) && feeds.length > 0 && feeds.length <= 32, 'LIMIT', 'Import 1–32 feeds at once');
  return transaction(db, () => {
    let added = 0, existing = 0;
    for (const feed of feeds) {
      fields(feed,['api','entries'],'feed');
      check(feed.api === 1 && Array.isArray(feed.entries) && feed.entries.length > 0 && feed.entries.length <= 256,'FORMAT','Invalid feed version or size');
      for (const e of feed.entries) {
        fields(e,['payload','signature'],'release');
        const raw = bytes64(e.payload,8192,'manifest');
        const signature = bytes64(e.signature,64,'signature');
        const m = validateManifest(parseJSON(raw,'manifest'));
        const namespace = m.id.split('.')[0];
        const publisher = db.prepare('SELECT pem FROM trust WHERE namespace=?').get(namespace);
        check(publisher, 'UNTRUSTED', 'No pinned publisher for ' + namespace);
        check(verify(null,Buffer.concat([domain,raw]),publisher.pem,signature),'SIGNATURE','Invalid publisher signature');
        const ref = m.id + '@' + m.version, digest = hash(raw);
        const old = db.prepare('SELECT digest FROM plugins WHERE ref=?').get(ref);
        check(!old || old.digest === digest,'RELEASE_CONFLICT','Conflicting contents for ' + ref);
        if (old) existing++;
        else {
          db.prepare('INSERT INTO plugins VALUES(?,?,?,?)').run(ref,namespace,digest,raw.toString());
          added++;
        }
      }
    }
    return {added,existing};
  });
}
export function list(db) { return db.prepare('SELECT ref,digest FROM plugins ORDER BY ref').all(); }
export function remove(db, ref) {
  return transaction(db, () => ({removed: db.prepare('DELETE FROM plugins WHERE ref=?').run(ref).changes}));
}
export function resolvePlugin(db, ref) {
  const row = db.prepare('SELECT body,digest FROM plugins WHERE ref=?').get(ref);
  check(row,'PLUGIN_MISSING','Install the exact release ' + ref);
  check(hash(row.body) === row.digest,'STORE_CORRUPT','Stored release digest mismatch');
  return validateManifest(parseJSON(Buffer.from(row.body),'installed manifest'));
}

