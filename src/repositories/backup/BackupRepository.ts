import type { Entries } from '@/storage';
import type { BackupCheck } from './checkBackup';

export interface ExportedBackup {
  /** The file in the app's cache, to share. */
  readonly path: string;
  /** Books in it. */
  readonly books: number;
}

/** Backup files (M7 decision 13): export, read and check, restore. */
export interface BackupRepository {
  /** Writes every `abk:*` entry, chapter text included and PDFs not, to `cache/abook-backup-<date>.json`. */
  exportTo(now: Date): Promise<ExportedBackup>;
  /**
   * Reads a backup (a path or a picked `content://` URI, copied to the cache first) and checks all
   * of it; writes nothing to the library.
   */
  read(uri: string): Promise<BackupCheck>;
  /**
   * Replaces the library with checked entries (M7 decision 8): first one `setMany` of them all,
   * `abk:books` included, then `removeMany` of the keys they don't have. A crash in between leaves
   * only orphans, which the boot sweep removes with their PDFs.
   */
  restore(entries: Entries): Promise<void>;
}
