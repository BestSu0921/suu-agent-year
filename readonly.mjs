import { lstatSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export function localPath(path) {
  if (!path || !isAbsolute(path) || /^[/\\]{2}/.test(path)) return false;
  const resolved = resolve(path);
  if (lstatSync(resolved, { throwIfNoEntry: false })?.isSymbolicLink()) return false;
  // Walk up to the nearest existing ancestor and verify its real path stays local (not UNC).
  // This allows OS-level symlinks such as /var -> /private/var and /tmp -> /private/tmp on macOS.
  for (let p = resolved; ; p = dirname(p)) {
    try {
      const real = realpathSync(p);
      return !/^[/\\]{2}/.test(real);
    } catch {
      const parent = dirname(p);
      if (parent === p) return true;
    }
  }
}

export function readOnlyDb(sqlite, path) {
  if (!localPath(path)) throw Error('Untrusted location');
  const uri = pathToFileURL(path);
  uri.searchParams.set('mode', 'ro');
  // With no journal, immutable prevents SQLite creating -wal and -shm for closed databases.
  const wal = lstatSync(path + '-wal', { throwIfNoEntry: false });
  const shm = lstatSync(path + '-shm', { throwIfNoEntry: false });
  if (wal?.isSymbolicLink() || shm?.isSymbolicLink() || (wal?.size && !shm?.isFile())) throw Error('Busy journal');
  if (!wal?.size) uri.searchParams.set('immutable', '1');
  const db = new sqlite.DatabaseSync(uri.href, { readOnly: true, allowExtension: false });
  db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; PRAGMA temp_store=MEMORY');
  return db;
}
