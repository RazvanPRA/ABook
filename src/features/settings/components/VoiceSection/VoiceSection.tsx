import React, { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { voiceSampleRequested } from '@/shared/domain';
import { Button, Card, Section, Slider } from '@/shared/ui';
import { useSettingsDispatch } from '../../hooks/useSettingsDispatch';
import { useSpeechSliders } from '../../hooks/useSpeechSliders';
import { PITCH_SLIDER, RATE_SLIDER } from '../../model/speechSliders';
import { useVoicePicker } from '../../hooks/useVoicePicker';
import { VoicePickerView } from '../VoicePicker';
import { styles } from './VoiceSection.styles';

/** "VOCE": the engine and its voice, the default speed, the pitch, and a sample spoken by the player. */
export function VoiceSection() {
  const { t } = useTranslation();
  const dispatch = useSettingsDispatch();
  const picker = useVoicePicker();
  const { rate, pitch } = useSpeechSliders();
  const sample = useCallback(
    () => dispatch(voiceSampleRequested()),
    [dispatch],
  );
  return (
    <Section title={t('settings.voice.title')}>
      <Card>
        <View>
          <VoicePickerView picker={picker} />
          <View style={styles.afterPicker} />
          <Slider
            label={t('settings.rate')}
            valueLabel={rate.label}
            value={rate.value}
            range={RATE_SLIDER}
            onChange={rate.onChange}
            onComplete={rate.onComplete}
          />
          <View style={styles.afterSlider} />
          <Slider
            label={t('settings.pitch.label')}
            valueLabel={pitch.label}
            valueTone="muted"
            value={pitch.value}
            range={PITCH_SLIDER}
            onChange={pitch.onChange}
            onComplete={pitch.onComplete}
          />
        </View>
      </Card>
      <View style={styles.sample}>
        <Button
          label={t('settings.sample')}
          variant="ghost"
          onPress={sample}
          disabled={picker.none}
        />
      </View>
    </Section>
  );
}
