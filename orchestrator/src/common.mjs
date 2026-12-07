import { openSync, closeSync, fstatSync, readSync, writeFileSync, fsyncSync, linkSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';

export class OrchError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
export function check(ok, code, message) {
  if (!ok) throw new OrchError(code, message);
}
export const record = x => x !== null && typeof x === 'object' && !Array.isArray(x);
export function fields(x, allowed, label) {
  check(record(x) && Object.keys(x).every(k => allowed.includes(k)), 'FORMAT', 'Unexpected fields in ' + label);
}
export function parseJSON(bytes, label = 'JSON') {
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { throw new OrchError('FORMAT', 'Invalid UTF-8 JSON in ' + label); }
}
export function jsonBytes(value, max) {
  function validate(v, depth) {
    check(depth <= 64, 'LIMIT', 'JSON nesting exceeds 64 levels');
    if (Array.isArray(v) || record(v)) {
      check(Array.isArray(v) || [Object.prototype, null].includes(Object.getPrototypeOf(v)), 'FORMAT', 'Expected plain JSON');
      for (const x of Object.values(v)) validate(x, depth + 1);
    } else {
      check(v === null || ['string','boolean'].includes(typeof v) || Number.isFinite(v), 'FORMAT', 'Expected a finite JSON value');
    }
  }
  validate(value, 0);
  const data = Buffer.from(JSON.stringify(value));
  check(data.length <= max, 'LIMIT', 'JSON exceeds the byte limit');
  return data;
}
export function bytes64(value, size, label) {
  check(typeof value === 'string' && value.length <= 4 * Math.ceil(size / 3), 'FORMAT', 'Invalid ' + label);
  const raw = Buffer.from(value, 'base64');
  check(raw.toString('base64') === value && raw.length <= size, 'FORMAT', 'Invalid base64 in ' + label);
  return raw;
}
export function readFile(path, limit, secret = false) {
  const fd = openSync(path, 'r');
  try {
    const stat = fstatSync(fd);
    check(stat.isFile() && stat.size <= limit, 'LIMIT', 'Expected a regular file within the size limit');
    if (secret && process.platform !== 'win32') check((stat.mode & 0o077) === 0, 'PERMISSIONS', 'Restrict key file permissions to the owner (chmod 600)');
    const buf = Buffer.alloc(stat.size + 1);
    let pos = 0;
    while (pos < buf.length) {
      const n = readSync(fd, buf, pos, buf.length - pos, null);
      if (!n) break;
      pos += n;
    }
    check(pos === stat.size, 'IO_CHANGED', 'Input changed while reading. Retry with a stable copy');
    return buf.subarray(0, pos);
  } finally { closeSync(fd); }
}
// Publish only a fully written new file. A racing second exporter cannot replace it.
export function writeNew(path, data) {
  const tmp = join(dirname(path), '.orch-' + randomUUID() + '.tmp');
  const fd = openSync(tmp, 'wx', 0o600);
  try {
    try { writeFileSync(fd, data); fsyncSync(fd); } finally { closeSync(fd); }
    linkSync(tmp, path);
  } finally { unlinkSync(tmp); }
  if (process.platform !== 'win32') {
    // POSIX directories can be flushed after publishing a new name.
    try {
      const parent = openSync(dirname(path), 'r');
      try { fsyncSync(parent); } finally { closeSync(parent); }
    } catch {
      throw new OrchError('PUBLISH_UNCERTAIN', 'Output was linked but directory sync failed. Verify the existing file before retrying');
    }
  }
}
export function publicError(err) {
  if (err instanceof OrchError) return err;
  const sqlite = Number(err.errcode) & 255;
  if ([5,6].includes(sqlite)) return new OrchError('STORE_BUSY', 'A writer holds the store lock. Retry after it finishes');
  if ([11,26].includes(sqlite)) return new OrchError('STORE_CORRUPT', 'Store is unreadable. Preserve it and recover a backup into a fresh home');
  if (['ENOSPC','EDQUOT'].includes(err.code) || sqlite === 13) return new OrchError('DISK_FULL', 'Free disk space and retry');
  if (['EACCES','EPERM','EROFS'].includes(err.code) || [3,8,14].includes(sqlite)) return new OrchError('PERMISSIONS', 'Check directory ownership, ACLs and write access');
  if (err.code === 'ENOENT') return new OrchError('MISSING', 'A required input file or parent directory is missing');
  if (err.code === 'EEXIST') return new OrchError('EXISTS', 'Output already exists. Choose a new path');
  if (['ENOTSUP','EOPNOTSUPP','ENOSYS','EXDEV'].includes(err.code)) return new OrchError('FILESYSTEM', 'Choose a local filesystem with hard-link support for new key, feed or snapshot files');
  if (err.code === 'ERR_SQLITE_ERROR') return new OrchError('STORE_IO', 'SQLite operation failed. Check the local disk and preserve the store');
  return new OrchError('IO', 'Operation failed. Check input files, local filesystem support and permissions');
}

