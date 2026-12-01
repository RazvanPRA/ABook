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
import type { BackupRepository } from './BackupRepository';
import { checkBackup } from './checkBackup';
import { pruneEntries } from './pruneEntries';

const VERSION_KEY = rootKey('schemaVersion');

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

/** `BackupRepository` over the key-value store and the app's cache directory. */
export const createLocalBackupRepository = ({
  kv,
  files,
}: {
  kv: KeyValueStore;
  files: FileStore;
}): BackupRepository => ({
  async exportTo(now) {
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
  },

  async read(path) {
    try {
      return checkBackup(await files.readText(path));
    } catch (error) {
      logger.warn('backup: the file could not be read', error);
      return { ok: false, reason: 'file' };
    }
  },
});
