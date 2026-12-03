import {
  bookOrderSchema,
  chapterPartsManifestSchema,
  toChapterIndex,
  type BookId,
} from '@/shared/domain';
import { noSlice, type TimeSlice } from '@/shared/utils';
import { bookKey, chapterKey, rootKey, type Entries } from '@/storage';
import { backupKey, type BackupKey } from './backupKey';
import { isValidEntry, parsed } from './entryValue';

export type EntriesCheck =
  | { ok: true; order: BookId[] }
  /** The first key that is unknown, invalid, or doesn't fit with the others. */
  | { ok: false; key: string };

/** The part count of a chapter stored in parts; 0 for a whole (or missing) chapter. */
const partsOf = (entries: Readonly<Entries>, id: BookId, chapter: number) =>
  parsed(
    entries[chapterKey(id, toChapterIndex(chapter))],
    chapterPartsManifestSchema,
  )?.parts ?? 0;

interface Library {
  readonly entries: Readonly<Entries>;
  /** The books of `abk:books`. */
  readonly listed: ReadonlySet<BookId>;
}

/** A key whose place in the library doesn't hold; `null` when it fits. */
function misplaced(
  { entries, listed }: Library,
  key: string,
  kind: BackupKey,
): string | null {
  if (kind.kind === 'order' || kind.kind === 'settings') {
    return null;
  }
  if (!listed.has(kind.id)) {
    return key; // a book key of a book that isn't in the library: an orphan
  }
  if (kind.kind === 'part') {
    return kind.part < partsOf(entries, kind.id, kind.chapter) ? null : key;
  }
  if (kind.kind === 'chapter') {
    const index = toChapterIndex(kind.chapter);
    const parts = partsOf(entries, kind.id, kind.chapter);
    const missing = Array.from({ length: parts }, (_, k) =>
      chapterKey(kind.id, index, k),
    ).find(part => entries[part] === undefined);
    return missing ?? null;
  }
  return null;
}

/**
 * How the entries fit together, once each value passed `isValidEntry`: every listed book has a
 * meta, every book key belongs to a listed book, and a chapter stored in parts has all of them. A
 * missing `abk:books` is an empty library. Cheap: it parses only the order and the manifests.
 */
export function checkStructure(entries: Readonly<Entries>): EntriesCheck {
  const order = parsed(entries[rootKey('books')], bookOrderSchema) ?? [];
  const unlisted = order.find(id => entries[bookKey(id, 'meta')] === undefined);
  if (unlisted !== undefined) {
    return { ok: false, key: bookKey(unlisted, 'meta') };
  }
  const library: Library = { entries, listed: new Set(order) };
  for (const key of Object.keys(entries)) {
    const kind = backupKey(key);
    const wrong = kind === null ? key : misplaced(library, key, kind);
    if (wrong !== null) {
      return { ok: false, key: wrong };
    }
  }
  return { ok: true, order };
}

/**
 * Checks a backup's entries before anything is written (M7 decision 2): every key is one the app
 * writes and its value passes its schema, then `checkStructure`. The value checks run in slices
 * (M8 step 5), so a big backup doesn't freeze the UI.
 */
export async function validateEntries(
  entries: Readonly<Entries>,
  slice: TimeSlice = noSlice,
): Promise<EntriesCheck> {
  for (const [key, raw] of Object.entries(entries)) {
    if (!isValidEntry(key, raw)) {
      return { ok: false, key };
    }
    await slice();
  }
  return checkStructure(entries);
}
