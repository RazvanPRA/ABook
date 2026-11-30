import type { BookRepository } from '@/repositories/book';
import { toChapterIndex, type BookId } from '@/shared/domain';

/** Enough text to choose from without reading a whole book. */
const POOL_SIZE = 400;
/** Shorter sentences are headings and page debris, not speech. */
const MIN_WORDS = 3;

/**
 * `count` sentences spread evenly over the pool's lengths, shortest to longest, so the timings
 * cover short replies and long paragraph sentences alike. Fewer when the pool is smaller.
 */
export function pickMixedLengths(
  pool: readonly string[],
  count: number,
): string[] {
  const spoken = pool
    .filter(text => text.trim().split(/\s+/).length >= MIN_WORDS)
    .sort((a, b) => a.length - b.length || a.localeCompare(b));
  if (spoken.length <= count) {
    return spoken;
  }
  // step ≥ 1 here, so the rounded indexes are all different
  const step = (spoken.length - 1) / Math.max(1, count - 1);
  const picks = new Set(
    Array.from({ length: count }, (_, i) => Math.round(i * step)),
  );
  return spoken.filter((_, index) => picks.has(index));
}

/**
 * Sentences of an imported book (never fixtures: the samples are copyrighted). Skips the first
 * chapter, the front matter, when the book has more.
 */
export async function readSpikeSentences(
  books: Pick<BookRepository, 'getMeta' | 'getChapter'>,
  bookId: BookId,
  count: number,
): Promise<string[]> {
  const meta = await books.getMeta(bookId);
  const chapters = meta?.chapterCount ?? 0;
  const pool: string[] = [];
  for (
    let n = chapters > 1 ? 1 : 0;
    n < chapters && pool.length < POOL_SIZE;
    n++
  ) {
    const chunk = await books.getChapter(bookId, toChapterIndex(n));
    pool.push(...(chunk?.sentences ?? []));
  }
  return pickMixedLengths(pool, count);
}
