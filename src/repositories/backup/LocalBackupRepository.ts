import { bookOrderSchema, type BookId } from '@/shared/domain';
import { logger } from '@/shared/utils';
import {
  CURRENT_SCHEMA_VERSION,
  bookIdFromKey,
  rootKey,
  type Entries,
  type FileStore,
  type KeyValueStore,
} from '@/storage';
import type { BackupRepository, ExportedBackup } from './BackupRepository';
import { checkBackup, type BackupCheck } from './checkBackup';
import { pruneEntries } from './pruneEntries';

const VERSION_KEY = rootKey('schemaVersion');
/** Where a picked backup is copied before it is read; removed right after. */
const RESTORE_FILE = 'abook-restore.json';

/** Every entry but the version, read one book at a time, then the root keys. */
async function readAll(kv: KeyValueStore): Promise<Entries> {
  const groups = new Map<BookId | null, string[]>();
  for (const key of await kv.getAllKeys()) {
    if (key !== VERSION_KEY) {
      const id = bookIdFromKey(key);
      groups.set(id, [...(groups.get(id) ?? []), key]);
    }
  }
  const entries: Entries = {};
  for (const keys of groups.values()) {
    for (const [key, value] of Object.entries(await kv.getMany(keys))) {
      if (value !== null) {
        entries[key] = value;
      }
    }
  }
  return entries;
}

const booksIn = (entries: Entries): number => {
  const order = bookOrderSchema.safeParse(
    JSON.parse(entries[rootKey('books')] ?? '[]'),
  );
  return order.success ? order.data.length : 0;
};

interface Stores {
  kv: KeyValueStore;
  files: FileStore;
}

/** Every entry that would restore, at the current version, in a dated file of the cache. */
async function exportTo(
  { kv, files }: Stores,
  now: Date,
): Promise<ExportedBackup> {
  const { entries, dropped } = pruneEntries(await readAll(kv));
  if (dropped.length > 0) {
    logger.warn('backup: entries left out, they would not restore', {
      dropped,
    });
  }
  // Boot migrated the store, so it is at the current version
  const backup = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    entries,
  };
  const path = `${files.cacheDir()}/abook-backup-${backup.exportedAt.slice(0, 10)}.json`;
  await files.writeText(path, JSON.stringify(backup));
  return { path, books: booksIn(entries) };
}

/** A picked document is a content:// URI: copied like a picked PDF (M3), read, then removed. */
async function read(files: FileStore, uri: string): Promise<BackupCheck> {
  const copy = `${files.cacheDir()}/${RESTORE_FILE}`;
  try {
    await files.copy(uri, copy);
    return checkBackup(await files.readText(copy));
  } catch (error) {
    logger.warn('backup: the file could not be read', error);
    return { ok: false, reason: 'file' };
  } finally {
    await files.remove(copy).catch(() => undefined);
  }
}

/** One `setMany` of the backup (with `abk:books`), then `removeMany` of the rest (decision 8). */
async function restore(kv: KeyValueStore, entries: Entries): Promise<void> {
  const before = await kv.getAllKeys();
  await kv.setMany({
    ...entries,
    [VERSION_KEY]: String(CURRENT_SCHEMA_VERSION),
  });
  await kv.removeMany(
    before.filter(key => key !== VERSION_KEY && !(key in entries)),
  );
}

/** `BackupRepository` over the key-value store and the app's cache directory. */
export const createLocalBackupRepository = (
  stores: Stores,
): BackupRepository => ({
  exportTo: now => exportTo(stores, now),
  read: uri => read(stores.files, uri),
  restore: entries => restore(stores.kv, entries),
});
