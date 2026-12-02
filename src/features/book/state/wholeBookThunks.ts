import {
  createAction,
  type ThunkAction,
  type UnknownAction,
} from '@reduxjs/toolkit';
import { bookUpserted } from '@/features/library';
import { selectSettings } from '@/features/settings';
import {
  preparedAhead,
  type PrepareProgress,
  type WholeBookNotice,
} from '@/services/tts';
import type { BookId } from '@/shared/domain';
import type {
  BookDependencies,
  BookRootState,
  BookThunk,
} from '../model/dependencies';
import { selectBookContent } from './contentSlice';

/** Every sentence of the book, in order; the toc from the screen, or from storage for the queue. */
const bookSentences =
  (id: BookId): BookThunk<string[]> =>
  async (_dispatch, getState, { bookRepository }) => {
    const toc =
      selectBookContent(getState(), id)?.toc ??
      (await bookRepository.getToc(id)) ??
      [];
    const texts: string[] = [];
    for (const chapter of toc) {
      const chunk = await bookRepository.getChapter(id, chapter.index);
      texts.push(...(chunk?.sentences ?? []));
    }
    return texts;
  };

/**
 * "Pregătește toată cartea": every sentence of the book, in order, for the saved voice; the
 * engine prepares them while charging (M6 step 7), and a `keep` book on battery too (M9).
 */
export const prepareWholeBook =
  (id: BookId, notice: WholeBookNotice, keep = false): BookThunk =>
  async (dispatch, getState, { ttsEngine }) => {
    const { voiceId } = selectSettings(getState());
    const texts = await dispatch(bookSentences(id));
    ttsEngine.prepare({ bookId: id, voiceId, texts, wholeBook: notice, keep });
  };

/**
 * What of the book is on disk for the saved voice, without preparing anything (M9); `null` for a
 * voice that isn't prepared ahead.
 */
export const readPreparedProgress =
  (id: BookId): BookThunk<PrepareProgress | null> =>
  async (dispatch, getState, { ttsEngine }) => {
    const { voiceId } = selectSettings(getState());
    if (voiceId === null || !preparedAhead(voiceId)) {
      return null;
    }
    const texts = await dispatch(bookSentences(id));
    return ttsEngine.preparedProgress({ bookId: id, voiceId, texts });
  };

/** "Păstrează audio pregătit" (M9): the queue of kept books follows the meta. */
export const setKeepAudio =
  (id: BookId, keepAudio: boolean): BookThunk =>
  async (dispatch, _getState, { bookRepository }) => {
    const meta = await bookRepository.updateMeta(id, { keepAudio });
    if (meta) {
      dispatch(bookUpserted(meta));
    }
  };

/** The whole book prepared on demand was stopped: the queue of kept books may take the slot. */
export const wholeBookStopped = createAction('book/wholeBookStopped');

export const cancelWholeBook =
  (): BookThunk =>
  async (dispatch, _getState, { ttsEngine }) => {
    ttsEngine.cancelWholeBook();
    dispatch(wholeBookStopped());
  };

/** Calls `listener` with each progress of the book's whole-book job; returns the unsubscribe. */
export const watchWholeBook =
  (
    id: BookId,
    listener: (progress: PrepareProgress) => void,
  ): ThunkAction<() => void, BookRootState, BookDependencies, UnknownAction> =>
  (_dispatch, _getState, { ttsEngine }) =>
    ttsEngine.onPrepare(progress => {
      if (progress.whole && progress.bookId === id) {
        listener(progress);
      }
    });
