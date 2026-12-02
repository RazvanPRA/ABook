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
import { generatedAudioCleared } from '@/shared/domain';
import { i18n } from '@/shared/i18n';
import { logger } from '@/shared/utils';
import type { BookDependencies, BookRootState } from '../model/dependencies';
import { wholeBookNotice } from '../services/wholeBookNotice';
import { KeptAudioQueue } from './keptAudioQueue';
import {
  loadKokoroVoices,
  prepareWholeBook,
  readPreparedProgress,
} from './wholeBookThunks';

type Dispatch = ThunkDispatch<BookRootState, BookDependencies, UnknownAction>;
type StartListening = TypedStartListening<
  BookRootState,
  Dispatch,
  BookDependencies
>;

/** The queue of the newest store, per voice; Android may create the store again in one process. */
const active = new WeakMap<TtsEngine, KeptAudioQueue>();

/**
 * Every ready book is turned into audio after boot, an import, a book change or a new voice (M9,
 * step 6d), and all over again after "Șterge audio generat".
 */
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
          dispatch(prepareWholeBook(book.id, notice, voiceId)).catch(error =>
            logger.warn('keptAudio: starting a book', error),
          );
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
    actionCreator: generatedAudioCleared,
    effect: () => queue?.reset(),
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
