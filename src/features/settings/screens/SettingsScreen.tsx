import React from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { color, space } from '@/shared/theme';
import { ScreenHeader } from '@/shared/ui';
import { ReadingSection } from '../components/ReadingSection';
import { StorageSection } from '../components/StorageSection';
import { VoiceSection } from '../components/VoiceSection';

export interface SettingsScreenProps {
  /** Counts the times the tab was focused (`SettingsRoute`); the storage sizes are read again. */
  visit?: number;
}

/** Settings (05-setari.png): voice, reading and storage. Backup comes in M7 step 7. */
export function SettingsScreen({ visit = 0 }: SettingsScreenProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.screen} testID="screen-settings">
      <ScreenHeader title={t('settings.title')} variant="large" />
      <ScrollView contentContainerStyle={styles.content}>
        <VoiceSection />
        <ReadingSection />
        <StorageSection visit={visit} />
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
