import type { BookId } from '@/shared/domain';
import { BOOK_IDS, makeMeta } from '@/shared/domain/__fixtures__/books';
import { doneKey, keptBookIds, nextKeptBook } from '../keptBooks';

const [A, B, C] = BOOK_IDS as [BookId, BookId, BookId];
const VOICE = 'neural:kokoro:af_heart';
const books = [
  makeMeta(A, { status: 'ready' }),
  makeMeta(B, { status: 'processing', keepAudio: true }),
  makeMeta(C, { status: 'ready', keepAudio: true }),
];

describe('keptBooks', () => {
  it('lists the kept books in library order', () => {
    expect(keptBookIds(books)).toEqual([B, C]);
  });

  it('picks the first kept, fully imported book not done for the voice', () => {
    expect(nextKeptBook(books, VOICE, new Set())?.id).toBe(C);
    expect(nextKeptBook(books, VOICE, new Set([doneKey(C, VOICE)]))).toBeNull();
    expect(
      nextKeptBook(
        books,
        'neural:kokoro:am_michael',
        new Set([doneKey(C, VOICE)]),
      )?.id,
    ).toBe(C);
  });
});
