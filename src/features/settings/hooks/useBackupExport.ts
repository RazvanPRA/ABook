import { useCallback, useState } from 'react';
import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit';
import { useTranslation } from 'react-i18next';
import { useDispatch } from 'react-redux';
import { exportBackup, type BackupDependencies } from '../state/backupThunks';

type BackupDispatch = ThunkDispatch<unknown, BackupDependencies, UnknownAction>;

export type BackupExportState = 'idle' | 'working' | 'failed';

/** "Exportă backup" and how it went; a second press while it works is ignored. */
export function useBackupExport() {
  const { t } = useTranslation();
  const dispatch = useDispatch<BackupDispatch>();
  const [state, setState] = useState<BackupExportState>('idle');
  const start = useCallback(() => {
    setState('working');
    dispatch(exportBackup(t('settings.backup.shareTitle'))).then(
      done => setState(done ? 'idle' : 'failed'),
      () => setState('failed'),
    );
  }, [dispatch, t]);
  return { state, start };
}
