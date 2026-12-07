import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { authorKey, authorPublic, changeState, exportState, getState, groupKey, importState, install, loadKey, makeFeed, openStore, probe, run, trust, verifyWorkflow } from '../src/index.mjs';
import { fixture } from './fixture.mjs';

const read = name => JSON.parse(readFileSync(new URL(name,import.meta.url)));
const temp = mkdtempSync(join(tmpdir(),'orch-demo-'));
const peerA = openStore(join(temp,'a')), peerB = openStore(join(temp,'b'));
const service = await fixture();
try {
  const manifests = readdirSync(new URL('./manifests/',import.meta.url)).map(f => read('./manifests/' + f));
  const signer = authorKey();
  for (const namespace of ['local','orbital']) trust(peerA,namespace,authorPublic(signer));
  const registry = install(peerA,[makeFeed(signer,manifests)]);
  const bindings = read('./bindings.json');
  for (const b of Object.values(bindings)) b.url = service.origin + new URL(b.url).pathname;
  const retrieval = read('./retrieve.json');
  const verified = verifyWorkflow(peerA,retrieval,bindings);
  const liveChecks = await probe(peerA,retrieval,bindings);
  const receipt = await run(peerA,retrieval,bindings,read('./question.json'));
  assert.equal(receipt.received,1);
  const status = await run(peerA,read('./orbital-status.json'),bindings,{});
  assert.equal(status.structuredContent.fixture,true);
  const key = loadKey(groupKey());
  changeState(peerA,key,{name:'retrieval',value:receipt,agent:'worker-a'});
  const merged = importState(peerB,key,exportState(peerA,key));
  assert.deepEqual(getState(peerB,key,'retrieval').heads[0].value,receipt);
  console.log(JSON.stringify({services:'loopback fixtures',registry,verified,liveChecks,receipt,
    orbital:status.structuredContent,encryptedPeerSync:merged},null,2));
} finally { peerA.close(); peerB.close(); await service.close(); rmSync(temp,{recursive:true,force:true}); }

