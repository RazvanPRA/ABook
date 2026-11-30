import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import type { Voice } from '@/services/tts';
import {
  AUTO_VOICE,
  selectedVoice,
  voiceOptions,
  type VoiceLabels,
} from '../model/voiceOptions';
import { selectSettings } from '../state/selectors';
import { changeSettings } from '../state/settingsThunks';
import { loadVoices } from '../state/voiceThunks';
import { useSettingsDispatch } from './useSettingsDispatch';

const REGIONS = {
  US: 'settings.voice.languages.US',
  GB: 'settings.voice.languages.GB',
  AU: 'settings.voice.languages.AU',
  IN: 'settings.voice.languages.IN',
} as const;

const regionKey = (region: string) =>
  Object.entries(REGIONS).find(([code]) => code === region)?.[1];

/** The voice `Select`: the device's English voices, the saved one, and choosing another. */
export function useVoiceSelect() {
  const { t } = useTranslation();
  const dispatch = useSettingsDispatch();
  const { voiceId } = useSelector(selectSettings);
  const [voices, setVoices] = useState<readonly Voice[] | null>(null);
  useEffect(() => {
    let live = true;
    dispatch(loadVoices()).then(list => live && setVoices(list));
    return () => {
      live = false;
    };
  }, [dispatch]);

  const labels = useMemo<VoiceLabels>(
    () => ({
      auto: t('settings.voice.auto'),
      language: region => {
        const key = regionKey(region);
        return key ? t(key) : null;
      },
      otherLanguage: region => t('settings.voice.languages.other', { region }),
      named: (language, code) => t('settings.voice.named', { language, code }),
      standard: t('settings.voice.standard'),
    }),
    [t],
  );
  const options = useMemo(
    () => voiceOptions(voices ?? [], labels),
    [voices, labels],
  );
  const onChange = useCallback(
    (value: string) =>
      dispatch(
        changeSettings({ voiceId: value === AUTO_VOICE ? null : value }),
      ),
    [dispatch],
  );
  return {
    options,
    value: selectedVoice(options, voiceId),
    onChange,
    /** Loaded, and not one English voice on the device. */
    none: voices !== null && options.length === 1,
  };
}
