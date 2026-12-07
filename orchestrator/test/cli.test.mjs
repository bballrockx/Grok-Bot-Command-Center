import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fixture } from '../examples/fixture.mjs';
import { example, home } from '../test-support/harness.mjs';

const execute = promisify(execFile);
const root = fileURLToPath(new URL('../',import.meta.url));
test('documented CLI publishes, installs, verifies, runs and exchanges encrypted snapshots',async t => {
  const dir = home(t), services = await fixture();
  t.after(services.close);
  const p = name => join(dir,name);
  const env = {...process.env,ORCH_HOME:p('a'),ORCH_KEY_FILE:p('group.secret'),ORCH_AGENT:'A'};
  async function cli(...args) {
    const {stdout} = await execute(process.execPath,['bin/orch.mjs',...args],{cwd:root,env});
    return JSON.parse(stdout);
  }
  await cli('author-key',p('author.pem'));
  await cli('author-public',p('author.pem'),p('public.pem'));
  await cli('trust','local',p('public.pem')); await cli('trust','orbital',p('public.pem'));
  await cli('pack',p('author.pem'),p('feed.json'),'examples/manifests');
  assert.deepEqual(await cli('install',p('feed.json')),{added:6,existing:0});
  assert.equal((await cli('list')).length,6);
  const bindings = example('bindings.json');
  for (const b of Object.values(bindings)) b.url = services.origin + new URL(b.url).pathname;
  writeFileSync(p('bindings.json'),JSON.stringify(bindings));
  assert.equal((await cli('verify','examples/retrieve.json',p('bindings.json'))).length,3);
  assert.equal((await cli('probe','examples/retrieve.json',p('bindings.json'))).length,3);
  const receipt = await cli('run','examples/retrieve.json',p('bindings.json'),'examples/question.json');
  assert.equal(receipt.received,1);
  writeFileSync(p('value.json'),JSON.stringify(receipt));
  await cli('group-key',env.ORCH_KEY_FILE);
  await cli('state-put','result',p('value.json'));
  await cli('state-export',p('a.snapshot'));
  env.ORCH_HOME = p('b');
  assert.equal((await cli('state-import',p('a.snapshot'))).added,1);
  assert.equal((await cli('state-get','result')).heads[0].value.received,1);
  assert.equal((await cli('state-delete','result')).status,'absent');
  await assert.rejects(cli('state-export',p('a.snapshot')),err => JSON.parse(err.stderr.trim().split('\n').at(-1)).error.code === 'EXISTS');
});

