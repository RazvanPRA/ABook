import type { BookId } from '@/shared/domain';
import { BOOK_IDS, makeMeta } from '@/shared/domain/__fixtures__/books';
import { doneKey, keptBookIds, nextKeptJob } from '../keptBooks';

const [A, B, C] = BOOK_IDS as [BookId, BookId, BookId];
const HEART = 'neural:kokoro:af_heart';
const BELLA = 'neural:kokoro:af_bella';
const MICHAEL = 'neural:kokoro:am_michael';
const books = [
  makeMeta(A, { status: 'processing', keepAudio: true }),
  makeMeta(B, { status: 'ready', keepAudio: true }),
  makeMeta(C, { status: 'ready', keepAudio: true }),
];

/** Every (book, voice) pair the queue would prepare, in order. */
function order(voiceIds: readonly string[]): string[] {
  const done = new Set<string>();
  const jobs: string[] = [];
  for (let job = nextKeptJob(books, voiceIds, done); job;) {
    const key = doneKey(job.book.id, job.voiceId);
    jobs.push(key);
    done.add(key);
    job = nextKeptJob(books, voiceIds, done);
  }
  return jobs;
}

describe('keptBooks', () => {
  it('lists the kept books in library order', () => {
    expect(keptBookIds(books)).toEqual([A, B, C]);
  });

  it('prepares every book in the first voice, then each book in the other voices', () => {
    expect(order([BELLA, HEART, MICHAEL])).toEqual([
      doneKey(B, BELLA),
      doneKey(C, BELLA),
      doneKey(B, HEART),
      doneKey(B, MICHAEL),
      doneKey(C, HEART),
      doneKey(C, MICHAEL),
    ]);
  });

  it('skips only the voice a book is done in', () => {
    const done = new Set([doneKey(B, HEART), doneKey(C, HEART)]);
    expect(nextKeptJob(books, [HEART, BELLA], done)).toMatchObject({
      book: { id: B },
      voiceId: BELLA,
    });
  });

  it('gives nothing without a voice, or when every voice is done', () => {
    expect(nextKeptJob(books, [], new Set())).toBeNull();
    const all = new Set(order([HEART]));
    expect(nextKeptJob(books, [HEART], all)).toBeNull();
  });
});
