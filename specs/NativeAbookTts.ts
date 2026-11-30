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
}

/** The sentences to synthesize ahead with a neural voice; replaces the previous window. */
export interface PrefetchRequest {
  voiceId: string | null;
  texts: Array<string>;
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
  stop(): Promise<void>;
  isSpeaking(): Promise<boolean>;
  /** Opens the system's voice settings; rejects when there are none. */
  openSettings(): Promise<void>;
  /** Android: starts the foreground service, or changes its notification. iOS: nothing. */
  showPlayback(info: PlaybackNotice): void;
  hidePlayback(): void;
  readonly onUtterance: CodegenTypes.EventEmitter<UtteranceEvent>;
  readonly onPlaybackCommand: CodegenTypes.EventEmitter<PlaybackCommandEvent>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('AbookTts');
