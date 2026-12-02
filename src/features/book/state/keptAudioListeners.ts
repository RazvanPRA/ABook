import {
  createListenerMiddleware,
  isAnyOf,
  type ThunkDispatch,
  type TypedStartListening,
  type UnknownAction,
} from '@reduxjs/toolkit';
import {
  bookRemoved,
  bookUpserted,
  libraryHydrated,
  selectBooksInOrder,
} from '@/features/library';
import { settingsChanged, settingsHydrated } from '@/features/settings';
import type { TtsEngine } from '@/services/tts';
import { generatedAudioClearRequested } from '@/shared/domain';
import { i18n } from '@/shared/i18n';
import { logger } from '@/shared/utils';
import type {
  BookDependencies,
  BookRootState,
  BookThunk,
} from '../model/dependencies';
import { wholeBookNotice } from '../services/wholeBookNotice';
import { KeptAudioQueue } from './keptAudioQueue';
import {
  loadKokoroVoices,
  prepareWholeBook,
  readPreparedProgress,
  wholeBookStopped,
} from './wholeBookThunks';

type Dispatch = ThunkDispatch<BookRootState, BookDependencies, UnknownAction>;
type StartListening = TypedStartListening<
  BookRootState,
  Dispatch,
  BookDependencies
>;

/** The queue of the newest store, per voice; Android may create the store again in one process. */
const active = new WeakMap<TtsEngine, KeptAudioQueue>();

/** "Șterge audio generat" also turns the option off, so nothing starts again (M9 decision 11). */
const keepNothing =
  (): BookThunk =>
  async (dispatch, getState, { bookRepository }) => {
    for (const book of selectBooksInOrder(getState())) {
      if (book.keepAudio) {
        const meta = await bookRepository.updateMeta(book.id, {
          keepAudio: false,
        });
        if (meta) {
          dispatch(bookUpserted(meta));
        }
      }
    }
  };

/** Kept books are turned into audio after boot, an import, a book change or a new voice (M9). */
export function createKeptAudioListeners(extra: BookDependencies) {
  const listeners = createListenerMiddleware({
    extra,
    onError: error => logger.warn('keptAudio: a listener failed', error),
  });
  const startListening = listeners.startListening as StartListening;
  let queue: KeptAudioQueue | null = null;
  /** The names of the last listed Kokoro voices, for the notification. */
  const names = new Map<string, string>();
  startListening({
    matcher: isAnyOf(
      libraryHydrated,
      settingsHydrated,
      settingsChanged,
      bookUpserted,
      bookRemoved,
      wholeBookStopped,
    ),
    effect: (_action, { getState, dispatch }) => {
      queue ??= takeOver(extra.ttsEngine, {
        ttsEngine: extra.ttsEngine,
        books: () => selectBooksInOrder(getState()),
        voiceIds: async () => {
          const voices = await dispatch(loadKokoroVoices());
          for (const { id, name } of voices) {
            if (name !== undefined) {
              names.set(id, name);
            }
          }
          return voices.map(voice => voice.id);
        },
        start: (book, voiceId) => {
          const notice = wholeBookNotice(
            i18n.t,
            book.title,
            names.get(voiceId),
          );
          dispatch(
            prepareWholeBook(book.id, notice, { keep: true, voiceId }),
          ).catch(error => logger.warn('keptAudio: starting a book', error));
        },
        isComplete: (book, voiceId) =>
          dispatch(readPreparedProgress(book.id, voiceId)).then(
            found => found?.finished === true,
            () => false,
          ),
      });
      queue.sync();
    },
  });
  startListening({
    actionCreator: generatedAudioClearRequested,
    effect: (_action, { dispatch }) => dispatch(keepNothing()),
  });
  return listeners.middleware;
}

function takeOver(
  ttsEngine: TtsEngine,
  host: ConstructorParameters<typeof KeptAudioQueue>[0],
): KeptAudioQueue {
  active.get(ttsEngine)?.dispose();
  const queue = new KeptAudioQueue(host);
  active.set(ttsEngine, queue);
  return queue;
}
