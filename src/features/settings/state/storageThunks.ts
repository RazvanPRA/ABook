import type { ThunkAction, UnknownAction } from '@reduxjs/toolkit';
import { selectBooksInOrder, type LibraryRootState } from '@/features/library';
import type { StorageRepository } from '@/repositories';
import type { TtsEngine } from '@/services/tts';
import { logger } from '@/shared/utils';
import { summarizeStorage, type StorageSummary } from '../model/storageSummary';

/** What the storage section uses of `extra`. */
export interface StorageDependencies {
  storageRepository: Pick<StorageRepository, 'readUsage'>;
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
