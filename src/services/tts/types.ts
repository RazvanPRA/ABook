/** A voice installed on the device that speaks without a connection. */
export interface Voice {
  readonly id: string;
  readonly name: string;
  /** BCP 47: `ro-RO`. */
  readonly language: string;
  /** The platform's own scale, higher is better; neural voices rank above every system voice. */
  readonly quality: number;
  /** `neural`: Piper or Kokoro on the device (M6); `system`: the platform's engine. */
  readonly kind: VoiceKind;
}

export type VoiceKind = 'system' | 'neural';

/**
 * `engine`: there is no speech engine, or it stopped answering. `language`: it can't speak the
 * book's language. `synthesis`: this sentence failed. `model`: a neural model is missing or didn't
 * load. `storage`: preparing to disk would go over the size cap.
 */
export const TTS_ERROR_CODES = [
  'engine',
  'language',
  'synthesis',
  'model',
  'storage',
] as const;
export type TtsErrorCode = (typeof TTS_ERROR_CODES)[number];

export class TtsError extends Error {
  constructor(readonly code: TtsErrorCode) {
    super(`Speech failed: ${code}`);
    this.name = 'TtsError';
  }
}

export interface SpeakOptions {
  /** `null`: the platform's default voice of `language`. */
  readonly voiceId: string | null;
  readonly language: string;
  readonly rate: number;
  readonly pitch: number;
  /** The book it belongs to: a neural voice plays its prepared audio when there is some (M6). */
  readonly bookId?: string | null;
  /** `waitedMs`: from `speak` to the first audio; 0 for the system voice. */
  onStart(info: { readonly waitedMs: number }): void;
  onDone(): void;
  onError(error: TtsError): void;
}

/** The sentences that will be spoken next, in order: a neural voice prepares them ahead (M6). */
export interface PrefetchRequest {
  /** The voice they will be spoken with; `null` or a system voice clears what was prepared. */
  readonly voiceId: string | null;
  readonly texts: readonly string[];
}

/** Sentences of a book to have on disk for a neural voice, in reading order (M6 step 7). */
export interface PrepareRequest {
  readonly bookId: string;
  /** `null` or a system voice: stop preparing. */
  readonly voiceId: string | null;
  readonly texts: readonly string[];
  /** The whole book, only while charging, with its notification's texts; missing: what the play needs. */
  readonly wholeBook?: WholeBookNotice | null;
  /** A kept book (M9): the whole book is also prepared on battery, above 20%. */
  readonly keep?: boolean;
}

/** The notification of a whole book being prepared; every text translated. */
export interface WholeBookNotice {
  readonly title: string;
  /** While it is being prepared; the percentage follows. */
  readonly working: string;
  /** While it waits for the charger. */
  readonly waiting: string;
  /** While a kept book waits because the battery is low (M9). */
  readonly lowBattery: string;
  readonly channelName: string;
}

/** How far the last `prepare` is. */
export interface PrepareProgress {
  readonly bookId: string;
  readonly voiceId: string;
  /** Sentences on disk in a row from the first of the request. */
  readonly ready: number;
  /** Their audio, in ms at speed 1. */
  readonly readyMs: number;
  readonly total: number;
  /** Synthesis time over audio length, averaged; 0 before the first sentence was prepared. */
  readonly rtf: number;
  /** Why the first sentence not ready couldn't be prepared; `null` while it may still be. */
  readonly error: TtsErrorCode | null;
  /** The whole book's job: `ready` counts every sentence on disk, not only those in a row. */
  readonly whole: boolean;
  /** For the whole book: being prepared now (charging, or a kept book on battery). */
  readonly working: boolean;
  /** For a kept whole book: waiting, because the battery is low and the phone isn't charging. */
  readonly lowBattery: boolean;
  /** Sentences on disk in a row from the first of the request, and their audio in ms. */
  readonly inRow: number;
  readonly inRowMs: number;
  /** For the whole book: the job is over, every sentence on disk or failed (M9). */
  readonly finished: boolean;
}

/** Sentences of a book whose audio on disk is asked for (M9). */
export interface PreparedProgressRequest {
  readonly bookId: string;
  readonly voiceId: string;
  readonly texts: readonly string[];
}

/** Bytes the voices keep on the device (M7 step 3). */
export interface TtsStorageInfo {
  /** Kokoro's prepared audio of every book. */
  readonly audioBytes: number;
  /** The limit the prepared audio is kept under. */
  readonly audioCapBytes: number;
  /** The shipped neural models; fixed for an install. */
  readonly modelBytes: number;
}

/**
 * The system voice, one utterance at a time. `speak` replaces what is being spoken, and the
 * callbacks of a replaced or stopped utterance are never called.
 */
export interface TtsEngine {
  /** Every offline voice, best first. Rejects with a `TtsError` when there is no engine. */
  listVoices(): Promise<Voice[]>;
  speak(text: string, options: SpeakOptions): void;
  /** Replaces the sentences prepared ahead; the one being spoken is kept. The system voice ignores it. */
  prefetch(request: PrefetchRequest): void;
  /** Replaces what a neural voice prepares to disk; progress comes through `onPrepare`. */
  prepare(request: PrepareRequest): void;
  onPrepare(listener: (progress: PrepareProgress) => void): () => void;
  /** Stops preparing the whole book. */
  cancelWholeBook(): void;
  /** Loads a neural voice's model now (a voice was just chosen); nothing for the others. */
  warmUp(voiceId: string): void;
  /** Removes everything prepared for a book. */
  removePrepared(bookId: string): Promise<void>;
  /** The books whose prepared audio is never removed to make room (M9). */
  setKeptBooks(bookIds: readonly string[]): void;
  /** The limit for every book's prepared audio, in bytes; a lower one frees the least recently played. */
  setPreparedCap(bytes: number): void;
  /** Removes the prepared audio of every book not in `bookIds` (after a restore). */
  keepPrepared(bookIds: readonly string[]): void;
  /** Removes every book's prepared audio and stops the whole book's preparation. */
  removeAllPrepared(): Promise<void>;
  /**
   * What of the sentences is on disk for the voice, without preparing anything (M9): `whole`, never
   * `working`; `finished` when every sentence is there.
   */
  preparedProgress(request: PreparedProgressRequest): Promise<PrepareProgress>;
  /** What the voices keep on the device: prepared audio, its limit, the models. */
  storageInfo(): Promise<TtsStorageInfo>;
  stop(): Promise<void>;
  isSpeaking(): Promise<boolean>;
  /** The voice was, or would be, interrupted: a call, another player, headphones unplugged. */
  onInterruption(listener: () => void): () => void;
  /** The system's voice settings; rejects where there are none. */
  openSettings(): Promise<void>;
}
