import { DatabaseSync } from 'node:sqlite';
import { closeSync, lstatSync, mkdirSync, openSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { check, publicError } from './common.mjs';

export function defaultHome() {
  if (process.env.ORCH_HOME) return resolve(process.env.ORCH_HOME);
  if (process.platform === 'win32') return join(process.env.LOCALAPPDATA || homedir(), 'local-orchestrator');
  if (process.platform === 'darwin') return join(homedir(), 'Library', 'Application Support', 'local-orchestrator');
  return join(process.env.XDG_STATE_HOME || join(homedir(), '.local', 'state'), 'local-orchestrator');
}
export function transaction(db, work) {
  try {
    db.exec('BEGIN IMMEDIATE');
    try { const result = work(); db.exec('COMMIT'); return result; }
    catch (err) { if (db.isTransaction) db.exec('ROLLBACK'); throw err; }
  } catch (err) { throw publicError(err); }
}
export function openStore(home = defaultHome()) {
  let db;
  try {
    mkdirSync(home, { recursive: true, mode: 0o700 });
    const dir = lstatSync(home);
    check(dir.isDirectory(), 'PERMISSIONS', 'Store home must be a private directory');
    if (process.platform !== 'win32') check((dir.mode & 0o077) === 0, 'PERMISSIONS', 'Restrict store home permissions to the owner (chmod 700)');
    const path = join(home, 'store.sqlite');
    try { closeSync(openSync(path, 'wx', 0o600)); } catch (err) { if (err.code !== 'EEXIST') throw err; }
    const stat = lstatSync(path);
    check(stat.isFile() && (process.platform === 'win32' || (stat.mode & 0o077) === 0), 'PERMISSIONS', 'Store must be an owner-private regular file');
    db = new DatabaseSync(path, { timeout: 3000, allowExtension: false });
    db.exec('PRAGMA synchronous=FULL; PRAGMA trusted_schema=OFF; PRAGMA foreign_keys=ON');
    transaction(db, () => {
      const version = db.prepare('PRAGMA user_version').get().user_version;
      const app = db.prepare('PRAGMA application_id').get().application_id;
      if (version === 1 && app === 1280266801) return;
      check(version === 0 && app === 0 && !db.prepare('SELECT 1 FROM sqlite_schema LIMIT 1').get(), 'STORE_VERSION', 'Unsupported store format. Open with a matching version or restore into a fresh home');
      db.exec(`
        CREATE TABLE trust (namespace TEXT PRIMARY KEY, pem TEXT NOT NULL);
        CREATE TABLE plugins (ref TEXT PRIMARY KEY, namespace TEXT NOT NULL REFERENCES trust ON DELETE CASCADE, digest TEXT NOT NULL, body TEXT NOT NULL);
        CREATE TABLE state (id INTEGER PRIMARY KEY CHECK(id=1), sealed BLOB NOT NULL);
        PRAGMA application_id=1280266801;
        PRAGMA user_version=1;
      `);
    });
    return db;
  } catch (err) { db?.close(); throw publicError(err); }
}

