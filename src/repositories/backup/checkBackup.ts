import { backupSchema, type BookId } from '@/shared/domain';
import { noSlice, type TimeSlice } from '@/shared/utils';
import { MIGRATIONS, type Entries, type Migration } from '@/storage';
import { validateEntries } from './validateEntries';

/** Why a backup can't be restored (`file`: it couldn't be read at all); each has its own message. */
export type BackupFailure = 'file' | 'json' | 'envelope' | 'newer' | 'entry';

export interface BackupSummary {
  /** The backup's library, in order. */
  readonly bookIds: readonly BookId[];
  readonly exportedAt: string;
}

/** A backup that passed every check: what `restore` takes. */
export type CheckedBackup = Extract<BackupCheck, { ok: true }>;

export type BackupCheck =
  | { ok: true; entries: Entries; summary: BackupSummary }
  /** `key`: the first entry at fault, for `entry`. */
  | { ok: false; reason: BackupFailure; key?: string };

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** The entries brought from `version` to the newest schema, by the same pure migrations as boot. */
export const migrateBackup = (
  entries: Readonly<Entries>,
  version: number,
  migrations: readonly Migration[] = MIGRATIONS,
): Entries =>
  migrations
    .slice(version)
    .reduce<Entries>((next, migration) => migration.migrate(next), {
      ...entries,
    });

export interface CheckOptions {
  readonly migrations?: readonly Migration[];
  /** Slices the entry checks (M8 step 5); none by default. */
  readonly slice?: TimeSlice;
}

/**
 * Reads a backup file's text and checks all of it, writing nothing (M7 decision 2): JSON, the
 * envelope, a version this app knows, then every entry after migrating it to the current schema.
 */
export async function checkBackup(
  text: string,
  { migrations = MIGRATIONS, slice = noSlice }: CheckOptions = {},
): Promise<BackupCheck> {
  const json = parseJson(text);
  if (json === undefined) {
    return { ok: false, reason: 'json' };
  }
  const envelope = backupSchema.safeParse(json);
  if (!envelope.success) {
    return { ok: false, reason: 'envelope' };
  }
  const { schemaVersion, exportedAt } = envelope.data;
  if (schemaVersion > migrations.length) {
    return { ok: false, reason: 'newer' };
  }
  const entries = migrateBackup(
    envelope.data.entries,
    schemaVersion,
    migrations,
  );
  const check = await validateEntries(entries, slice);
  return check.ok
    ? { ok: true, entries, summary: { bookIds: check.order, exportedAt } }
    : { ok: false, reason: 'entry', key: check.key };
}
