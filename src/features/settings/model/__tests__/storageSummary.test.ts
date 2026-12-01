import type { BookId } from '@/shared/domain';
import { BOOK_IDS } from '@/shared/domain/__fixtures__/books';
import { summarizeStorage } from '../storageSummary';

const [A, B] = BOOK_IDS as [BookId, BookId];
const WITH_PDF = { id: A, pdfBytes: 1000, textBytes: 300 };
const WITHOUT_PDF = { id: B, pdfBytes: null, textBytes: 200 };
const USAGE = { books: [WITH_PDF, WITHOUT_PDF], otherBytes: 50 };

describe('summarizeStorage', () => {
  it('adds the PDFs, and the books texts with the rest of the keys', () => {
    const summary = summarizeStorage(USAGE, {
      audioBytes: 7,
      audioCapBytes: 9,
      modelBytes: 8,
    });
    expect(summary).toEqual({
      bytes: { pdf: 1000, text: 550, audio: 7, models: 8 },
      audioCapBytes: 9,
      books: USAGE.books,
    });
  });

  it('counts a book without its PDF as no PDF bytes', () => {
    const summary = summarizeStorage(
      { books: [WITHOUT_PDF], otherBytes: 0 },
      null,
    );
    expect(summary.bytes.pdf).toBe(0);
  });

  it('shows no audio and no models when the voices could not tell', () => {
    expect(summarizeStorage(USAGE, null)).toMatchObject({
      bytes: { audio: 0, models: 0 },
      audioCapBytes: 0,
    });
  });

  it('reads an empty install as zeros', () => {
    expect(summarizeStorage({ books: [], otherBytes: 0 }, null).bytes).toEqual({
      pdf: 0,
      text: 0,
      audio: 0,
      models: 0,
    });
  });
});
