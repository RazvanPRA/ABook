import type { BookId, BookMeta } from '@/shared/domain';

/** A kept book done (or full) for a voice; another voice prepares it again (M9 decision 9). */
export const doneKey = (id: BookId, voiceId: string): string =>
  `${id}|${voiceId}`;

/** Every book whose audio is kept, in library order (M9 decision 3). */
export const keptBookIds = (books: readonly BookMeta[]): BookId[] =>
  books.filter(book => book.keepAudio).map(book => book.id);

/**
 * The kept book to prepare next for `voiceId`, one at a time in library order (M9 decision 7): fully
 * imported, and not done for this voice. `null`: nothing left.
 */
export const nextKeptBook = (
  books: readonly BookMeta[],
  voiceId: string,
  done: ReadonlySet<string>,
): BookMeta | null =>
  books.find(
    book =>
      book.keepAudio &&
      book.status === 'ready' &&
      !done.has(doneKey(book.id, voiceId)),
  ) ?? null;
