import { useCallback, useEffect, useState } from 'react';
import type { Voice } from '@/services/tts';
import { useAppServices } from '../../providers/ServicesProvider';

export const TTS_SAMPLES = {
  'en-US': 'The quick brown fox jumps over the lazy dog.',
} as const;

export type SampleLanguage = keyof typeof TTS_SAMPLES;

/** The voices and what happened to the last sentence, for abook://dev/tts. */
export function useTtsProbe() {
  const { ttsEngine } = useAppServices();
  const [voices, setVoices] = useState<readonly Voice[]>([]);
  const [log, setLog] = useState<readonly string[]>([]);
  const note = useCallback(
    (line: string) => setLog(lines => [line, ...lines].slice(0, 12)),
    [],
  );
  useEffect(() => {
    ttsEngine
      .listVoices()
      .then(setVoices)
      .catch(error => note(`voci: ${String(error)}`));
  }, [ttsEngine, note]);

  /** `voiceId`: a neural voice (`neural:piper:lessac`); `null`: the system default. */
  const speak = useCallback(
    (language: SampleLanguage, rate = 1, voiceId: string | null = null) => {
      const name = voiceId ?? language;
      ttsEngine.speak(TTS_SAMPLES[language], {
        voiceId,
        language,
        rate,
        pitch: 1,
        onStart: ({ waitedMs }) => note(`${name}: start (${waitedMs} ms)`),
        onDone: () => note(`${name}: done`),
        onError: error => note(`${name}: ${error.code}`),
      });
    },
    [ttsEngine, note],
  );
  const stop = useCallback(() => {
    ttsEngine.stop().then(() => note('stop'));
  }, [ttsEngine, note]);
  const openSettings = useCallback(() => {
    ttsEngine.openSettings().catch(error => note(String(error)));
  }, [ttsEngine, note]);
  return { voices, log, speak, stop, openSettings };
}
