import { useEffect, useState } from 'react';
import type { BookMeta } from '@/shared/domain';
import { useAppServices } from '../../../providers/ServicesProvider';
import { spikeSynth } from './spikeSynth';
import { speakersOf } from './spikeSpeakers';

export const SPIKE_THREADS = ['1', '2', '4'] as const;
export type SpikeThreads = (typeof SPIKE_THREADS)[number];

/** Starting values, e.g. from the deep link `abook://dev/tts?model=…&threads=…&sid=…`. */
export interface SpikeDefaults {
  readonly modelId: string | null;
  readonly threads: SpikeThreads | null;
  readonly speakerId: string | null;
}

/** The imported books and pushed models to choose from, and what is chosen. */
export function useSpikeChoices(defaults: SpikeDefaults) {
  const { bookRepository } = useAppServices();
  const [books, setBooks] = useState<readonly BookMeta[]>([]);
  const [models, setModels] = useState<readonly string[]>([]);
  const [bookId, setBookId] = useState<string>('');
  const [modelId, setModelId] = useState<string>(defaults.modelId ?? '');
  const [threads, setThreads] = useState<SpikeThreads>(defaults.threads ?? '2');
  const [speakerId, setSpeakerId] = useState<string>(defaults.speakerId ?? '');

  useEffect(() => {
    bookRepository.listBooks().then(all => {
      const ready = all.filter(book => book.status === 'ready');
      setBooks(ready);
      setBookId(current => current || (ready[0]?.id ?? ''));
    });
    spikeSynth?.listModels().then(ids => {
      setModels(ids);
      setModelId(current => current || (ids[0] ?? ''));
    });
  }, [bookRepository]);

  const speakers = speakersOf(modelId);
  useEffect(() => {
    setSpeakerId(current =>
      speakers.some(s => String(s.sid) === current)
        ? current
        : String(speakers[0]?.sid ?? 0),
    );
  }, [speakers]);

  return {
    books,
    models,
    speakers,
    chosen: { bookId, modelId, threads, speakerId },
    choose: { setBookId, setModelId, setThreads, setSpeakerId },
  };
}

export type SpikeChoices = ReturnType<typeof useSpikeChoices>;
