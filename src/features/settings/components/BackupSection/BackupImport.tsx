import React from 'react';
import { useTranslation } from 'react-i18next';
import { AppText, Button, ConfirmDialog } from '@/shared/ui';
import {
  useBackupImport,
  type RestoreBackup,
} from '../../hooks/useBackupImport';
import { BackupStatus } from './BackupStatus';

export interface BackupImportProps {
  /** Missing where there is no app session (a screen rendered alone): the button is off. */
  restore?: RestoreBackup;
}

/** "Importă backup", its failure line and the confirmation with both libraries. */
export function BackupImport({ restore }: BackupImportProps) {
  const { t } = useTranslation();
  const backup = useBackupImport(restore);
  const { step } = backup;
  return (
    <>
      <Button
        label={t('settings.backup.import')}
        variant="secondary"
        icon="download"
        disabled={!backup.available}
        loading={step.type === 'reading' || step.type === 'restoring'}
        onPress={backup.start}
      />
      <BackupStatus
        text={
          step.type === 'reading'
            ? t('settings.backup.reading')
            : step.type === 'restoring'
              ? t('settings.backup.restoring')
              : null
        }
      />
      {step.type === 'failed' ? (
        <AppText variant="caption" color="danger" accessibilityRole="alert">
          {t(`settings.backup.failed.${step.reason}`)}
        </AppText>
      ) : null}
      <ConfirmDialog
        visible={step.type === 'confirm'}
        title={t('settings.backup.restoreTitle')}
        lines={backup.lines}
        confirm={{
          label: t('settings.backup.restoreConfirm'),
          onPress: backup.confirm,
        }}
        cancel={{ label: t('settings.backup.cancel'), onPress: backup.cancel }}
      />
    </>
  );
}
