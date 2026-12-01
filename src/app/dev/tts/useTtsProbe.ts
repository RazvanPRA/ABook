import { useCallback, useEffect, useRef, useState } from 'react';
import type { Voice } from '@/services/tts';
import { useAppServices } from '../../providers/ServicesProvider';

export const TTS_SAMPLES = {
  'en-US': 'The quick brown fox jumps over the lazy dog.',
} as const;

export type SampleLanguage = keyof typeof TTS_SAMPLES;

export interface ProbeSpeech {
  /** A neural voice (`neural:piper:lessac`); `null` or missing: the system default. */
  readonly voiceId?: string | null;
  readonly rate?: number;
  readonly pitch?: number;
  /** Plays the audio prepared for this book, if there is some. */
  readonly bookId?: string;
}

/** The voices and what happened to the last sentence (with how long it played), for abook://dev/tts. */
export function useTtsProbe() {
  const { ttsEngine } = useAppServices();
  const [voices, setVoices] = useState<readonly Voice[]>([]);
  const [log, setLog] = useState<readonly string[]>([]);
  const startedAt = useRef(0);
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

  const speak = useCallback(
    (language: SampleLanguage, speech: ProbeSpeech = {}) => {
      const { voiceId = null, rate = 1, pitch = 1, bookId = null } = speech;
      const name = `${voiceId ?? language} ${rate}× ton ${pitch}`;
      ttsEngine.speak(TTS_SAMPLES[language], {
        voiceId,
        language,
        rate,
        pitch,
        bookId,
        onStart: ({ waitedMs }) => {
          startedAt.current = Date.now();
          note(`${name}: start (${waitedMs} ms)`);
        },
        onDone: () =>
          note(`${name}: done (${Date.now() - startedAt.current} ms)`),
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
