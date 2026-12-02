import type { BookId, BookMeta } from '@/shared/domain';

/** A kept book done (or full) for a voice; every Kokoro voice prepares it (M9 step 6c). */
export const doneKey = (id: BookId, voiceId: string): string =>
  `${id}|${voiceId}`;

/**
 * Every fully imported book, in library order: Kokoro keeps the audio of each (M9 decision 3, step
 * 6d). A book still importing holds no space it can't use yet.
 */
export const keptBooks = (books: readonly BookMeta[]): BookMeta[] =>
  books.filter(book => book.status === 'ready');

export const keptBookIds = (books: readonly BookMeta[]): BookId[] =>
  keptBooks(books).map(book => book.id);

/** A kept book and the voice to prepare it in next. */
export interface KeptJob {
  readonly book: BookMeta;
  readonly voiceId: string;
}

/**
 * The next kept book and voice, one at a time (M9 decisions 7, step 6c): fully imported books in
 * library order, every book in the first voice (the saved one) first, then each book in the other
 * voices before the next book. `null`: every kept book is done in every voice.
 */
export function nextKeptJob(
  books: readonly BookMeta[],
  voiceIds: readonly string[],
  done: ReadonlySet<string>,
): KeptJob | null {
  const kept = keptBooks(books);
  const [first, ...others] = voiceIds;
  const pending = (book: BookMeta, voiceId: string) =>
    !done.has(doneKey(book.id, voiceId));
  if (first !== undefined) {
    const book = kept.find(candidate => pending(candidate, first));
    if (book) {
      return { book, voiceId: first };
    }
  }
  for (const book of kept) {
    const voiceId = others.find(candidate => pending(book, candidate));
    if (voiceId !== undefined) {
      return { book, voiceId };
    }
  }
  return null;
}
