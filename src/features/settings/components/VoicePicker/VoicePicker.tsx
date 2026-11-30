import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { space } from '@/shared/theme';
import { AppText, Select } from '@/shared/ui';
import { useVoicePicker } from '../../hooks/useVoicePicker';

export type VoicePickerState = ReturnType<typeof useVoicePicker>;

/** The player's voice sheet: the picker with its own state. */
export function VoicePicker() {
  return <VoicePickerView picker={useVoicePicker()} />;
}

/**
 * "Motor" and "Voce" (M6 decision 18): in Settings and in the player's voice sheet, the same
 * setting. The voice field shows only when the engine has more than one.
 */
export function VoicePickerView({ picker }: { picker: VoicePickerState }) {
  const { t } = useTranslation();
  const { engine, voice, none } = picker;
  if (none) {
    return (
      <AppText variant="caption" color="textMuted">
        {t('settings.voice.none')}
      </AppText>
    );
  }
  return (
    <View style={styles.root}>
      <Select
        label={t('settings.engine.label')}
        options={engine.options}
        value={engine.value}
        onChange={engine.onChange}
        closeLabel={t('settings.close')}
      />
      {engine.value === 'kokoro' ? (
        <AppText variant="caption" color="textMuted">
          {t('settings.engine.preparedHint')}
        </AppText>
      ) : null}
      {voice.options.length > 1 ? (
        <Select
          label={t('settings.voice.label')}
          options={voice.options}
          value={voice.value}
          onChange={voice.onChange}
          closeLabel={t('settings.close')}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.lg },
});
