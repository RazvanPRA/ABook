import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { selectSettings } from '@/features/settings';
import { preparedAhead, type PrepareProgress } from '@/services/tts';
import type { BookMeta, Chapter } from '@/shared/domain';
import { readyChapters } from '../services/readyChapters';
import { wholeBookNotice } from '../services/wholeBookNotice';
import { wholeBookView } from '../services/wholeBookState';
import {
  cancelWholeBook,
  prepareWholeBook,
  setKeepAudio,
  watchWholeBook,
} from '../state/wholeBookThunks';
import { useBookDispatch } from './useBookDispatch';
import { useDiskProgress } from './useDiskProgress';
import { useKokoroVoicesDone } from './useKokoroVoicesDone';

/**
 * The whole book's preparation, for a voice prepared ahead (Kokoro) and a fully imported book;
 * `shown` is false otherwise. A kept book (M9) is prepared by the queue; the others on demand.
 */
export function useWholeBook(book: BookMeta, toc: readonly Chapter[]) {
  const { t } = useTranslation();
  const dispatch = useBookDispatch();
  const { voiceId, readyChapters: threshold } = useSelector(selectSettings);
  const [progress, setProgress] = useState<PrepareProgress | null>(null);
  const disk = useDiskProgress(book, voiceId);
  const voicesDone = useKokoroVoicesDone(book);
  const shown = preparedAhead(voiceId) && book.status === 'ready';
  useEffect(
    () => dispatch(watchWholeBook(book.id, setProgress)),
    [dispatch, book.id],
  );
  const start = useCallback(() => {
    dispatch(prepareWholeBook(book.id, wholeBookNotice(t, book.title)));
  }, [dispatch, book.id, book.title, t]);
  const stop = useCallback(() => {
    dispatch(cancelWholeBook());
    setProgress(null);
  }, [dispatch]);
  const setKept = useCallback(
    (keep: boolean) => {
      dispatch(setKeepAudio(book.id, keep));
      if (!keep) {
        setProgress(null);
      }
    },
    [dispatch, book.id],
  );
  const current = progress?.voiceId === voiceId ? progress : null;
  const view = useMemo(() => wholeBookView(current, disk), [current, disk]);
  const chapters = useMemo(
    () => readyChapters(view.inRow, toc, threshold),
    [view.inRow, toc, threshold],
  );
  return {
    shown,
    kept: book.keepAudio,
    state: view.state,
    chapters,
    /** Audio on disk in a row from the start, in ms at 1×. */
    aheadMs: view.inRowMs,
    /** Kokoro voices holding the whole kept book (M9 step 6c); `null` until read. */
    voicesDone,
    start,
    stop,
    setKept,
  };
}

export type WholeBook = ReturnType<typeof useWholeBook>;
