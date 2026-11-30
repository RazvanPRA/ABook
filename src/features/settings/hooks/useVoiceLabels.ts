import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { VoiceLabels } from '../model/voiceOptions';

const REGIONS = {
  US: 'settings.voice.languages.US',
  GB: 'settings.voice.languages.GB',
  AU: 'settings.voice.languages.AU',
  IN: 'settings.voice.languages.IN',
} as const;

const ENGINES = {
  piper: 'settings.engine.piper',
  kokoro: 'settings.engine.kokoro',
  system: 'settings.engine.system',
} as const;

const keyOf = <Keys extends Record<string, string>>(keys: Keys, code: string) =>
  Object.entries(keys).find(([known]) => known === code)?.[1] as
    Keys[keyof Keys] | undefined;

/** The translated names of voices and engines. */
export function useVoiceLabels() {
  const { t } = useTranslation();
  const voice = useMemo<VoiceLabels>(
    () => ({
      language: region => {
        const key = keyOf(REGIONS, region);
        return key ? t(key) : null;
      },
      otherLanguage: region => t('settings.voice.languages.other', { region }),
      named: (language, code) => t('settings.voice.named', { language, code }),
      standard: t('settings.voice.standard'),
    }),
    [t],
  );
  const engine = useCallback(
    (code: string) => {
      const key = keyOf(ENGINES, code);
      return key ? t(key) : t('settings.engine.other', { model: code });
    },
    [t],
  );
  return { voice, engine };
}
