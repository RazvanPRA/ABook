import {
  TurboModuleRegistry,
  type CodegenTypes,
  type TurboModule,
} from 'react-native';

export interface NativeVoice {
  id: string;
  name: string;
  /** BCP 47, two-letter language: `ro-RO`. */
  language: string;
  /** The engine's own scale, higher is better; only good for sorting. */
  quality: number;
  /** Speaks only with a connection. */
  network: boolean;
  installed: boolean;
  /** `system` (the platform engine) | `neural` (Piper, Kokoro; ids `neural:<model>:<speaker>`). */
  kind: string;
}

export interface SpeakRequest {
  id: string;
  text: string;
  voiceId: string | null;
  /** BCP 47; used when `voiceId` is null. */
  language: string;
  rate: number;
  pitch: number;
  /** The book it belongs to: its prepared audio is played when there is some (M6 step 7). */
  bookId: string | null;
}

/** The sentences to synthesize ahead with a neural voice; replaces the previous window. */
export interface PrefetchRequest {
  voiceId: string | null;
  texts: Array<string>;
}

/** The notification of a whole book being prepared; every text translated. */
export interface WholeBookNotice {
  title: string;
  /** While it is being prepared; the percentage follows. */
  working: string;
  /** While it waits for the charger. */
  waiting: string;
  /** While a kept book waits because the battery is low (M9). */
  lowBattery: string;
  channelName: string;
}

/** Sentences of a book to have on disk for a neural voice, in reading order (M6 step 7). */
export interface PrepareRequest {
  bookId: string;
  /** `null` or a system voice: stop preparing. */
  voiceId: string | null;
  texts: Array<string>;
  /**
   * The whole book, only while charging, with its notification; `null`: what the play needs next.
   * The two are kept apart, so the play never replaces the whole book's job.
   */
  wholeBook: WholeBookNotice | null;
  /** A kept book (M9): the whole book is also prepared on battery, above 20%. */
  keep: boolean;
}

/** How far the last `prepare` is; sent at once, then after each sentence. */
export interface PrepareEvent {
  bookId: string;
  voiceId: string;
  /** Sentences on disk in a row from the first of the request. */
  ready: number;
  /** Their audio, in ms at speed 1. */
  readyMs: number;
  total: number;
  /** Synthesis time over audio length, averaged over the prepared sentences; 0 before the first. */
  rtf: number;
  /** Why the first sentence not ready couldn't be prepared (`model` | `synthesis` | `storage`); empty while it may be. */
  error: string;
  /** For the whole book: `ready` counts every sentence on disk, not only those in a row. */
  whole: boolean;
  /** For the whole book: it is being prepared now (charging, or a kept book on battery). */
  working: boolean;
  /** For a kept whole book: it waits because the battery is low and the phone isn't charging. */
  lowBattery: boolean;
  /** Sentences on disk in a row from the first of the request, and their audio in ms. */
  inRow: number;
  inRowMs: number;
  /** For the whole book: the job is over, every sentence on disk or failed (M9). */
  finished: boolean;
}

/** Sentences of a book whose audio on disk is asked for (M9). */
export interface PreparedProgressRequest {
  bookId: string;
  voiceId: string;
  texts: Array<string>;
}

/** What the voices keep on the device (M7 step 3), in bytes. */
export interface StorageInfo {
  /** Kokoro's prepared audio of every book. */
  audioBytes: number;
  /** The limit the prepared audio is kept under. */
  audioCapBytes: number;
  /** The shipped neural models with their espeak-ng data; fixed for an install. */
  modelBytes: number;
}

export interface UtteranceEvent {
  id: string;
  /** `start` | `done` | `error`. */
  type: string;
  /** Only for `error`: `engine` | `language` | `synthesis` | `model`; empty otherwise. */
  code: string;
  /** Only for `start`: ms from `speak` to the first audio (0 for the system voice). */
  waitedMs: number;
}

export interface PlaybackNotice {
  title: string;
  text: string;
  playing: boolean;
  actionLabel: string;
  channelName: string;
}

export interface PlaybackCommandEvent {
  /**
   * `interruption`: something else is heard (a call, another player) or the headphones are gone.
   * `play` | `pause`: the notification's button. `stop`: the app was swiped away.
   */
  type: string;
}

/**
 * The voices: the system one (Android `TextToSpeech`, iOS `AVSpeechSynthesizer`) and, on Android,
 * the neural ones (sherpa-onnx). One utterance at a time.
 */
export interface Spec extends TurboModule {
  getVoices(): Promise<Array<NativeVoice>>;
  /** Replaces whatever is being spoken; what happens to it is reported by `onUtterance`. */
  speak(request: SpeakRequest): void;
  /** Neural voices only; the system voice ignores it. */
  prefetch(request: PrefetchRequest): void;
  /** Replaces what is being prepared; progress comes through `onPrepare`. iOS: nothing. */
  prepare(request: PrepareRequest): void;
  /** Stops preparing the whole book. */
  cancelWholeBook(): void;
  /** Loads a neural voice's model now; nothing for a system voice. iOS: nothing. */
  warmUp(voiceId: string): void;
  /** Removes everything prepared for a book. */
  removePrepared(bookId: string): Promise<void>;
  /** The books whose prepared audio is never removed to make room (M9). iOS: nothing. */
  setKeptBooks(bookIds: Array<string>): void;
  /**
   * The limit for every book's prepared audio, in bytes (M7 step 5). Lowering it removes the least
   * recently played books' audio until it fits. iOS: nothing.
   */
  setPreparedCap(bytes: number): void;
  /** Removes the prepared audio of every book not in `bookIds` (a restored library, M7 step 8). */
  keepPrepared(bookIds: Array<string>): void;
  /** Removes everything prepared, for every book, after stopping the whole book's preparation. */
  removeAllPrepared(): Promise<void>;
  /**
   * What of `texts` is on disk for the voice, without preparing anything (M9): `whole`, never
   * `working`; `finished` when every sentence is there. Read off the main thread. iOS: nothing ready.
   */
  getPreparedProgress(request: PreparedProgressRequest): Promise<PrepareEvent>;
  /** Sizes for the Settings storage section; read off the main thread. iOS: zeros. */
  getStorageInfo(): Promise<StorageInfo>;
  stop(): Promise<void>;
  isSpeaking(): Promise<boolean>;
  /** Opens the system's voice settings; rejects when there are none. */
  openSettings(): Promise<void>;
  /** Android: starts the foreground service, or changes its notification. iOS: nothing. */
  showPlayback(info: PlaybackNotice): void;
  hidePlayback(): void;
  readonly onUtterance: CodegenTypes.EventEmitter<UtteranceEvent>;
  readonly onPlaybackCommand: CodegenTypes.EventEmitter<PlaybackCommandEvent>;
  readonly onPrepare: CodegenTypes.EventEmitter<PrepareEvent>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('AbookTts');
