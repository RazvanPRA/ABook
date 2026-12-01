import { toChapterIndex, type BookId } from '@/shared/domain';
import { utf8ByteLength } from '@/shared/utils';
import { bookIdFromKey, bookKey, rootKey } from '@/storage';
import {
  BOOK_IDS,
  SOURCE_SIZE,
  SOURCE_URI,
  makeChunk,
  makeMeta,
  setupRepository,
} from '../../__fixtures__/books';
import { createLocalStorageRepository } from '../LocalStorageRepository';

const [A, B, C] = BOOK_IDS as [BookId, BookId, BookId];

/** What the store holds for the keys `belongs` picks, counted the way the repository should. */
function bytesOf(
  entries: Record<string, string>,
  belongs: (key: string) => boolean,
): number {
  return Object.entries(entries)
    .filter(([key]) => belongs(key))
    .reduce((sum, [key, value]) => sum + utf8ByteLength(key + value), 0);
}

async function setup() {
  const stores = setupRepository();
  const { repo } = stores;
  for (const id of [A, B]) {
    await repo.storePdf(id, SOURCE_URI);
    await repo.createBook(makeMeta(id));
  }
  // 5000 sentences is over 256 KB: chapter 0 of A is stored in parts
  await repo.saveChapter(A, toChapterIndex(0), makeChunk(5000));
  await repo.saveChapter(B, toChapterIndex(0), makeChunk(10));
  const storage = createLocalStorageRepository(stores);
  return { ...stores, storage };
}

describe('LocalStorageRepository.readUsage', () => {
  it('reads an empty install as nothing', async () => {
    const { kv, files } = setupRepository();
    const storage = createLocalStorageRepository({ kv, files });
    await expect(storage.readUsage([])).resolves.toEqual({
      books: [],
      otherBytes: 0,
    });
  });

  it('gives each book its PDF size and the bytes of all its keys, chapter parts included', async () => {
    const { kv, storage } = await setup();
    const entries = kv.snapshot();
    expect(Object.keys(entries).some(key => key.includes(':p:'))).toBe(true);

    const usage = await storage.readUsage([B, A]);

    expect(usage.books).toEqual([
      {
        id: B,
        pdfBytes: SOURCE_SIZE,
        textBytes: bytesOf(entries, key => bookIdFromKey(key) === B),
      },
      {
        id: A,
        pdfBytes: SOURCE_SIZE,
        textBytes: bytesOf(entries, key => bookIdFromKey(key) === A),
      },
    ]);
    expect(usage.books[1]?.textBytes).toBeGreaterThan(256 * 1024);
  });

  it('reports a book without its PDF as null, keeping its text', async () => {
    const { files, storage } = await setup();
    await files.remove(files.bookPdfPath(A));
    const [usage] = (await storage.readUsage([A])).books;
    expect(usage).toMatchObject({ id: A, pdfBytes: null });
    expect(usage?.textBytes).toBeGreaterThan(0);
  });

  it('counts the settings, the order and the keys of books not asked for as the rest', async () => {
    const { kv, storage } = await setup();
    await kv.setMany({
      [rootKey('settings')]: '{"fontScale":2}',
      [bookKey(C, 'progress')]: '{"chapter":0}', // an orphan, before the boot sweep
    });
    const entries = kv.snapshot();
    const usage = await storage.readUsage([A]);
    expect(usage.otherBytes).toBe(
      bytesOf(entries, key => bookIdFromKey(key) !== A),
    );
  });

  it("reads one book's keys at a time, never every value together", async () => {
    const { kv, storage } = await setup();
    kv.calls.length = 0;
    await storage.readUsage([A, B]);
    const reads = kv.calls.filter(call => call.operation === 'getMany');
    for (const { keys } of reads) {
      expect(new Set(keys.map(bookIdFromKey)).size).toBe(1);
    }
  });

  it('removes only the PDF: no key is read or written', async () => {
    const { kv, files, storage } = await setup();
    const before = kv.snapshot();
    kv.calls.length = 0;
    await storage.removePdf(A);
    expect(await files.exists(files.bookPdfPath(A))).toBe(false);
    expect(await files.exists(files.bookPdfPath(B))).toBe(true);
    expect(kv.calls).toEqual([]);
    expect(kv.snapshot()).toEqual(before);
    // Gone already: not an error
    await expect(storage.removePdf(A)).resolves.toBeUndefined();
  });

  it('counts non-ASCII text by its UTF-8 bytes', async () => {
    const { kv, files } = setupRepository();
    await kv.setMany({ [bookKey(A, 'bookmarks')]: '["ș"]' });
    const storage = createLocalStorageRepository({ kv, files });
    const [usage] = (await storage.readUsage([A])).books;
    expect(usage?.textBytes).toBe(bookKey(A, 'bookmarks').length + 6);
  });
});
