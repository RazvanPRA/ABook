import {
  preparedAhead,
  type PrepareProgress,
  type TtsEngine,
} from '@/services/tts';
import type { BookId, BookMeta } from '@/shared/domain';
import { logger } from '@/shared/utils';
import { doneKey, keptBookIds, nextKeptBook } from '../services/keptBooks';

/** What the queue reads and does; the store's listener gives it (M9 step 5). */
export interface KeptAudioHost {
  readonly ttsEngine: TtsEngine;
  /** The library, in order. */
  books(): readonly BookMeta[];
  /** The saved voice. */
  voiceId(): string | null;
  /** Sends the whole book to the voice, kept. */
  start(book: BookMeta, voiceId: string): void;
}

interface Running {
  readonly bookId: BookId;
  readonly voiceId: string;
}

/**
 * Books marked `keepAudio` are turned into audio one at a time, in library order, with the saved
 * voice when it is prepared ahead (Kokoro). `sync` after anything that may change which book is next
 * (boot, a book, the voice); the native side reports when the book is over, and the next one starts.
 */
export class KeptAudioQueue {
  private running: Running | null = null;
  private readonly done = new Set<string>();
  private sentKept: string | null = null;
  private readonly leave: () => void;

  constructor(private readonly host: KeptAudioHost) {
    this.leave = host.ttsEngine.onPrepare(progress =>
      this.progressed(progress),
    );
  }

  sync(): void {
    const books = this.host.books();
    this.sendKept(books);
    const voiceId = this.host.voiceId();
    const next =
      voiceId !== null && preparedAhead(voiceId)
        ? nextKeptBook(books, voiceId, this.done)
        : null;
    if (next === null || voiceId === null) {
      this.stop();
      return;
    }
    if (this.running?.bookId === next.id && this.running.voiceId === voiceId) {
      return;
    }
    this.running = { bookId: next.id, voiceId };
    // A book keeps one voice: its audio in the others goes (M9 decision 9)
    this.host.ttsEngine
      .removePrepared(next.id, voiceId)
      .catch(error => logger.warn('keptAudio: removing old voices', error));
    this.host.start(next, voiceId);
  }

  /** A new store took over: the old one's job stops with it. */
  dispose(): void {
    this.leave();
    this.stop();
  }

  private progressed(progress: PrepareProgress): void {
    const { running } = this;
    if (!progress.whole) {
      return;
    }
    if (running === null) {
      // A book prepared on demand is over: the slot is free again
      if (progress.finished) {
        this.sync();
      }
      return;
    }
    if (progress.bookId !== running.bookId) {
      // "Pregătește toată cartea" took the only slot; the queue waits until it is over
      this.running = null;
      return;
    }
    if (progress.voiceId !== running.voiceId) {
      return;
    }
    if (progress.finished || progress.error === 'storage') {
      this.done.add(doneKey(running.bookId, running.voiceId));
      this.running = null;
      this.sync();
    }
  }

  private stop(): void {
    if (this.running !== null) {
      this.running = null;
      this.host.ttsEngine.cancelWholeBook();
    }
  }

  private sendKept(books: readonly BookMeta[]): void {
    const ids = keptBookIds(books);
    const sent = ids.join(',');
    if (sent !== this.sentKept) {
      this.sentKept = sent;
      this.host.ttsEngine.setKeptBooks(ids);
    }
  }
}
