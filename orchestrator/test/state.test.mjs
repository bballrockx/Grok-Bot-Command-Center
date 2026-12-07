import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { promisify } from 'node:util';
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { changeState, exportState, getState, groupKey, importState, loadKey, openStore } from '../src/index.mjs';
import { writeNew } from '../src/common.mjs';
import { store, home } from '../test-support/harness.mjs';
const key = () => loadKey(groupKey());
const put = (db,k,name,value,agent='A') => changeState(db,k,{name,value,agent});
const cli = fileURLToPath(new URL('../bin/orch.mjs',import.meta.url));

test('restart retains encrypted values and names, and exports use a fresh nonce',t => {
  const dir = home(t), k = key();
  let db = openStore(dir);
  put(db,k,'private-mission-123','sensitive payload here');
  const first = exportState(db,k), second = exportState(db,k); db.close();
  assert.notDeepEqual(first,second);
  const disk = readFileSync(join(dir,'store.sqlite'));
  for (const bytes of [disk,first]) {
    assert.equal(bytes.includes('sensitive payload here'),false);
    assert.equal(bytes.includes('private-mission-123'),false);
  }
  db = openStore(dir);
  try { assert.equal(getState(db,k,'private-mission-123').heads[0].value,'sensitive payload here'); }
  finally { db.close(); }
});
test('independent changes converge across reordered imports and replay',t => {
  const a = store(t), b = store(t), c = store(t), k = key();
  put(a,k,'x',1); put(b,k,'y',2);
  const s1 = exportState(a,k), s2 = exportState(b,k);
  importState(c,k,s2); importState(c,k,s1); importState(a,k,s2);
  assert.equal(importState(c,k,s1).added,0);
  for (const n of ['x','y']) assert.deepEqual(getState(a,k,n),getState(c,k,n));
});
test('a concurrent edit and deletion require an explicit causal resolution',t => {
  const a = store(t), b = store(t), k = key();
  put(a,k,'task','draft');
  const old = exportState(a,k); importState(b,k,old);
  put(a,k,'task','edited');
  changeState(b,k,{name:'task',value:null,agent:'B',deleted:true});
  assert.deepEqual(importState(a,k,exportState(b,k)).conflicts,['task']);
  importState(b,k,exportState(a,k));
  const conflict = getState(a,k,'task');
  assert.deepEqual(getState(b,k,'task'),conflict);
  assert.equal(conflict.status,'conflict');
  assert.throws(() => put(a,k,'task','quiet overwrite'),{code:'CONFLICT'});
  const expected = conflict.heads.map(h => h.id);
  assert.throws(() => changeState(a,k,{name:'task',value:'retry',agent:'A',expected:expected.slice(1)}),{code:'STALE'});
  changeState(a,k,{name:'task',value:null,deleted:true,agent:'A',expected});
  importState(b,k,exportState(a,k)); importState(b,k,old);
  assert.equal(getState(b,k,'task').status,'absent');
  assert.equal(getState(b,k,'task').heads.length,1);
});
test('wrong keys, bad tags and truncated snapshots preserve committed state',t => {
  const a = store(t), b = store(t), k = key();
  put(a,k,'keep',42); put(b,k,'foreign',1);
  const s = exportState(b,k);
  for (const bytes of [s.subarray(0,20),Buffer.from(s),exportState(store(t),key())]) {
    if (bytes.length === s.length) bytes[bytes.length-1] ^= 1;
    assert.throws(() => importState(a,k,bytes));
  }
  assert.equal(getState(a,k,'keep').heads[0].value,42);
  assert.equal(getState(a,k,'foreign').status,'absent');
  assert.throws(() => put(a,key(),'keep',0),{code:'STATE_AUTH'});
});
test('a crashed transaction rolls back and a later writer can commit',t => {
  const dir = home(t), k = key(), db = openStore(dir);
  put(db,k,'x',1); db.close();
  const crash = spawnSync(process.execPath,['--input-type=module','-e',
    "import { DatabaseSync } from 'node:sqlite'; const db=new DatabaseSync(process.argv[1]); db.exec('BEGIN IMMEDIATE; DELETE FROM state'); process.exit(23)",join(dir,'store.sqlite')]);
  assert.equal(crash.status,23);
  const recovered = openStore(dir);
  try { assert.equal(getState(recovered,k,'x').heads[0].value,1); put(recovered,k,'y',2); }
  finally { recovered.close(); }
});
test('concurrent CLI processes preserve all updates in a new store',async t => {
  const dir = home(t), secret = join(dir,'test.secret'), input = join(dir,'input.json');
  writeNew(secret,groupKey()); writeFileSync(input,'123');
  const env = {...process.env,ORCH_HOME:join(dir,'peer'),ORCH_KEY_FILE:secret};
  const keys = ['one','two','three','four','five','six'];
  await Promise.all(keys.map(n => promisify(execFile)(process.execPath,[cli,'state-put',n,input],{env})));
  const db = openStore(env.ORCH_HOME);
  try { for (const n of keys) assert.equal(getState(db,loadKey(readFileSync(secret)),n).heads[0].value,123); }
  finally { db.close(); }
});
test('foreign SQLite schema and corrupt stores are preserved for recovery',t => {
  const dir = home(t), path = join(dir,'store.sqlite');
  const foreign = new DatabaseSync(path);
  foreign.exec('CREATE TABLE unrelated(id)'); foreign.close(); chmodSync(path,0o600);
  assert.throws(() => openStore(dir),{code:'STORE_VERSION'});
  writeFileSync(path,'damaged SQLite file');
  assert.throws(() => openStore(dir),{code:'STORE_CORRUPT'});
  assert.equal(readFileSync(path,'utf8'),'damaged SQLite file');
});
test('unsafe POSIX home is rejected',{skip:process.platform === 'win32'},t => {
  const dir = join(home(t),'shared');
  mkdirSync(dir); chmodSync(dir,0o755);
  assert.throws(() => openStore(dir),{code:'PERMISSIONS'});
});
test('private file publication refuses an existing path',t => {
  const path = join(home(t),'out');
  writeNew(path,'first');
  assert.throws(() => writeNew(path,'second'),{code:'EEXIST'});
  assert.equal(readFileSync(path,'utf8'),'first');
});
test('oversized values and stale compare-and-set leave the last revision intact',t => {
  const db = store(t), k = key();
  const initial = put(db,k,'first','small');
  assert.throws(() => put(db,k,'first','x'.repeat(300000)),{code:'LIMIT'});
  assert.throws(() => changeState(db,k,{name:'first',agent:'A',value:2,expected:[]}),{code:'STALE'});
  assert.deepEqual(getState(db,k,'first'),initial);
});

test('disk capacity error rolls back the encrypted write and releases the transaction',t => {
  const db = store(t), k = key();
  put(db,k,'task','original');
  const pages = db.prepare('PRAGMA page_count').get().page_count;
  db.exec('PRAGMA max_page_count=' + pages);
  assert.throws(() => put(db,k,'task','x'.repeat(120000)),{code:'DISK_FULL'});
  assert.equal(getState(db,k,'task').heads[0].value,'original');
  assert.equal(db.isTransaction,false);
  put(db,k,'task','restored');
});

test('writer contention yields a retryable error and permits a later write',t => {
  const dir = home(t), k = key();
  const owner = openStore(dir), peer = openStore(dir);
  try {
    peer.exec('PRAGMA busy_timeout=25');
    owner.exec('BEGIN IMMEDIATE');
    assert.throws(() => put(peer,k,'x',1),{code:'STORE_BUSY'});
    owner.exec('COMMIT');
    put(peer,k,'x',1);
    assert.equal(getState(owner,k,'x').heads[0].value,1);
  } finally { owner.close(); peer.close(); }
});

