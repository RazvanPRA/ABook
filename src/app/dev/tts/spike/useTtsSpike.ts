import { useCallback, useEffect, useRef, useState } from 'react';
import { toBookId } from '@/shared/domain';
import { useAppServices } from '../../../providers/ServicesProvider';
import { formatSpikeReport, runSpike } from './runSpike';
import { readSpikeSentences } from './spikeSentences';
import { spikeSynth } from './spikeSynth';
import type { SpikeChoices } from './useSpikeChoices';

const SENTENCES = 20;

/** Runs the spike over the chosen book and model, plays one sentence, and keeps the reports. */
export function useTtsSpike({ chosen }: SpikeChoices, autoRun: string | null) {
  const { bookRepository } = useAppServices();
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<readonly string[]>([]);
  const note = useCallback(
    (next: readonly string[]) =>
      setLines(old => [...next, '', ...old].slice(0, 60)),
    [],
  );
  const attempt = useCallback(
    async (task: () => Promise<readonly string[]>) => {
      setBusy(true);
      try {
        note(await task());
      } catch (error) {
        note([`eroare: ${String(error)}`]);
      } finally {
        setBusy(false);
      }
    },
    [note],
  );
  const sentences = useCallback(
    () =>
      readSpikeSentences(bookRepository, toBookId(chosen.bookId), SENTENCES),
    [bookRepository, chosen.bookId],
  );

  const run = useCallback(
    () =>
      attempt(async () => {
        if (!spikeSynth) return ['AbookTtsSpike lipsește (doar debug Android)'];
        const report = await runSpike(spikeSynth, {
          modelId: chosen.modelId,
          numThreads: Number(chosen.threads),
          speakerId: Number(chosen.speakerId),
          sentences: await sentences(),
        });
        return formatSpikeReport(report);
      }),
    [attempt, chosen, sentences],
  );
  const play = useCallback(
    () =>
      attempt(async () => {
        if (!spikeSynth) return [];
        const list = await sentences();
        const text = list[Math.floor(list.length / 2)] ?? '';
        await spikeSynth.load(chosen.modelId, Number(chosen.threads));
        const { audioMs } = await spikeSynth.play(
          text,
          Number(chosen.speakerId),
        );
        return [
          `ascultă ${chosen.modelId}/${chosen.speakerId}: ${Math.round(audioMs)} ms`,
        ];
      }),
    [attempt, chosen, sentences],
  );
  const stop = useCallback(() => {
    spikeSynth?.stop();
  }, []);

  const ready = chosen.bookId !== '' && chosen.modelId !== '';
  const autoRan = useRef<string | null>(null);
  useEffect(() => {
    if (autoRun && ready && autoRan.current !== autoRun) {
      autoRan.current = autoRun;
      run();
    }
  }, [autoRun, ready, run]);

  return { busy, ready, lines, run, play, stop };
}
