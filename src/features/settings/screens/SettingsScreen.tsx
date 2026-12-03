import React from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { color, space } from '@/shared/theme';
import { ScreenHeader } from '@/shared/ui';
import { AboutSection } from '../components/AboutSection';
import { BackupSection } from '../components/BackupSection';
import { ReadingSection } from '../components/ReadingSection';
import { StorageSection } from '../components/StorageSection';
import { VoiceSection } from '../components/VoiceSection';
import type { RestoreBackup } from '../hooks/useBackupImport';

export interface SettingsScreenProps {
  /** Counts the times the tab was focused (`SettingsRoute`); the storage sizes are read again. */
  visit?: number;
  /** Writes a checked backup over the library and starts the app again (`app/`). */
  onRestoreBackup?: RestoreBackup;
  /** Opens the "Licențe" page; the section is hidden without it (the screen rendered alone). */
  onOpenLicenses?: () => void;
}

/** Settings (05-setari.png): voice, reading, storage, backup and the licences. */
export function SettingsScreen({
  visit = 0,
  onRestoreBackup,
  onOpenLicenses,
}: SettingsScreenProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.screen} testID="screen-settings">
      <ScreenHeader title={t('settings.title')} variant="large" />
      <ScrollView contentContainerStyle={styles.content}>
        <VoiceSection />
        <ReadingSection />
        <StorageSection visit={visit} />
        <BackupSection restore={onRestoreBackup} />
        {onOpenLicenses ? (
          <AboutSection onOpenLicenses={onOpenLicenses} />
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  content: {
    paddingHorizontal: space.screenPadding,
    paddingBottom: space.xxl * 2,
    gap: space.xxl,
  },
});
