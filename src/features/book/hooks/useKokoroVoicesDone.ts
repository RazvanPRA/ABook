import { useEffect, useState } from 'react';
import type { BookMeta } from '@/shared/domain';
import { readKokoroVoicesDone, watchWholeBook } from '../state/wholeBookThunks';
import { useBookDispatch } from './useBookDispatch';

export interface VoicesDone {
  readonly done: number;
  readonly total: number;
}

/**
 * How many Kokoro voices hold a kept book whole on disk (M9 step 6c): read when the screen opens,
 * and again each time one of the book's voices finishes. `null` until read, or for a book that
 * isn't kept and ready.
 */
export function useKokoroVoicesDone(book: BookMeta): VoicesDone | null {
  const dispatch = useBookDispatch();
  const [found, setFound] = useState<VoicesDone | null>(null);
  const [revision, setRevision] = useState(0);
  const readable = book.status === 'ready' && book.keepAudio;
  useEffect(
    () =>
      dispatch(
        watchWholeBook(book.id, progress => {
          if (progress.finished) {
            setRevision(value => value + 1);
          }
        }),
      ),
    [dispatch, book.id],
  );
  useEffect(() => {
    let live = true;
    if (readable) {
      dispatch(readKokoroVoicesDone(book.id))
        .then(result => live && setFound(result))
        .catch(() => live && setFound(null));
    } else {
      setFound(null);
    }
    return () => {
      live = false;
    };
  }, [dispatch, book.id, readable, revision]);
  return readable ? found : null;
}
