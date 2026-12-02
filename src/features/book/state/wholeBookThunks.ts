import type { ThunkAction, UnknownAction } from '@reduxjs/toolkit';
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

/**
 * The whole book, every sentence in order, kept, in the Kokoro voice the queue asks for (M9 steps
 * 6c, 6d): the engine prepares it on battery too, above 20%.
 */
export const prepareWholeBook =
  (id: BookId, notice: WholeBookNotice, voiceId: string): BookThunk =>
  async (dispatch, _getState, { ttsEngine }) => {
    const texts = await dispatch(bookSentences(id));
    ttsEngine.prepare({
      bookId: id,
      voiceId,
      texts,
      wholeBook: notice,
      keep: true,
    });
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

/** How many Kokoro voices hold the whole book on disk, and the names of all of them. */
export interface VoicesDone {
  readonly done: number;
  readonly total: number;
  /** Each Kokoro voice's name, by id, when the engine listed it. */
  readonly names: Readonly<Record<string, string>>;
}

/** How many Kokoro voices have the whole book on disk (M9 step 6c); `total` 0 without any. */
export const readKokoroVoicesDone =
  (id: BookId): BookThunk<VoicesDone> =>
  async (dispatch, _getState, { ttsEngine }) => {
    const voices = await dispatch(loadKokoroVoices());
    const names: Record<string, string> = {};
    for (const { id: voiceId, name } of voices) {
      if (name !== undefined) {
        names[voiceId] = name;
      }
    }
    if (voices.length === 0) {
      return { done: 0, total: 0, names };
    }
    const texts = await dispatch(bookSentences(id));
    const found = await Promise.all(
      voices.map(voice =>
        ttsEngine.preparedProgress({ bookId: id, voiceId: voice.id, texts }),
      ),
    );
    const done = found.filter(progress => progress.finished).length;
    return { done, total: voices.length, names };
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
