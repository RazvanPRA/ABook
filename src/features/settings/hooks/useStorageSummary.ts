import { useEffect, useState } from 'react';
import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit';
import { useDispatch } from 'react-redux';
import type { LibraryRootState } from '@/features/library';
import { logger } from '@/shared/utils';
import type { StorageSummary } from '../model/storageSummary';
import { readStorage, type StorageDependencies } from '../state/storageThunks';

type StorageDispatch = ThunkDispatch<
  LibraryRootState,
  StorageDependencies,
  UnknownAction
>;

/**
 * The storage summary, read again on every `visit` (the screen was focused). `null` until the
 * first read; a later read keeps the last summary on screen until it ends.
 */
export function useStorageSummary(visit: number): StorageSummary | null {
  const dispatch = useDispatch<StorageDispatch>();
  const [summary, setSummary] = useState<StorageSummary | null>(null);
  useEffect(() => {
    let current = true;
    dispatch(readStorage()).then(
      next => current && setSummary(next),
      (error: unknown) => logger.warn('settings: storage not read', error),
    );
    return () => {
      current = false;
    };
  }, [dispatch, visit]);
  return summary;
}
