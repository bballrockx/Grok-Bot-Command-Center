import test from 'node:test';
import assert from 'node:assert/strict';
import { authorPublic, install, list, makeFeed, remove, revoke, trust } from '../src/index.mjs';
import { keys, manifest, store } from '../test-support/harness.mjs';

test('independent publishers and mirrors aggregate offline and deduplicate',t => {
  const db = store(t), a = keys(), b = keys();
  trust(db,'demo',a.pub); trust(db,'second',b.pub);
  const one = makeFeed(a.secret,[manifest()]), two = makeFeed(b.secret,[manifest({id:'second.echo'})]);
  assert.deepEqual(install(db,[one,two,one]),{added:2,existing:1});
  assert.deepEqual(list(db).map(x => x.ref),['demo.echo@1.0.0','second.echo@1.0.0']);
  assert.equal(remove(db,'demo.echo@1.0.0').removed,1);
  assert.equal(list(db).length,1);
});
test('unknown publisher, tampering and namespace impersonation are rejected',t => {
  const db = store(t), a = keys(), b = keys(), feed = makeFeed(a.secret,[manifest()]);
  assert.throws(() => install(db,[feed]),{code:'UNTRUSTED'});
  trust(db,'demo',b.pub);
  assert.throws(() => install(db,[feed]),{code:'SIGNATURE'});
  const signed = makeFeed(b.secret,[manifest()]);
  signed.entries[0].payload = Buffer.from(JSON.stringify(manifest({version:'2.0.0'}))).toString('base64');
  assert.throws(() => install(db,[signed]),{code:'SIGNATURE'});
  assert.equal(list(db).length,0);
});
test('same-version disagreement rolls back every feed in a batch',t => {
  const db = store(t), k = keys(); trust(db,'demo',k.pub);
  const first = makeFeed(k.secret,[manifest(),manifest({id:'demo.other'})]);
  const fork = makeFeed(k.secret,[manifest({output:'object@1'})]);
  assert.throws(() => install(db,[first,fork]),{code:'RELEASE_CONFLICT'});
  assert.deepEqual(list(db),[]);
});
test('publisher rotation is explicit and revocation removes installed releases',t => {
  const db = store(t), a = keys(), b = keys();
  assert.deepEqual(trust(db,'demo',a.pub),trust(db,'demo',a.pub));
  install(db,[makeFeed(a.secret,[manifest()])]);
  assert.throws(() => trust(db,'demo',b.pub),{code:'TRUST_CONFLICT'});
  revoke(db,'demo'); assert.deepEqual(list(db),[]);
  trust(db,'demo',b.pub);
  assert.throws(() => install(db,[makeFeed(a.secret,[manifest()])]),{code:'SIGNATURE'});
});
test('manifest validation rejects executable fields, invalid contracts and malformed keys',() => {
  const k = keys();
  for (const patch of [{command:'anything'},{api:2},{input:'text@2'},{version:'latest'},{platforms:[]},{driver:'shell'},{driver:'ollama-embed',output:'text@1'},{id:['demo.echo']}])
    assert.throws(() => makeFeed(k.secret,[manifest(patch)]));
  assert.throws(() => authorPublic('arbitrary input'),{code:'KEY_FORMAT'});
});

