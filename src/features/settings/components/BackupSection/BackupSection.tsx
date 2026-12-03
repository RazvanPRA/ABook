import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, Section } from '@/shared/ui';
import type { RestoreBackup } from '../../hooks/useBackupImport';
import { useBackupExport } from '../../hooks/useBackupExport';
import { BackupImport } from './BackupImport';
import { BackupStatus } from './BackupStatus';
import { styles } from './BackupSection.styles';

export interface BackupSectionProps {
  /** The app session's restore; missing when the screen is rendered alone. */
  restore?: RestoreBackup;
}

/** "BACKUP": export the library to a JSON file and share it; import one and restore it. */
export function BackupSection({ restore }: BackupSectionProps) {
  const { t } = useTranslation();
  const backup = useBackupExport();
  return (
    <Section title={t('settings.backup.title')}>
      <Card>
        <View style={styles.body}>
          <AppText variant="caption" color="textMuted">
            {t('settings.backup.detail')}
          </AppText>
          <View style={styles.actions}>
            <Button
              label={t('settings.backup.export')}
              variant="secondary"
              icon="upload"
              loading={backup.state === 'working'}
              onPress={backup.start}
            />
          </View>
          <BackupStatus
            text={
              backup.state === 'working' ? t('settings.backup.exporting') : null
            }
          />
          {backup.state === 'failed' ? (
            <AppText variant="caption" color="danger" accessibilityRole="alert">
              {t('settings.backup.exportFailed')}
            </AppText>
          ) : null}
          <View style={styles.actions}>
            <BackupImport restore={restore} />
          </View>
        </View>
      </Card>
    </Section>
  );
}
