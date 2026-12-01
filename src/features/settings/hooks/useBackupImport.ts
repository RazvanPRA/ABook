import { useCallback, useState } from 'react';
import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { selectBookCount, type LibraryRootState } from '@/features/library';
import type { BackupFailure, CheckedBackup } from '@/repositories';
import { romanianPlural } from '@/shared/utils';
import { formatBackupDate } from '../model/formatBackupDate';
import {
  readPickedBackup,
  type BackupDependencies,
} from '../state/backupThunks';

/** Writes a checked backup over the library and starts the app again (given by `app/`). */
export type RestoreBackup = (backup: CheckedBackup) => Promise<void>;

export type BackupImportStep =
  | { type: 'idle' }
  | { type: 'reading' }
  | { type: 'failed'; reason: BackupFailure }
  | { type: 'confirm'; backup: CheckedBackup }
  | { type: 'restoring' };

type ImportDispatch = ThunkDispatch<
  LibraryRootState,
  BackupDependencies,
  UnknownAction
>;

/** "Importă backup": pick, check whole, confirm with both libraries (M7 decision 7), restore. */
export function useBackupImport(restore: RestoreBackup | undefined) {
  const { t } = useTranslation();
  const dispatch = useDispatch<ImportDispatch>();
  const deviceBooks = useSelector(selectBookCount);
  const [step, setStep] = useState<BackupImportStep>({ type: 'idle' });
  const books = (count: number) =>
    t(`settings.backup.books.${romanianPlural(count)}`, { count });
  const start = useCallback(() => {
    setStep({ type: 'reading' });
    dispatch(readPickedBackup()).then(
      check => {
        if (check === null) {
          setStep({ type: 'idle' });
        } else {
          setStep(
            check.ok
              ? { type: 'confirm', backup: check }
              : { type: 'failed', reason: check.reason },
          );
        }
      },
      () => setStep({ type: 'failed', reason: 'file' }),
    );
  }, [dispatch]);
  const confirm = useCallback(() => {
    if (step.type === 'confirm' && restore) {
      setStep({ type: 'restoring' });
      restore(step.backup).catch(() => undefined);
    }
  }, [restore, step]);
  const summary = step.type === 'confirm' ? step.backup.summary : null;
  return {
    step,
    available: restore !== undefined,
    start,
    confirm,
    cancel: () => setStep({ type: 'idle' }),
    lines: summary
      ? [
          t('settings.backup.restoreLibraries', {
            device: books(deviceBooks),
            backup: books(summary.bookIds.length),
            date: formatBackupDate(summary.exportedAt),
          }),
          t('settings.backup.restoreReplaces'),
          t('settings.backup.restoreNoPdf'),
        ]
      : [],
  };
}
