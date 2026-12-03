import { settingsChanged, settingsReducer } from '@/features/settings';
import { configureStore } from '@reduxjs/toolkit';
import {
  bookUpserted,
  libraryHydrated,
  libraryReducer,
  selectBookCount,
  selectBooksInOrder,
} from '@/features/library';
import { FakePdfTextExtractor, type FakePdf } from '@/services/pdf/testing';
import { FakePdfPicker } from '@/services/picker/testing';
import type { PageText } from '@/services/text';
import { toChapterIndex, type BookId } from '@/shared/domain';
import { BOOK_IDS, makeMeta } from '@/shared/domain/__fixtures__/books';
import { logger } from '@/shared/utils';
import { PICKED, book } from '../../__fixtures__/importSetup';
import { MemoryBookRepository } from '../../__fixtures__/memoryBookRepository';
import type { ImportDependencies } from '../../model/dependencies';
import { MAX_PDF_BYTES } from '../../model/limits';
import { formChanged, importReducer } from '../importSlice';
import { pickPdf, submitImport } from '../screenThunks';
import {
  cancelImport,
  importPdf,
  keepDuplicate,
  resumeImports,
} from '../thunks';

/** Book ids are uuids, so the stored path is unknown in advance: every opened path gets `pdf`. */
function serve(extractor: FakePdfTextExtractor, pdf: FakePdf) {
  const open = extractor.open.bind(extractor);
  jest.spyOn(extractor, 'open').mockImplementation(path => {
    extractor.addPdf(path, pdf);
    return open(path);
  });
}

function setup(pdf: FakePdf = { pages: book(30) }) {
  const bookRepository = new MemoryBookRepository();
  const pdfExtractor = new FakePdfTextExtractor();
  serve(pdfExtractor, pdf);
  const pdfPicker = new FakePdfPicker();
  const extra: ImportDependencies = { bookRepository, pdfExtractor, pdfPicker };
  const store = configureStore({
    reducer: {
      import: importReducer,
      library: libraryReducer,
      settings: settingsReducer,
    },
    middleware: getDefault => getDefault({ thunk: { extraArgument: extra } }),
  });
  const closed = () => pdfExtractor.calls.at(-1)?.call === 'close';
  return {
    store,
    repo: bookRepository,
    extractor: pdfExtractor,
    picker: pdfPicker,
    closed,
  };
}

const tick = () => new Promise(resolve => setTimeout(resolve, 0));

/** A page with exactly `chars` characters of text. */
const pageWith = (page: number, chars: number): PageText => ({
  page,
  lines: chars === 0 ? [] : [{ text: 'x'.repeat(chars), y: 0.5, height: 11 }],
});

let warn: jest.SpyInstance;
beforeEach(() => {
  warn = jest.spyOn(logger, 'warn').mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

describe('importPdf', () => {
  it('imports with a fresh uuid, ends ready and closes the extractor', async () => {
    const { store, repo, closed } = setup();
    await store.dispatch(importPdf(PICKED));
    const { phase, bookId } = store.getState().import;
    expect(phase).toEqual({ type: 'ready' });
    expect(bookId).toMatch(/^[0-9a-f-]{36}$/);
    expect(selectBooksInOrder(store.getState())).toMatchObject([
      { id: bookId, status: 'ready', fingerprint: `fp:${PICKED.uri}` },
    ]);
    expect(repo.files.size).toBe(1);
    expect(closed()).toBe(true);
  });

  it.each([
    [true, false],
    [false, true],
  ])(
    'with "skip headers" %s, the saved text has the running title: %s',
    async (skipHeadersFooters, hasTitle) => {
      const { store, repo } = setup();
      store.dispatch(settingsChanged({ skipHeadersFooters }));
      await store.dispatch(importPdf(PICKED));
      const { bookId } = store.getState().import;
      const chapter =
        bookId && (await repo.getChapter(bookId, toChapterIndex(0)));
      const text = chapter ? chapter.sentences.join(' ') : '';
      expect(text.includes('roman de test')).toBe(hasTitle);
    },
  );

  it('refuses a file over 100 MB before copying anything', async () => {
    const { store, repo } = setup();
    await store.dispatch(
      importPdf({ ...PICKED, sizeBytes: MAX_PDF_BYTES + 1 }),
    );
    expect(store.getState().import.phase).toEqual({
      type: 'failed',
      reason: 'too-large',
      step: 'copy',
    });
    expect(repo.calls).toEqual([]);
  });

  it('imports a PDF whose first pages are mostly empty (The Clean Coder shape)', async () => {
    const pages = [0, 1520, 30, 13, 443].map((chars, i) =>
      pageWith(i + 1, chars),
    );
    const { store } = setup({ pages: [...pages, ...book(10).slice(5)] });
    await store.dispatch(importPdf(PICKED));
    expect(store.getState().import.phase).toEqual({ type: 'ready' });
  });
});

const scan = [1, 2, 3, 4, 5, 6].map(page => pageWith(page, 19));

describe('importPdf failures leave no keys and no file', () => {
  it.each([
    ['copy', 'copy', { pages: book(5) }, ['storePdf', 0]],
    ['scanned', 'extract', { pages: scan }, null],
    ['corrupt', 'extract', { pages: [] }, null],
    ['password', 'extract', { pages: [], openError: 'password' }, null],
    ['corrupt', 'extract', { pages: [], openError: 'corrupt' }, null],
    ['timeout', 'extract', { pages: book(30), failAtPage: 26 }, null],
    ['storage', 'extract', { pages: book(30) }, ['saveChapter', 0]],
    ['storage', 'extract', { pages: book(30) }, ['saveToc', 1]],
    // page count, then processedPages 10, 20, 30: the 5th is the ready meta
    ['storage', 'save', { pages: book(30) }, ['updateMeta', 4]],
  ] as const)('%s at the %s step', async (reason, step, pdf, failing) => {
    const { store, repo, closed } = setup(pdf);
    if (failing) {
      repo.failOn(failing[0], failing[1]);
    }
    await store.dispatch(importPdf(PICKED));
    expect(store.getState().import.phase).toEqual({
      type: 'failed',
      reason,
      step,
    });
    expect(repo.isEmpty()).toBe(true);
    expect(selectBookCount(store.getState())).toBe(0);
    expect(closed()).toBe(true);
    expect(warn).toHaveBeenCalledWith('import failed', expect.anything());
  });
});

describe('cancelImport', () => {
  it('stops an import in the middle of extraction and removes what it wrote', async () => {
    const { store, repo, extractor } = setup();
    extractor.pauseAtPage(26);
    const running = store.dispatch(importPdf(PICKED));
    await tick();
    expect(repo.chapters.size).toBeGreaterThan(0);

    await store.dispatch(cancelImport());
    await running;
    expect(store.getState().import.phase).toEqual({
      type: 'cancelled',
      step: 'extract',
    });
    expect(repo.isEmpty()).toBe(true);
    expect(selectBookCount(store.getState())).toBe(0);
    expect(warn).not.toHaveBeenCalledWith('import failed', expect.anything());
  });

  it('is ignored when no import runs', async () => {
    const { store, repo } = setup();
    await store.dispatch(cancelImport());
    expect(store.getState().import.phase).toEqual({ type: 'idle' });
    expect(repo.calls).toEqual([]);
    expect(warn).toHaveBeenCalledWith(
      'import: importCancelled ignored in phase idle',
    );
  });
});

describe('duplicates', () => {
  async function importTwice() {
    const context = setup({ pages: book(12) });
    await context.store.dispatch(importPdf(PICKED));
    const first = context.store.getState().import.bookId;
    await context.store.dispatch(importPdf(PICKED));
    return { ...context, first };
  }

  it('waits for the user when the fingerprint matches a book in the library', async () => {
    const { store, repo, first, closed } = await importTwice();
    expect(store.getState().import.phase).toEqual({
      type: 'duplicate',
      existingBookId: first,
    });
    expect(selectBookCount(store.getState())).toBe(1);
    expect(repo.files.size).toBe(2); // the new copy, until the user decides
    expect(closed()).toBe(true);
  });

  it('imports a second copy when the user keeps it', async () => {
    const { store } = await importTwice();
    await store.dispatch(keepDuplicate());
    expect(store.getState().import.phase).toEqual({ type: 'ready' });
    expect(selectBookCount(store.getState())).toBe(2);
  });

  it('removes only the new copy when the user cancels', async () => {
    const { store, repo, first } = await importTwice();
    await store.dispatch(cancelImport());
    expect(store.getState().import.phase).toEqual({
      type: 'cancelled',
      step: 'copy',
    });
    expect(selectBooksInOrder(store.getState()).map(b => b.id)).toEqual([
      first,
    ]);
    expect([...repo.files]).toEqual([`/files/books/${first}.pdf`]);
  });

  it('ignores keepDuplicate when no duplicate is waiting', async () => {
    const { store, repo } = setup();
    await store.dispatch(keepDuplicate());
    expect(repo.calls).toEqual([]);
    expect(warn).toHaveBeenCalledWith(
      'import: keepDuplicate ignored in phase idle',
    );
  });
});

describe('resumeImports', () => {
  /** A book killed mid-import: `processing`, its file copied, no chapter yet. */
  async function killedBook(repo: MemoryBookRepository, id: BookId) {
    const stored = await repo.storePdf(id, `content://picker/${id}.pdf`);
    const meta = makeMeta(id, {
      fileUri: stored.path,
      title: `Carte ${id.slice(0, 4)}`,
    });
    await repo.createBook(meta);
    return meta;
  }

  it('resumes each processing book in turn and skips the others', async () => {
    const { store, repo, closed } = setup({ pages: book(12) });
    const [a, b] = [
      await killedBook(repo, BOOK_IDS[0] as BookId),
      await killedBook(repo, BOOK_IDS[1] as BookId),
    ];
    const ready = makeMeta(BOOK_IDS[2] as BookId, { status: 'ready' });
    store.dispatch(libraryHydrated([a, b, ready]));
    await store.dispatch(resumeImports([a, b, ready]));
    expect(
      selectBooksInOrder(store.getState()).map(m => [m.id, m.status]),
    ).toEqual([
      [a.id, 'ready'],
      [b.id, 'ready'],
      [ready.id, 'ready'],
    ]);
    expect(repo.metas.get(a.id)?.title).toBe(a.title);
    expect(store.getState().import).toMatchObject({
      phase: { type: 'ready' },
      bookId: b.id,
    });
    expect(closed()).toBe(true);
  });

  it.each([
    ['corrupt', 'failed', { pages: [], openError: 'corrupt' }],
    ['timeout', 'processing', { pages: book(30), failAtPage: 1 }],
  ] as const)(
    'keeps a book whose resume fails (%s → %s)',
    async (reason, status, pdf) => {
      const { store, repo } = setup(pdf);
      const meta = await killedBook(repo, BOOK_IDS[0] as BookId);
      store.dispatch(libraryHydrated([meta]));
      await store.dispatch(resumeImports([meta]));
      expect(store.getState().import.phase).toMatchObject({
        type: 'failed',
        reason,
      });
      expect(repo.metas.get(meta.id)?.status).toBe(status);
      expect(repo.metas.get(meta.id)?.failure).toBe(
        status === 'failed' ? reason : null,
      );
      expect(selectBooksInOrder(store.getState())[0]?.status).toBe(status);
      expect(repo.files.size).toBe(1);
    },
  );

  it('logs when a failed resume cannot be marked', async () => {
    const { store, repo } = setup({ pages: [], openError: 'corrupt' });
    const meta = await killedBook(repo, BOOK_IDS[0] as BookId);
    repo.failOn('updateMeta');
    store.dispatch(libraryHydrated([meta]));
    await store.dispatch(resumeImports([meta]));
    expect(warn).toHaveBeenCalledWith(
      'import: marking the book failed did not work',
      expect.any(Error),
    );
  });

  it('never touches the book resumed before when the next one fails to start', async () => {
    const { store, repo } = setup({ pages: book(12) });
    const a = await killedBook(repo, BOOK_IDS[0] as BookId);
    const b = await killedBook(repo, BOOK_IDS[1] as BookId);
    const getToc = repo.getToc.bind(repo);
    jest
      .spyOn(repo, 'getToc')
      .mockImplementation(id =>
        id === b.id ? Promise.reject(new Error('read failed')) : getToc(id),
      );
    store.dispatch(libraryHydrated([a, b]));
    await store.dispatch(resumeImports([a, b]));
    expect(repo.metas.get(a.id)?.status).toBe('ready');
    expect(repo.metas.get(b.id)?.status).toBe('processing');
    expect(repo.files.size).toBe(2);
  });

  it('a pick during a resume cancels it, leaves the other books for the next boot and imports the file', async () => {
    const { store, repo, extractor, picker } = setup();
    const a = await killedBook(repo, BOOK_IDS[0] as BookId);
    const b = await killedBook(repo, BOOK_IDS[1] as BookId);
    extractor.pauseAtPage(1);
    store.dispatch(libraryHydrated([a, b]));
    const resuming = store.dispatch(resumeImports([a, b]));
    await tick();
    picker.next(PICKED);
    await store.dispatch(pickPdf());
    await resuming;
    expect(store.getState().import).toMatchObject({
      phase: { type: 'ready' },
      file: PICKED,
      resumed: false,
    });
    expect(repo.metas.has(a.id)).toBe(false);
    expect(repo.metas.get(b.id)?.status).toBe('processing');
    expect(repo.metas.size).toBe(2);
  });

  it('waits for the next boot while another import is running', async () => {
    const { store, repo } = setup({ pages: book(12) });
    await store.dispatch(importPdf(PICKED));
    await store.dispatch(importPdf(PICKED)); // a duplicate, waiting for the user
    const meta = await killedBook(repo, BOOK_IDS[0] as BookId);
    const calls = repo.calls.length;
    store.dispatch(bookUpserted(meta));
    await store.dispatch(resumeImports([meta]));
    expect(repo.calls.length).toBe(calls);
    expect(store.getState().import.phase.type).toBe('duplicate');
    expect(warn).toHaveBeenCalledWith(
      'import: resume postponed, another import is running',
    );
  });
});

describe('pickPdf', () => {
  it('does nothing when the user closes the picker', async () => {
    const { store, repo, picker } = setup();
    picker.next(null);
    await store.dispatch(pickPdf());
    expect(picker.picks).toBe(1);
    expect(store.getState().import.phase).toEqual({ type: 'idle' });
    expect(repo.calls).toEqual([]);
  });

  it('logs a picker failure and changes nothing', async () => {
    const { store, picker } = setup();
    picker.fail(new Error('ASYNC_OP_IN_PROGRESS'));
    await store.dispatch(pickPdf());
    expect(store.getState().import.phase).toEqual({ type: 'idle' });
    expect(warn).toHaveBeenCalledWith(
      'import: the picker failed',
      expect.any(Error),
    );
  });

  it('imports the picked PDF', async () => {
    const { store, picker } = setup();
    picker.next(PICKED);
    await store.dispatch(pickPdf());
    expect(store.getState().import).toMatchObject({
      phase: { type: 'ready' },
      file: PICKED,
    });
  });

  it('replaces a running import: the old one stops and is removed before the new one starts', async () => {
    const { store, repo, extractor, picker } = setup();
    extractor.pauseAtPage(26);
    const first = store.dispatch(importPdf(PICKED));
    await tick();
    const oldId = store.getState().import.bookId;
    const other = { ...PICKED, name: 'alta.pdf', uri: 'content://alta' };
    picker.next(other);
    await store.dispatch(pickPdf());
    await first;
    const { bookId, phase, file } = store.getState().import;
    expect(phase).toEqual({ type: 'ready' });
    expect(file).toEqual(other);
    expect(bookId).not.toBe(oldId);
    expect(selectBooksInOrder(store.getState()).map(b => b.id)).toEqual([
      bookId,
    ]);
    expect([...repo.files]).toEqual([`/files/books/${bookId}.pdf`]);
  });
});

describe('submitImport', () => {
  it('only marks the form submitted while the import runs; the pipeline writes it', async () => {
    const { store, repo, extractor } = setup();
    extractor.pauseAtPage(26);
    const running = store.dispatch(importPdf(PICKED));
    await tick();
    store.dispatch(formChanged({ field: 'title', value: 'Ion (ediție)' }));
    const writes = repo.calls.length;
    await store.dispatch(submitImport());
    expect(store.getState().import.submitted).toBe(true);
    expect(repo.calls.length).toBe(writes);
    extractor.resume();
    await running;
    const { bookId } = store.getState().import;
    expect(repo.metas.get(bookId as BookId)?.title).toBe('Ion (ediție)');
  });

  it('writes the form into the meta once the import is over', async () => {
    const { store, repo } = setup();
    await store.dispatch(importPdf(PICKED));
    store.dispatch(formChanged({ field: 'author', value: 'L. Rebreanu' }));
    await store.dispatch(submitImport());
    const { bookId } = store.getState().import;
    expect(repo.metas.get(bookId as BookId)?.author).toBe('L. Rebreanu');
    expect(selectBooksInOrder(store.getState())[0]?.author).toBe('L. Rebreanu');
  });

  it('shows the edited title in the library while the import runs', async () => {
    const { store, extractor } = setup();
    extractor.pauseAtPage(16);
    const running = store.dispatch(importPdf(PICKED));
    await tick();
    store.dispatch(formChanged({ field: 'title', value: 'Ion' }));
    extractor.resume();
    await running;
    expect(selectBooksInOrder(store.getState())[0]?.title).toBe('Ion');
  });

  it('is ignored without a title', async () => {
    const { store, repo } = setup();
    await store.dispatch(importPdf(PICKED));
    store.dispatch(formChanged({ field: 'title', value: '  ' }));
    const writes = repo.calls.length;
    await store.dispatch(submitImport());
    expect(store.getState().import.submitted).toBe(false);
    expect(repo.calls.length).toBe(writes);
  });

  it('logs a failed write and keeps the screen state', async () => {
    const { store, repo } = setup();
    await store.dispatch(importPdf(PICKED));
    repo.failOn('updateMeta');
    await store.dispatch(submitImport());
    expect(store.getState().import.submitted).toBe(true);
    expect(warn).toHaveBeenCalledWith(
      'import: saving the book details failed',
      expect.any(Error),
    );
  });
});
