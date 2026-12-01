import { bookOrderSchema, toChapterIndex, type BookId } from '@/shared/domain';
import { chapterKey, rootKey, type Entries } from '@/storage';
import { backupKey } from './backupKey';
import { validateEntries } from './validateEntries';

/** `abk:books` without `id`: it is listed but has no valid meta. */
function unlist(entries: Entries, id: BookId): void {
  const key = rootKey('books');
  const order = bookOrderSchema.safeParse(JSON.parse(entries[key] ?? '[]'));
  entries[key] = JSON.stringify(
    order.success ? order.data.filter(listed => listed !== id) : [],
  );
}

/**
 * Leaves out the key `validateEntries` named. A named key that is absent is a missing part (its
 * chapter's manifest goes; its other parts then go as orphans) or a missing meta (the book is
 * unlisted; its keys then go as orphans).
 */
function leaveOut(entries: Entries, key: string): void {
  if (key in entries) {
    delete entries[key];
    return;
  }
  const kind = backupKey(key);
  if (kind?.kind === 'part') {
    delete entries[chapterKey(kind.id, toChapterIndex(kind.chapter))];
  } else if (kind?.kind === 'book') {
    unlist(entries, kind.id);
  }
}

/**
 * What a backup may hold of the stored entries: whatever `validateEntries` would refuse is left out
 * (an unreadable value, an orphan key, a chapter missing a part, a listed book without its meta),
 * one key at a time, so the exported file always restores. Returns the keys left out.
 */
export function pruneEntries(stored: Readonly<Entries>): {
  entries: Entries;
  dropped: string[];
} {
  const entries: Entries = { ...stored };
  const dropped: string[] = [];
  // Each round removes a key or a listed id, so it ends within this many rounds
  for (let round = 0; round <= 2 * Object.keys(stored).length + 1; round += 1) {
    const check = validateEntries(entries);
    if (check.ok) {
      break;
    }
    dropped.push(check.key);
    leaveOut(entries, check.key);
  }
  return { entries, dropped };
}
