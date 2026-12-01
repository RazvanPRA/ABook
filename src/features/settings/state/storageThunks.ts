import type { ThunkAction, UnknownAction } from '@reduxjs/toolkit';
import {
  selectBookById,
  selectBooksInOrder,
  type LibraryRootState,
} from '@/features/library';
import type { StorageRepository } from '@/repositories';
import type { TtsEngine } from '@/services/tts';
import type { BookId } from '@/shared/domain';
import { logger } from '@/shared/utils';
import { summarizeStorage, type StorageSummary } from '../model/storageSummary';
import { bookPdfRemoved } from './storageRevisionSlice';

/** What the storage section uses of `extra`. */
export interface StorageDependencies {
  storageRepository: Pick<StorageRepository, 'readUsage' | 'removePdf'>;
  ttsEngine: Pick<TtsEngine, 'storageInfo'>;
}

type StorageThunk<Result> = ThunkAction<
  Promise<Result>,
  LibraryRootState,
  StorageDependencies,
  UnknownAction
>;

/** The library's PDFs and text (in library order), the generated audio and the models. */
export const readStorage =
  (): StorageThunk<StorageSummary> => async (_dispatch, getState, extra) => {
    const order = selectBooksInOrder(getState()).map(({ id }) => id);
    const [usage, voices] = await Promise.all([
      extra.storageRepository.readUsage(order),
      extra.ttsEngine.storageInfo().catch((error: unknown) => {
        logger.warn('settings: the voices storage could not be read', error);
        return null;
      }),
    ]);
    return summarizeStorage(usage, voices);
  };

/**
 * "Șterge PDF-ul": only for a `ready` book, so never while it imports (an import keeps its book
 * `processing`). Its text, progress and bookmarks stay; the sizes are read again. `false` when the
 * book can't lose its PDF now, or the file couldn't be removed.
 */
export const removeBookPdf =
  (id: BookId): StorageThunk<boolean> =>
  async (dispatch, getState, extra) => {
    if (selectBookById(getState(), id)?.status !== 'ready') {
      return false;
    }
    try {
      await extra.storageRepository.removePdf(id);
    } catch (error) {
      logger.warn('settings: the PDF could not be removed', error);
      return false;
    }
    dispatch(bookPdfRemoved(id));
    return true;
  };
