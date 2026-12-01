import {
  createListenerMiddleware,
  type TypedStartListening,
} from '@reduxjs/toolkit';
import {
  bookRemoved,
  bookUpserted,
  selectImportingBookId,
} from '@/features/book';
import { selectSettings, settingsChanged } from '@/features/settings';
import { playbackRequested, voiceSampleRequested } from '@/shared/domain';
import { logger } from '@/shared/utils';
import type {
  PlayerAppState,
  PlayerDependencies,
  PlayerDispatch,
} from '../model/dependencies';
import { speakVoiceSample } from '../services/speakVoiceSample';
import { openBook, refreshBook } from './openBook';
import { forgetBook, peekRuntime, takeOver } from './runtime';
import { selectSession } from './selectors';

type StartListening = TypedStartListening<
  PlayerAppState,
  PlayerDispatch,
  PlayerDependencies
>;

function followBooks(startListening: StartListening): void {
  startListening({
    actionCreator: playbackRequested,
    effect: ({ payload }, api) => openBook(api, payload, true),
  });
  startListening({
    actionCreator: bookUpserted,
    effect: ({ payload }, api) => {
      if (payload.id === selectSession(api.getState()).bookId) {
        return refreshBook(api, payload.id);
      }
      return undefined;
    },
  });
  startListening({
    actionCreator: bookRemoved,
    effect: ({ payload }, api) => forgetBook(api, payload),
  });
  // An import that stalls or is cancelled changes no book
  startListening({
    predicate: (_action, now, before) =>
      selectImportingBookId(now) !== selectImportingBookId(before),
    effect: (_action, api) => {
      const { bookId } = selectSession(api.getState());
      return bookId === null ? undefined : refreshBook(api, bookId);
    },
  });
}

function followSettings(startListening: StartListening): void {
  startListening({
    actionCreator: settingsChanged,
    effect: (_action, { getState, getOriginalState, extra }) => {
      const runtime = peekRuntime(extra);
      const now = selectSettings(getState());
      const before = selectSettings(getOriginalState());
      if (
        now.voiceId !== before.voiceId ||
        now.defaultRate !== before.defaultRate ||
        now.pitch !== before.pitch
      ) {
        runtime?.session.settingsChanged();
      }
      if (now.backgroundPlayback !== before.backgroundPlayback) {
        runtime?.notice.update(runtime.session.snapshot());
      }
    },
  });
}

/** Settings' "Ascultă o mostră": the book pauses, then the sample is spoken (one voice owner). */
function followSamples(startListening: StartListening): void {
  startListening({
    actionCreator: voiceSampleRequested,
    effect: async (_action, { getState, extra }) => {
      const session = peekRuntime(extra)?.session;
      const status = session?.snapshot().status;
      if (status === 'playing' || status === 'loading') {
        session?.pause();
      }
      const { voiceId, defaultRate, pitch } = selectSettings(getState());
      await speakVoiceSample(extra.ttsEngine, {
        voiceId,
        rate: defaultRate,
        pitch,
      });
    },
  });
}

/** The player's reactions to what happens in the app; the store adds its middleware. */
export function createPlayerListeners(extra: PlayerDependencies) {
  takeOver(extra);
  const listeners = createListenerMiddleware({
    extra,
    onError: error => logger.warn('player: a listener failed', error),
  });
  const startListening = listeners.startListening as StartListening;
  followBooks(startListening);
  followSettings(startListening);
  followSamples(startListening);
  return listeners.middleware;
}
