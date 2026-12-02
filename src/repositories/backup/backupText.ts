import { noSlice, type TimeSlice } from '@/shared/utils';
import type { Entries } from '@/storage';

export interface BackupFile {
  readonly schemaVersion: number;
  readonly exportedAt: string;
  readonly entries: Readonly<Entries>;
}

/**
 * The same text as `JSON.stringify(backup)`, built one entry at a time with slices between them
 * (M8 step 5): one stringify of a 9 MB library held the JS thread in a single block.
 */
export async function backupText(
  { schemaVersion, exportedAt, entries }: BackupFile,
  slice: TimeSlice = noSlice,
): Promise<string> {
  const pairs: string[] = [];
  for (const [key, value] of Object.entries(entries)) {
    pairs.push(`${JSON.stringify(key)}:${JSON.stringify(value)}`);
    await slice();
  }
  const head = JSON.stringify({ schemaVersion, exportedAt }).slice(0, -1);
  return `${head},"entries":{${pairs.join(',')}}}`;
}
