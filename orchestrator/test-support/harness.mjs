import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { authorKey, authorPublic, install, makeFeed, openStore, trust } from '../src/index.mjs';
export const example = name => JSON.parse(readFileSync(new URL('../examples/' + name,import.meta.url)));
export function home(t) {
  const dir = mkdtempSync(join(tmpdir(),'orch-test-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  return dir;
}
export function store(t) {
  const dir = mkdtempSync(join(tmpdir(),'orch-db-'));
  const db = openStore(dir);
  t.after(() => { db.close(); rmSync(dir,{recursive:true,force:true}); });
  return db;
}
export const keys = () => { const secret = authorKey(); return {secret,pub:authorPublic(secret)}; };
export const manifest = (overrides={}) => ({api:1,id:'demo.echo',version:'1.0.0',platforms:['linux','darwin','win32'],driver:'webhook',input:'text@1',output:'text@1',...overrides});
export function seed(db,manifests) {
  const {secret,pub} = keys();
  for (const ns of new Set(manifests.map(m => m.id.split('.')[0]))) trust(db,ns,pub);
  return install(db,[makeFeed(secret,manifests)]);
}

