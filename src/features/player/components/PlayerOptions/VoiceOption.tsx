import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { VoicePicker } from '@/features/settings';
import { AppText, SheetModal, sheet } from '@/shared/ui';
import { OptionButton } from './OptionButton';

/**
 * "Voce": the engine and voice of Settings, changed from the player (M6 decision 18, no voice per
 * book); the player restarts the current sentence with it (M5).
 */
export function VoiceOption() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const show = useCallback(() => setOpen(true), []);
  const hide = useCallback(() => setOpen(false), []);
  return (
    <>
      <OptionButton
        icon="headphones"
        label={t('player.options.voice')}
        accessibilityLabel={t('player.options.voiceLabel')}
        onPress={show}
      />
      <SheetModal
        visible={open}
        closeLabel={t('player.options.close')}
        onClose={hide}
      >
        <View style={sheet.box}>
          <AppText variant="overline" color="textMuted" style={sheet.title}>
            {t('player.options.voiceTitle')}
          </AppText>
          <VoicePicker />
        </View>
      </SheetModal>
    </>
  );
}
