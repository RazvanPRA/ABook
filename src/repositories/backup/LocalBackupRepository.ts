import { bookOrderSchema, type BookId } from '@/shared/domain';
import {
  createTimeSlicer,
  logger,
  perfLog,
  type TimeSlicerOptions,
} from '@/shared/utils';
import {
  CURRENT_SCHEMA_VERSION,
  bookIdFromKey,
  rootKey,
  type Entries,
  type FileStore,
  type KeyValueStore,
} from '@/storage';
import type { BackupRepository, ExportedBackup } from './BackupRepository';
import { backupText } from './backupText';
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

/** How long checks run before letting the UI in (M8 step 5); the real clock and timer by default. */
export type BackupTiming = Pick<TimeSlicerOptions, 'now' | 'pause'>;

/** Milliseconds since `from`, by the timing's clock. */
const since = (timing: BackupTiming, from: number) =>
  (timing.now ?? Date.now)() - from;

/** Every entry that would restore, at the current version, in a dated file of the cache. */
async function exportTo(
  { kv, files }: Stores,
  timing: BackupTiming,
  now: Date,
): Promise<ExportedBackup> {
  const began = (timing.now ?? Date.now)();
  const stored = await readAll(kv);
  const readMs = since(timing, began);
  const slice = createTimeSlicer(timing);
  const { entries, dropped } = await pruneEntries(stored, slice);
  const checked = since(timing, began);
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
  const text = await backupText(backup, slice);
  await files.writeText(path, text);
  perfLog.mark('backupExport', {
    entries: Object.keys(entries).length,
    bytes: text.length,
    readMs,
    checkMs: checked - readMs,
    ms: since(timing, began),
  });
  return { path, books: booksIn(entries) };
}

/** A picked document is a content:// URI: copied like a picked PDF (M3), read, then removed. */
async function read(
  files: FileStore,
  timing: BackupTiming,
  uri: string,
): Promise<BackupCheck> {
  const copy = `${files.cacheDir()}/${RESTORE_FILE}`;
  try {
    const began = (timing.now ?? Date.now)();
    await files.copy(uri, copy);
    const text = await files.readText(copy);
    const loaded = since(timing, began);
    const check = await checkBackup(text, { slice: createTimeSlicer(timing) });
    perfLog.mark('backupRead', {
      bytes: text.length,
      loadMs: loaded,
      checkMs: since(timing, began) - loaded,
      ok: String(check.ok),
    });
    return check;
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
  timing: BackupTiming = {},
): BackupRepository => ({
  exportTo: now => exportTo(stores, timing, now),
  read: uri => read(stores.files, timing, uri),
  restore: entries => restore(stores.kv, entries),
});
