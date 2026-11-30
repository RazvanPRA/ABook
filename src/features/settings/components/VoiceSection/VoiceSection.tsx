import React, { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { voiceSampleRequested } from '@/shared/domain';
import { AppText, Button, Card, Section, Select, Slider } from '@/shared/ui';
import { useSettingsDispatch } from '../../hooks/useSettingsDispatch';
import { useSpeechSliders } from '../../hooks/useSpeechSliders';
import { useVoiceSelect } from '../../hooks/useVoiceSelect';
import { PITCH_SLIDER, RATE_SLIDER } from '../../model/speechSliders';
import { styles } from './VoiceSection.styles';

/** "VOCE": the voice, the default speed, the pitch, and a sample spoken by the player. */
export function VoiceSection() {
  const { t } = useTranslation();
  const dispatch = useSettingsDispatch();
  const voice = useVoiceSelect();
  const { rate, pitch } = useSpeechSliders();
  const sample = useCallback(
    () => dispatch(voiceSampleRequested()),
    [dispatch],
  );
  return (
    <Section title={t('settings.voice.title')}>
      <Card>
        <View style={styles.rows}>
          <Select
            label={t('settings.voice.label')}
            options={voice.options}
            value={voice.value}
            onChange={voice.onChange}
            closeLabel={t('settings.close')}
            disabled={voice.none}
          />
          {voice.none ? (
            <AppText variant="caption" color="textMuted">
              {t('settings.voice.none')}
            </AppText>
          ) : null}
          <Slider
            label={t('settings.rate')}
            valueLabel={rate.label}
            value={rate.value}
            range={RATE_SLIDER}
            onChange={rate.onChange}
            onComplete={rate.onComplete}
          />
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
          disabled={voice.none}
        />
      </View>
    </Section>
  );
}
