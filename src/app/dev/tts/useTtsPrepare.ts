import { useCallback, useEffect, useRef, useState } from 'react';
import { useAppServices } from '../../providers/ServicesProvider';
import {
  TTS_SAMPLES,
  type ProbeSpeech,
  type SampleLanguage,
} from './useTtsProbe';

/** The made-up book the dev screen prepares its sample for (removed with "Șterge pregătirea"). */
export const DEV_BOOK = 'dev-tts';

type Speak = (language: SampleLanguage, speech?: ProbeSpeech) => void;

/** Prepares the sample to disk with a neural voice, then plays it from there (M6 step 7). */
export function useTtsPrepare(speak: Speak) {
  const { ttsEngine } = useAppServices();
  const [line, setLine] = useState('—');
  const waiting = useRef<ProbeSpeech | null>(null);
  useEffect(
    () =>
      ttsEngine.onPrepare(progress => {
        if (progress.bookId !== DEV_BOOK) {
          return;
        }
        const { ready, total, readyMs, rtf } = progress;
        setLine(
          `pregătit ${ready}/${total} · ${readyMs} ms · rtf ${rtf.toFixed(2)}`,
        );
        const speech = waiting.current;
        if (speech !== null && ready === total) {
          waiting.current = null;
          speak('en-US', { ...speech, bookId: DEV_BOOK });
          // The next play of it comes decoded ahead, as a window sentence would
          ttsEngine.prefetch({
            voiceId: speech.voiceId ?? null,
            texts: [TTS_SAMPLES['en-US']],
          });
        }
      }),
    [ttsEngine, speak],
  );
  const prepare = useCallback(
    (speech: ProbeSpeech) => {
      waiting.current = speech;
      ttsEngine.prepare({
        bookId: DEV_BOOK,
        voiceId: speech.voiceId ?? null,
        texts: [TTS_SAMPLES['en-US']],
      });
    },
    [ttsEngine],
  );
  const clear = useCallback(() => {
    ttsEngine.removePrepared(DEV_BOOK).then(() => setLine('șters'));
  }, [ttsEngine]);
  return { line, prepare, clear };
}
