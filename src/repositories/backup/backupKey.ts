import type { ZodType } from 'zod';
import {
  bookMetaSchema,
  bookOrderSchema,
  bookmarksSchema,
  chapterChunkSchema,
  chapterEntrySchema,
  progressSchema,
  settingsSchema,
  tocSchema,
  type BookId,
} from '@/shared/domain';
import { bookIdFromKey, bookPrefix, rootKey } from '@/storage';

/** What a backed-up key is, and the schema its value must pass. */
export type BackupKey =
  | { kind: 'order'; schema: ZodType }
  | { kind: 'settings'; schema: ZodType }
  | { kind: 'book'; id: BookId; name: string; schema: ZodType }
  | { kind: 'chapter'; id: BookId; chapter: number; schema: ZodType }
  | {
      kind: 'part';
      id: BookId;
      chapter: number;
      part: number;
      schema: ZodType;
    };

const BOOK_VALUES: Readonly<Record<string, ZodType>> = {
  meta: bookMetaSchema,
  toc: tocSchema,
  progress: progressSchema,
  bookmarks: bookmarksSchema,
};

const CHAPTER = /^ch:(\d+)$/;
const PART = /^ch:(\d+):p:(\d+)$/;

/** A book's key by its name after `abk:book:{id}:`; `null` for a name the app never writes. */
function bookValue(id: BookId, name: string): BackupKey | null {
  const value = BOOK_VALUES[name];
  if (value !== undefined) {
    return { kind: 'book', id, name, schema: value };
  }
  const chapter = CHAPTER.exec(name);
  if (chapter) {
    return {
      kind: 'chapter',
      id,
      chapter: Number(chapter[1]),
      schema: chapterEntrySchema,
    };
  }
  const part = PART.exec(name);
  return part
    ? {
        kind: 'part',
        id,
        chapter: Number(part[1]),
        part: Number(part[2]),
        schema: chapterChunkSchema,
      }
    : null;
}

/**
 * The key's kind and schema; `null` for any key the app doesn't write, `abk:schemaVersion`
 * included (the envelope carries the version).
 */
export function backupKey(key: string): BackupKey | null {
  if (key === rootKey('books')) {
    return { kind: 'order', schema: bookOrderSchema };
  }
  if (key === rootKey('settings')) {
    return { kind: 'settings', schema: settingsSchema };
  }
  const id = bookIdFromKey(key);
  return id === null ? null : bookValue(id, key.slice(bookPrefix(id).length));
}
