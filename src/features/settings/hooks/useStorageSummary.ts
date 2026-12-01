import { useEffect, useState } from 'react';
import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit';
import { useDispatch, useSelector } from 'react-redux';
import type { LibraryRootState } from '@/features/library';
import { logger } from '@/shared/utils';
import type { StorageSummary } from '../model/storageSummary';
import { selectStorageRevision } from '../state/storageRevisionSlice';
import { readStorage, type StorageDependencies } from '../state/storageThunks';

type StorageDispatch = ThunkDispatch<
  LibraryRootState,
  StorageDependencies,
  UnknownAction
>;

/**
 * The storage summary, read again on every `visit` (the screen was focused) and after a clean-up
 * (`storageRevision`). `null` until the first read; a later read keeps the last summary on screen
 * until it ends.
 */
export function useStorageSummary(visit: number): StorageSummary | null {
  const dispatch = useDispatch<StorageDispatch>();
  const revision = useSelector(selectStorageRevision);
  const [summary, setSummary] = useState<StorageSummary | null>(null);
  useEffect(() => {
    let current = true;
    dispatch(readStorage()).then(
      next => {
        if (current) {
          setSummary(next);
        }
      },
      (error: unknown) => logger.warn('settings: storage not read', error),
    );
    return () => {
      current = false;
    };
  }, [dispatch, visit, revision]);
  return summary;
}
