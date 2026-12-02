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
import { kokoroVoiceIds } from '../services/kokoroVoices';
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

/** How a whole book is prepared: kept (M9), and in which voice (the saved one by default). */
export interface WholeBookOptions {
  readonly keep?: boolean;
  readonly voiceId?: string;
}

/**
 * "Pregătește toată cartea": every sentence of the book, in order, for the saved voice; the
 * engine prepares them while charging (M6 step 7), and a `keep` book on battery too (M9), in any
 * Kokoro voice the queue asks for (step 6c).
 */
export const prepareWholeBook =
  (
    id: BookId,
    notice: WholeBookNotice,
    options: WholeBookOptions = {},
  ): BookThunk =>
  async (dispatch, getState, { ttsEngine }) => {
    const voiceId = options.voiceId ?? selectSettings(getState()).voiceId;
    const keep = options.keep ?? false;
    const texts = await dispatch(bookSentences(id));
    ttsEngine.prepare({ bookId: id, voiceId, texts, wholeBook: notice, keep });
  };

/**
 * What of the book is on disk for a voice (the saved one by default), without preparing anything
 * (M9); `null` for a voice that isn't prepared ahead.
 */
export const readPreparedProgress =
  (id: BookId, voice?: string): BookThunk<PrepareProgress | null> =>
  async (dispatch, getState, { ttsEngine }) => {
    const voiceId = voice ?? selectSettings(getState()).voiceId;
    if (voiceId === null || !preparedAhead(voiceId)) {
      return null;
    }
    const texts = await dispatch(bookSentences(id));
    return ttsEngine.preparedProgress({ bookId: id, voiceId, texts });
  };

/** A Kokoro voice for kept books; `name` only when the engine listed it. */
export interface KokoroVoice {
  readonly id: string;
  readonly name: string | undefined;
}

/** The device's Kokoro voices, the saved one first (M9 step 6c); none without an engine. */
export const loadKokoroVoices =
  (): BookThunk<KokoroVoice[]> =>
  async (_dispatch, getState, { ttsEngine }) => {
    const voices = await ttsEngine.listVoices().catch(() => []);
    const ids = kokoroVoiceIds(voices, selectSettings(getState()).voiceId);
    return ids.map(id => ({
      id,
      name: voices.find(voice => voice.id === id)?.name,
    }));
  };

/** How many Kokoro voices have the whole book on disk (M9 step 6c); `total` 0 without any. */
export const readKokoroVoicesDone =
  (id: BookId): BookThunk<{ done: number; total: number }> =>
  async (dispatch, _getState, { ttsEngine }) => {
    const voices = await dispatch(loadKokoroVoices());
    if (voices.length === 0) {
      return { done: 0, total: 0 };
    }
    const texts = await dispatch(bookSentences(id));
    const found = await Promise.all(
      voices.map(voice =>
        ttsEngine.preparedProgress({ bookId: id, voiceId: voice.id, texts }),
      ),
    );
    const done = found.filter(progress => progress.finished).length;
    return { done, total: voices.length };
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
