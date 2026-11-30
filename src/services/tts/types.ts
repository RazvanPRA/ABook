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
 * load.
 */
export const TTS_ERROR_CODES = [
  'engine',
  'language',
  'synthesis',
  'model',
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
  /** Removes everything prepared for a book. */
  removePrepared(bookId: string): Promise<void>;
  stop(): Promise<void>;
  isSpeaking(): Promise<boolean>;
  /** The voice was, or would be, interrupted: a call, another player, headphones unplugged. */
  onInterruption(listener: () => void): () => void;
  /** The system's voice settings; rejects where there are none. */
  openSettings(): Promise<void>;
}
