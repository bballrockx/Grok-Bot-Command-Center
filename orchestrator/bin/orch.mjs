#!/usr/bin/env node
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { authorKey, authorPublic, changeState, exportState, getState, groupKey, importState, install, list, loadKey, makeFeed, openStore, probe, remove, revoke, run, trust, verifyWorkflow } from '../src/index.mjs';
import { check, parseJSON, publicError, readFile, writeNew } from '../src/common.mjs';
import { snapshotLimit } from '../src/state.mjs';

const help = `local-orch · Node 24.14+
  author-key PRIVATE.pem
  author-public PRIVATE.pem PUBLIC.pem
  pack PRIVATE.pem FEED.json MANIFEST_OR_DIR...
  trust NAMESPACE PUBLIC.pem
  revoke NAMESPACE
  install FEED_OR_DIR...
  list
  remove ID@VERSION
  verify WORKFLOW.json BINDINGS.json
  probe WORKFLOW.json BINDINGS.json
  run WORKFLOW.json BINDINGS.json INPUT.json
  group-key NEW.secret
  state-get NAME
  state-put NAME VALUE.json [EXPECTED_HEADS.json]
  state-delete NAME [EXPECTED_HEADS.json]
  state-export NEW.snapshot
  state-import PEER.snapshot

ORCH_HOME selects a private local store. State commands read ORCH_KEY_FILE.
ORCH_AGENT labels local edits. Files written by this CLI must have new names.`;

const counts = {
  'author-key':[1,1], 'author-public':[2,2], pack:[3,258], trust:[2,2], revoke:[1,1],
  install:[1,32], list:[0,0], remove:[1,1], verify:[2,2], probe:[2,2], run:[3,3],
  'group-key':[1,1], 'state-get':[1,1], 'state-put':[2,3], 'state-delete':[1,2],
  'state-export':[1,1], 'state-import':[1,1]
};
const json = (path,limit=2*1024*1024) => parseJSON(readFile(path,limit),'input file');
function expand(paths,max) {
  const out = [];
  for (const path of paths) {
    if (statSync(path).isDirectory()) {
      const files = readdirSync(path,{withFileTypes:true}).filter(f => f.isFile() && f.name.endsWith('.json')).map(f => f.name).sort();
      out.push(...files.map(f => join(path,f)));
    } else out.push(path);
    check(out.length <= max,'LIMIT','Too many feed or manifest files');
  }
  check(out.length,'FORMAT','No JSON files found');
  return out;
}
async function main(cmd,args) {
  if (!cmd || ['help','--help','-h'].includes(cmd)) { process.stdout.write(help + '\n'); return; }
  const bounds = Object.hasOwn(counts,cmd) && counts[cmd];
  check(bounds && args.length >= bounds[0] && args.length <= bounds[1],'USAGE','Invalid command or argument count. Run --help');
  const [a,b,c,...rest] = args;
  const secret = file => readFile(file,8192,true);
  switch (cmd) {
    case 'author-key': writeNew(a,authorKey()); return {created:true};
    case 'author-public': writeNew(b,authorPublic(secret(a))); return {created:true};
    case 'group-key': writeNew(a,groupKey()); return {created:true};
    case 'pack': {
      const files = expand([c,...rest],256);
      writeNew(b,JSON.stringify(makeFeed(secret(a),files.map(f => json(f,8192)))) + '\n');
      return {releases:files.length};
    }
  }
  const db = openStore();
  try {
    switch (cmd) {
      case 'trust': return trust(db,a,readFile(b,8192));
      case 'revoke': return revoke(db,a);
      case 'install': return install(db,expand(args,32).map(f => json(f,4*1024*1024)));
      case 'list': return list(db);
      case 'remove': return remove(db,a);
      case 'verify': return verifyWorkflow(db,json(a),json(b));
      case 'probe': return await probe(db,json(a),json(b));
      case 'run': return await run(db,json(a),json(b),json(c));
    }
    check(process.env.ORCH_KEY_FILE,'KEY_MISSING','Set ORCH_KEY_FILE to the group key file');
    const key = loadKey(secret(process.env.ORCH_KEY_FILE));
    const agent = process.env.ORCH_AGENT || 'local';
    switch (cmd) {
      case 'state-get': return getState(db,key,a);
      case 'state-put': return changeState(db,key,{name:a,value:json(b,256*1024),agent,expected:c && json(c)});
      case 'state-delete': return changeState(db,key,{name:a,value:null,deleted:true,agent,expected:b && json(b)});
      case 'state-export': writeNew(a,exportState(db,key)); return {exported:true};
      case 'state-import': return importState(db,key,readFile(a,snapshotLimit));
    }
  } finally { db.close(); }
}
try {
  const result = await main(process.argv[2],process.argv.slice(3));
  if (result !== undefined) process.stdout.write(JSON.stringify(result,null,2) + '\n');
} catch (err) {
  const {code,message} = publicError(err);
  process.stderr.write(JSON.stringify({error:{code,message}}) + '\n');
  process.exitCode = 1;
}

