import { useEffect, useState } from 'react';
import type { PrepareProgress } from '@/services/tts';
import type { BookMeta } from '@/shared/domain';
import { readPreparedProgress } from '../state/wholeBookThunks';
import { useBookDispatch } from './useBookDispatch';

/**
 * What of the book is on disk for the voice, read when the screen opens and on a new voice (M9), so
 * a book prepared before shows it at once; live progress then takes over.
 */
export function useDiskProgress(
  book: BookMeta,
  voiceId: string | null,
): PrepareProgress | null {
  const dispatch = useBookDispatch();
  const [disk, setDisk] = useState<PrepareProgress | null>(null);
  const readable = book.status === 'ready';
  useEffect(() => {
    let live = true;
    setDisk(null);
    if (readable) {
      dispatch(readPreparedProgress(book.id))
        .then(found => live && setDisk(found))
        .catch(() => live && setDisk(null));
    }
    return () => {
      live = false;
    };
  }, [dispatch, book.id, readable, voiceId]);
  return disk?.voiceId === voiceId ? disk : null;
}
