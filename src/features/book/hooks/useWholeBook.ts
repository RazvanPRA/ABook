import { useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { selectSettings } from '@/features/settings';
import { preparedAhead, type PrepareProgress } from '@/services/tts';
import type { BookMeta, Chapter } from '@/shared/domain';
import { chapterAudio } from '../services/chapterAudio';
import { readyChapters } from '../services/readyChapters';
import { wholeBookView } from '../services/wholeBookState';
import { watchWholeBook } from '../state/wholeBookThunks';
import { useBookDispatch } from './useBookDispatch';
import { useDiskProgress } from './useDiskProgress';
import { useKokoroVoicesDone } from './useKokoroVoicesDone';
import { useVoiceInProgress } from './useVoiceInProgress';

/**
 * The whole book's audio, prepared automatically by the Kokoro voices for every fully imported
 * book (M9 step 6d). `auto`: the book is ready, so it is being prepared; `shown`: the saved voice
 * is Kokoro too, so the screen shows how far it is, for the book and for each chapter.
 */
export function useWholeBook(book: BookMeta, toc: readonly Chapter[]) {
  const dispatch = useBookDispatch();
  const { voiceId, readyChapters: threshold } = useSelector(selectSettings);
  const [progress, setProgress] = useState<PrepareProgress | null>(null);
  const disk = useDiskProgress(book, voiceId);
  const voicesDone = useKokoroVoicesDone(book);
  const inProgress = useVoiceInProgress(book.id);
  const auto = book.status === 'ready';
  const shown = auto && preparedAhead(voiceId);
  useEffect(
    () => dispatch(watchWholeBook(book.id, setProgress)),
    [dispatch, book.id],
  );
  const current = progress?.voiceId === voiceId ? progress : null;
  const view = useMemo(() => wholeBookView(current, disk), [current, disk]);
  const chapters = useMemo(
    () => readyChapters(view.inRow, toc, threshold),
    [view.inRow, toc, threshold],
  );
  const perChapter = useMemo(
    () => chapterAudio(view.inRow, toc, view.state),
    [view.inRow, toc, view.state],
  );
  return {
    auto,
    shown,
    state: view.state,
    chapters,
    /** Each chapter's audio for the saved voice; `null` when it isn't Kokoro (nothing to show). */
    perChapter: shown ? perChapter : null,
    /** Audio on disk in a row from the start, in ms at 1×. */
    aheadMs: view.inRowMs,
    /** Kokoro voices holding the whole book (M9 step 6c); `null` until read. */
    voicesDone,
    /** Another Kokoro voice being prepared now (the saved one has its own line); `null`: none. */
    otherVoice: inProgress?.voiceId === voiceId ? null : inProgress,
  };
}

export type WholeBook = ReturnType<typeof useWholeBook>;
