import type { BackupCheck } from './checkBackup';

export interface ExportedBackup {
  /** The file in the app's cache, to share. */
  readonly path: string;
  /** Books in it. */
  readonly books: number;
}

/** Backup files (M7 decision 13): export now, read and check one; restore comes in step 8. */
export interface BackupRepository {
  /** Writes every `abk:*` entry, chapter text included and PDFs not, to `cache/abook-backup-<date>.json`. */
  exportTo(now: Date): Promise<ExportedBackup>;
  /** Reads a backup file and checks all of it; writes nothing. */
  read(path: string): Promise<BackupCheck>;
}
