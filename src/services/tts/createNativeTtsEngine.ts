import type { TurboModule } from 'react-native';
import NativeAbookTts, {
  type NativeVoice,
  type Spec,
  type UtteranceEvent,
} from '../../../specs/NativeAbookTts';
import {
  TTS_ERROR_CODES,
  TtsError,
  type PrepareProgress,
  type PreparedProgressRequest,
  type SpeakOptions,
  type TtsEngine,
  type TtsErrorCode,
  type TtsStorageInfo,
  type Voice,
} from './types';

const toErrorCode = (code: string): TtsErrorCode =>
  TTS_ERROR_CODES.find(known => known === code) ?? 'synthesis';

const isUsable = (voice: NativeVoice) => voice.installed && !voice.network;

const byQuality = (a: Voice, b: Voice) =>
  b.quality - a.quality || a.id.localeCompare(b.id);

const toVoice = ({
  id,
  name,
  language,
  quality,
  kind,
}: NativeVoice): Voice => ({
  id,
  name,
  language,
  quality,
  kind: kind === 'neural' ? 'neural' : 'system',
});

interface Utterance {
  readonly id: string;
  readonly options: SpeakOptions;
}

/** Hands an event to the utterance it belongs to. */
function deliver(
  { options }: Utterance,
  { type, code, waitedMs }: UtteranceEvent,
): void {
  if (type === 'start') {
    options.onStart({ waitedMs });
  } else if (type === 'done') {
    options.onDone();
  } else if (type === 'error') {
    options.onError(new TtsError(toErrorCode(code)));
  }
}

type NativeTts = Omit<
  Spec,
  keyof TurboModule | 'showPlayback' | 'hidePlayback'
>;

/** The current utterance; late native events, matched by id, are dropped. */
function trackUtterance(native: Pick<NativeTts, 'onUtterance'>) {
  let current: Utterance | null = null;
  let spoken = 0;
  native.onUtterance(event => {
    const utterance = current;
    if (utterance?.id !== event.id) {
      return;
    }
    // Cleared first: the callback may already speak the next sentence
    if (event.type !== 'start') {
      current = null;
    }
    deliver(utterance, event);
  });
  return {
    begin: (options: SpeakOptions): string => {
      spoken += 1;
      const id = `u${spoken}`;
      current = { id, options };
      return id;
    },
    drop: () => {
      current = null;
    },
  };
}

async function usableVoices(native: Pick<NativeTts, 'getVoices'>) {
  try {
    const voices = await native.getVoices();
    return voices.filter(isUsable).map(toVoice).sort(byQuality);
  } catch {
    throw new TtsError('engine');
  }
}

/** What is on disk (M9); the texts go as a copy, the native error code as ours. */
async function preparedProgressOf(
  native: NativeTts,
  { bookId, voiceId, texts }: PreparedProgressRequest,
): Promise<PrepareProgress> {
  const { error, ...progress } = await native.getPreparedProgress({
    bookId,
    voiceId,
    texts: [...texts],
  });
  return { ...progress, error: error ? toErrorCode(error) : null };
}

/** Only the three sizes: the native map may carry more. */
async function storageInfoOf(
  native: Pick<NativeTts, 'getStorageInfo'>,
): Promise<TtsStorageInfo> {
  const { audioBytes, audioCapBytes, modelBytes } =
    await native.getStorageInfo();
  return { audioBytes, audioCapBytes, modelBytes };
}

/** The `interruption` playback commands; the notification's buttons go elsewhere. */
function onInterruptionOf(
  native: Pick<NativeTts, 'onPlaybackCommand'>,
  listener: () => void,
): () => void {
  const subscription = native.onPlaybackCommand(({ type }) => {
    if (type === 'interruption') {
      listener();
    }
  });
  return () => subscription.remove();
}

/** `TtsEngine` over the `AbookTts` TurboModule. */
export function createNativeTtsEngine(
  native: NativeTts = NativeAbookTts,
): TtsEngine {
  const utterance = trackUtterance(native);
  return {
    listVoices: () => usableVoices(native),
    speak(text, options) {
      const id = utterance.begin(options);
      const { voiceId, language, rate, pitch, bookId = null } = options;
      native.speak({ id, text, voiceId, language, rate, pitch, bookId });
    },
    prefetch: ({ voiceId, texts }) =>
      native.prefetch({ voiceId, texts: [...texts] }),
    prepare: ({ bookId, voiceId, texts, wholeBook = null, keep = false }) =>
      native.prepare({ bookId, voiceId, texts: [...texts], wholeBook, keep }),
    cancelWholeBook: () => native.cancelWholeBook(),
    warmUp: voiceId => native.warmUp(voiceId),
    onPrepare(listener) {
      const subscription = native.onPrepare(({ error, ...progress }) =>
        listener({ ...progress, error: error ? toErrorCode(error) : null }),
      );
      return () => subscription.remove();
    },
    preparedProgress: request => preparedProgressOf(native, request),
    removePrepared: bookId => native.removePrepared(bookId),
    setKeptBooks: bookIds => native.setKeptBooks([...bookIds]),
    setPreparedCap: bytes => native.setPreparedCap(bytes),
    keepPrepared: bookIds => native.keepPrepared([...bookIds]),
    removeAllPrepared: () => native.removeAllPrepared(),
    storageInfo: () => storageInfoOf(native),
    async stop() {
      utterance.drop();
      await native.stop();
    },
    isSpeaking: () => native.isSpeaking(),
    onInterruption: listener => onInterruptionOf(native, listener),
    openSettings: () => native.openSettings(),
  };
}
