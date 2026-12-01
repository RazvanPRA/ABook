import React from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { color, space } from '@/shared/theme';
import { ScreenHeader } from '@/shared/ui';
import { ReadingSection } from '../components/ReadingSection';
import { VoiceSection } from '../components/VoiceSection';

/** Settings (05-setari.png): voice and reading. Storage and backup come in M7. */
export function SettingsScreen() {
  const { t } = useTranslation();
  return (
    <View style={styles.screen} testID="screen-settings">
      <ScreenHeader title={t('settings.title')} variant="large" />
      <ScrollView contentContainerStyle={styles.content}>
        <VoiceSection />
        <ReadingSection />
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
