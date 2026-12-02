import type { ThunkAction, UnknownAction } from '@reduxjs/toolkit';
import { selectSettings } from '@/features/settings';
import type { PrepareProgress, WholeBookNotice } from '@/services/tts';
import type { BookId } from '@/shared/domain';
import type {
  BookDependencies,
  BookRootState,
  BookThunk,
} from '../model/dependencies';
import { selectBookContent } from './contentSlice';

/**
 * "Pregătește toată cartea": every sentence of the book, in order, for the saved voice; the
 * engine prepares them while charging (M6 step 7), and a `keep` book on battery too (M9).
 */
export const prepareWholeBook =
  (id: BookId, notice: WholeBookNotice, keep = false): BookThunk =>
  async (_dispatch, getState, { bookRepository, ttsEngine }) => {
    const { voiceId } = selectSettings(getState());
    const toc =
      selectBookContent(getState(), id)?.toc ??
      (await bookRepository.getToc(id)) ??
      [];
    const texts: string[] = [];
    for (const chapter of toc) {
      const chunk = await bookRepository.getChapter(id, chapter.index);
      texts.push(...(chunk?.sentences ?? []));
    }
    ttsEngine.prepare({ bookId: id, voiceId, texts, wholeBook: notice, keep });
  };

export const cancelWholeBook =
  (): BookThunk =>
  async (_dispatch, _getState, { ttsEngine }) => {
    ttsEngine.cancelWholeBook();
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
