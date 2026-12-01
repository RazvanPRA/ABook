import {
  createListenerMiddleware,
  type TypedStartListening,
} from '@reduxjs/toolkit';
import {
  bookRemoved,
  bookUpserted,
  selectImportingBookId,
} from '@/features/book';
import {
  selectSettings,
  settingsChanged,
  settingsHydrated,
} from '@/features/settings';
import {
  generatedAudioCleared,
  generatedAudioClearRequested,
  playbackRequested,
  voiceSampleRequested,
} from '@/shared/domain';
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

/** The native side keeps the generated audio under the limit (M7 decision 11). */
const sendAudioCap = (extra: PlayerDependencies, megabytes: number) =>
  extra.ttsEngine.setPreparedCap(megabytes * 1024 * 1024);

function followSettings(startListening: StartListening): void {
  startListening({
    actionCreator: settingsHydrated,
    effect: (_action, { getState, extra }) =>
      sendAudioCap(extra, selectSettings(getState()).audioCapMb),
  });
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
      if (now.audioCapMb !== before.audioCapMb) {
        sendAudioCap(extra, now.audioCapMb);
      }
    },
  });
}

/**
 * Settings' "Șterge audio generat": every book's generated audio goes, then the current play is
 * prepared again (M7 decision 12). Settings hears when it is done.
 */
function followAudioClears(startListening: StartListening): void {
  startListening({
    actionCreator: generatedAudioClearRequested,
    effect: async (_action, { dispatch, extra }) => {
      try {
        await extra.ttsEngine.removeAllPrepared();
        peekRuntime(extra)?.session.preparedAudioRemoved();
      } finally {
        dispatch(generatedAudioCleared());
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
  followAudioClears(startListening);
  return listeners.middleware;
}
