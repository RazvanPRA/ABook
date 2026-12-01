import { configureStore } from '@reduxjs/toolkit';
import { bookUpserted, libraryReducer } from '@/features/library';
import { FakeTtsEngine } from '@/services/tts/testing';
import type { BookId, BookMeta } from '@/shared/domain';
import { BOOK_IDS, makeMeta } from '@/shared/domain/__fixtures__/books';
import { logger } from '@/shared/utils';
import {
  selectStorageRevision,
  storageRevisionReducer,
} from '../storageRevisionSlice';
import { removeBookPdf, type StorageDependencies } from '../storageThunks';

const [A] = BOOK_IDS as [BookId];

function setup(meta: Partial<BookMeta>) {
  const removePdf = jest.fn(async (_id: BookId) => {});
  const extra: StorageDependencies = {
    storageRepository: {
      readUsage: async () => ({ books: [], otherBytes: 0 }),
      removePdf,
    },
    ttsEngine: new FakeTtsEngine(),
  };
  const store = configureStore({
    reducer: {
      library: libraryReducer,
      storageRevision: storageRevisionReducer,
    },
    middleware: getDefault => getDefault({ thunk: { extraArgument: extra } }),
  });
  store.dispatch(bookUpserted(makeMeta(A, meta)));
  const revision = () => selectStorageRevision(store.getState());
  return { store, removePdf, revision };
}

describe('removeBookPdf', () => {
  it('removes the PDF of a ready book and has the sizes read again', async () => {
    const { store, removePdf, revision } = setup({
      status: 'ready',
      pageCount: 10,
      processedPages: 10,
    });
    await expect(store.dispatch(removeBookPdf(A))).resolves.toBe(true);
    expect(removePdf).toHaveBeenCalledWith(A);
    expect(revision()).toBe(1);
  });

  it.each([
    ['processing', { status: 'processing' }],
    ['failed', { status: 'failed', failure: 'corrupt' }],
  ] as const)('refuses a %s book', async (_name, meta) => {
    const { store, removePdf, revision } = setup(meta);
    await expect(store.dispatch(removeBookPdf(A))).resolves.toBe(false);
    expect(removePdf).not.toHaveBeenCalled();
    expect(revision()).toBe(0);
  });

  it('reports a file that could not be removed', async () => {
    const warn = jest.spyOn(logger, 'warn').mockImplementation(() => {});
    const { store, removePdf, revision } = setup({
      status: 'ready',
      pageCount: 10,
      processedPages: 10,
    });
    removePdf.mockRejectedValueOnce(new Error('busy'));
    await expect(store.dispatch(removeBookPdf(A))).resolves.toBe(false);
    expect(revision()).toBe(0);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
