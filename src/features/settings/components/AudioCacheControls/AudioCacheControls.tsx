import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText, Button, ConfirmDialog, Select } from '@/shared/ui';
import { useAudioCache } from '../../hooks/useAudioCache';
import { useReadyChapters } from '../../hooks/useReadyChapters';
import { styles } from './AudioCacheControls.styles';

export interface AudioCacheControlsProps {
  /** Generated audio on the device now: what the clean-up frees. */
  audioBytes: number;
}

/**
 * "Limită audio generat" and "Șterge audio generat" (M7 step 5); the chapters a kept book needs
 * before it is ready to listen (M9).
 */
export function AudioCacheControls({ audioBytes }: AudioCacheControlsProps) {
  const { t } = useTranslation();
  const audio = useAudioCache(audioBytes);
  const chapters = useReadyChapters();
  return (
    <View style={styles.controls}>
      <Select
        label={t('settings.storage.cap')}
        options={audio.cap.options}
        value={audio.cap.value}
        onChange={audio.cap.onChange}
        closeLabel={t('settings.close')}
      />
      <AppText variant="caption" color="textMuted">
        {t('settings.storage.capDetail')}
      </AppText>
      <Select
        label={t('settings.storage.readyChapters')}
        options={chapters.options}
        value={chapters.value}
        onChange={chapters.onChange}
        closeLabel={t('settings.close')}
      />
      <AppText variant="caption" color="textMuted">
        {t('settings.storage.readyChaptersDetail')}
      </AppText>
      <View style={styles.clear}>
        <Button
          label={t('settings.storage.clear')}
          variant="danger"
          icon="trash"
          disabled={!audio.canClear}
          onPress={audio.ask}
        />
      </View>
      <ConfirmDialog
        visible={audio.confirming}
        title={t('settings.storage.clearTitle')}
        lines={audio.lines}
        confirm={{
          label: t('settings.storage.clearConfirm'),
          onPress: audio.clear,
        }}
        cancel={{ label: t('settings.storage.cancel'), onPress: audio.cancel }}
      />
    </View>
  );
}
