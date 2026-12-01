import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, Section } from '@/shared/ui';
import { useBackupExport } from '../../hooks/useBackupExport';
import { styles } from './BackupSection.styles';

/** "BACKUP": export the library to a JSON file and share it (import comes in M7 step 8). */
export function BackupSection() {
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
          {backup.state === 'failed' ? (
            <AppText variant="caption" color="danger" accessibilityRole="alert">
              {t('settings.backup.exportFailed')}
            </AppText>
          ) : null}
        </View>
      </Card>
    </Section>
  );
}
