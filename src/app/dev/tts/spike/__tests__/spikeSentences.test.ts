import { BOOK_IDS, makeMeta } from '@/shared/domain/__fixtures__/books';
import {
  toPageNumber,
  type BookId,
  type ChapterChunk,
  type ChapterIndex,
} from '@/shared/domain';
import { pickMixedLengths, readSpikeSentences } from '../spikeSentences';

const sentence = (words: number, tag = '') =>
  `${Array.from({ length: words }, (_, i) => `w${i}`).join(' ')}${tag}.`;

const chunk = (sentences: string[]): ChapterChunk => ({
  sentences,
  sentencePages: sentences.map(() => toPageNumber(1)),
});

describe('pickMixedLengths', () => {
  it('spreads the picks from the shortest to the longest sentence', () => {
    const pool = Array.from({ length: 30 }, (_, i) => sentence(i + 3));
    const picked = pickMixedLengths(pool, 5);
    expect(picked.map(text => text.split(' ').length)).toEqual([
      3, 10, 18, 25, 32,
    ]);
  });

  it('drops sentences under three words', () => {
    expect(pickMixedLengths(['Chapter 1', 'Yes.', sentence(4)], 5)).toEqual([
      sentence(4),
    ]);
  });

  it('returns the whole pool, sorted, when it is not larger than the count', () => {
    const pool = [sentence(9), sentence(3)];
    expect(pickMixedLengths(pool, 5)).toEqual([sentence(3), sentence(9)]);
  });

  it('orders equal lengths by text, so a run is repeatable', () => {
    expect(pickMixedLengths([sentence(3, 'b'), sentence(3, 'a')], 5)).toEqual([
      sentence(3, 'a'),
      sentence(3, 'b'),
    ]);
  });
});

describe('readSpikeSentences', () => {
  const id = BOOK_IDS[0] as BookId;
  const repository = (chapters: string[][]) => {
    const read: number[] = [];
    return {
      read,
      books: {
        getMeta: async () =>
          makeMeta(id, { status: 'ready', chapterCount: chapters.length }),
        getChapter: async (_: unknown, index: ChapterIndex) => {
          read.push(index);
          return chapters[index] ? chunk(chapters[index]) : null;
        },
      },
    };
  };

  it('skips the front matter when the book has more chapters', async () => {
    const { books, read } = repository([[sentence(5, 'front')], [sentence(6)]]);
    expect(await readSpikeSentences(books, id, 20)).toEqual([sentence(6)]);
    expect(read).toEqual([1]);
  });

  it('reads the only chapter of a one-chapter book', async () => {
    const { books } = repository([[sentence(5)]]);
    expect(await readSpikeSentences(books, id, 20)).toEqual([sentence(5)]);
  });

  it('stops reading chapters once the pool is large enough', async () => {
    const big = Array.from({ length: 400 }, (_, i) => sentence(3 + (i % 9)));
    const { books, read } = repository([[], big, big, big]);
    expect(await readSpikeSentences(books, id, 20)).toHaveLength(20);
    expect(read).toEqual([1]);
  });

  it('gives nothing for a missing book or a missing chapter', async () => {
    const missing = {
      getMeta: async () => null,
      getChapter: async () => null,
    };
    expect(await readSpikeSentences(missing, id, 20)).toEqual([]);
    const { books } = repository([[], []]);
    books.getChapter = async () => null;
    expect(await readSpikeSentences(books, id, 20)).toEqual([]);
  });
});
