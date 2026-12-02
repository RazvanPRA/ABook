import {
  TtsError,
  type PrefetchRequest,
  type PrepareProgress,
  type PreparedProgressRequest,
  type PrepareRequest,
  type SpeakOptions,
  type TtsEngine,
  type TtsErrorCode,
  type TtsStorageInfo,
  type Voice,
} from '../types';

import { EN_VOICE, RO_VOICE } from './voices';

export interface FakeUtterance {
  readonly text: string;
  readonly options: SpeakOptions;
}

/**
 * A `TtsEngine` for tests; it records the prefetch windows. Utterances end only on demand: `complete()` and `fail()` act on the
 * current one. `lateDone(n)` calls the n-th utterance's `onDone` even after it was replaced, as a
 * badly timed engine would.
 */
export class FakeTtsEngine implements TtsEngine {
  voices: Voice[] = [RO_VOICE, EN_VOICE];
  /** Without an engine, listing the voices rejects. */
  available = true;
  readonly utterances: FakeUtterance[] = [];
  /** Every `prefetch` request, in order. */
  readonly windows: PrefetchRequest[] = [];
  /** Every `prepare` request, in order. */
  readonly prepares: PrepareRequest[] = [];
  /** Books whose prepared audio was removed. */
  readonly removed: string[] = [];
  /** Every `setKeptBooks` list, in order. */
  readonly keptBooks: string[][] = [];
  /** What `storageInfo` reports; tests set it. */
  storage: TtsStorageInfo = {
    audioBytes: 0,
    audioCapBytes: 1024 * 1024 * 1024,
    modelBytes: 0,
  };
  /** Every limit sent, in order. */
  readonly caps: number[] = [];
  /** Every `keepPrepared` list, in order. */
  readonly kept: string[][] = [];
  /** How many times every book's prepared audio was removed. */
  allRemoved = 0;
  /** How many times the whole book's preparation was cancelled. */
  wholeCancels = 0;
  /** Voices whose model was asked to load. */
  readonly warmed: string[] = [];
  private prepareListeners: ((progress: PrepareProgress) => void)[] = [];
  stops = 0;
  settingsOpened = 0;
  private listeners: (() => void)[] = [];
  private current: FakeUtterance | null = null;
  private started = false;

  get spoken(): string[] {
    return this.utterances.map(({ text }) => text);
  }

  get last(): FakeUtterance | undefined {
    return this.utterances[this.utterances.length - 1];
  }

  /** What is being spoken, `null` while silent. */
  get speaking(): string | null {
    return this.current?.text ?? null;
  }

  async listVoices(): Promise<Voice[]> {
    if (!this.available) {
      throw new TtsError('engine');
    }
    return [...this.voices];
  }

  speak(text: string, options: SpeakOptions): void {
    this.current = { text, options };
    this.started = false;
    this.utterances.push(this.current);
  }

  /** The texts of the last `prefetch`, `[]` before any. */
  get window(): readonly string[] {
    return this.windows[this.windows.length - 1]?.texts ?? [];
  }

  prefetch(request: PrefetchRequest): void {
    this.windows.push(request);
  }

  prepare(request: PrepareRequest): void {
    this.prepares.push(request);
  }

  onPrepare(listener: (progress: PrepareProgress) => void): () => void {
    this.prepareListeners.push(listener);
    return () => {
      this.prepareListeners = this.prepareListeners.filter(
        known => known !== listener,
      );
    };
  }

  /** Tells the listeners how far a preparation is, as the native side would. */
  progress(progress: PrepareProgress): void {
    this.prepareListeners.forEach(listener => listener(progress));
  }

  warmUp(voiceId: string): void {
    this.warmed.push(voiceId);
  }

  cancelWholeBook(): void {
    this.wholeCancels += 1;
  }

  async removePrepared(bookId: string): Promise<void> {
    this.removed.push(bookId);
  }

  setKeptBooks(bookIds: readonly string[]): void {
    this.keptBooks.push([...bookIds]);
  }

  setPreparedCap(bytes: number): void {
    this.caps.push(bytes);
    this.storage = { ...this.storage, audioCapBytes: bytes };
  }

  keepPrepared(bookIds: readonly string[]): void {
    this.kept.push([...bookIds]);
  }

  async removeAllPrepared(): Promise<void> {
    this.allRemoved += 1;
    this.storage = { ...this.storage, audioBytes: 0 };
  }

  /**
   * What `preparedProgress` reports per book, or per `<bookId>|<voiceId>` for one voice (taken
   * first); nothing on disk for the others.
   */
  readonly onDisk = new Map<string, Partial<PrepareProgress>>();

  async preparedProgress({
    bookId,
    voiceId,
    texts,
  }: PreparedProgressRequest): Promise<PrepareProgress> {
    const found =
      this.onDisk.get(`${bookId}|${voiceId}`) ?? this.onDisk.get(bookId) ?? {};
    const ready = found.ready ?? 0;
    return {
      bookId,
      voiceId,
      ready,
      readyMs: 0,
      total: texts.length,
      rtf: 0,
      error: null,
      whole: true,
      working: false,
      lowBattery: false,
      inRow: ready,
      inRowMs: 0,
      finished: ready >= texts.length,
      ...found,
    };
  }

  async storageInfo(): Promise<TtsStorageInfo> {
    return { ...this.storage };
  }

  async stop(): Promise<void> {
    this.stops += 1;
    this.current = null;
  }

  async isSpeaking(): Promise<boolean> {
    return this.current !== null;
  }

  onInterruption(listener: () => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(known => known !== listener);
    };
  }

  interrupt(): void {
    this.listeners.forEach(listener => listener());
  }

  async openSettings(): Promise<void> {
    this.settingsOpened += 1;
  }

  /** The current utterance starts, after waiting `waitedMs` for its audio; once per utterance. */
  start(waitedMs = 0): void {
    if (this.current !== null && !this.started) {
      this.started = true;
      this.current.options.onStart({ waitedMs });
    }
  }

  /** Starts it if it hasn't (after `waitedMs`), then ends it. */
  complete(waitedMs = 0): void {
    const done = this.current;
    this.start(waitedMs);
    this.current = null;
    done?.options.onDone();
  }

  fail(code: TtsErrorCode = 'synthesis'): void {
    const failed = this.current;
    this.current = null;
    failed?.options.onError(new TtsError(code));
  }

  lateDone(index: number): void {
    this.utterances[index]?.options.onDone();
  }
}
