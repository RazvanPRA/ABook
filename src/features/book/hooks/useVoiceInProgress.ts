import { useEffect, useState } from 'react';
import type { BookId } from '@/shared/domain';
import {
  voiceInProgress,
  type VoiceInProgress,
} from '../services/voiceInProgress';
import { watchWholeBook } from '../state/wholeBookThunks';
import { useBookDispatch } from './useBookDispatch';

/**
 * The Kokoro voice the book is being prepared in right now, from the next progress on (M9 step
 * 6d); `null` before one arrives and after the job is over.
 */
export function useVoiceInProgress(id: BookId): VoiceInProgress | null {
  const dispatch = useBookDispatch();
  const [found, setFound] = useState<VoiceInProgress | null>(null);
  useEffect(() => {
    setFound(null);
    return dispatch(
      watchWholeBook(id, progress => setFound(voiceInProgress(progress))),
    );
  }, [dispatch, id]);
  return found;
}
