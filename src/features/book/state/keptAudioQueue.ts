import type { PrepareProgress, TtsEngine } from '@/services/tts';
import type { BookId, BookMeta } from '@/shared/domain';
import { logger } from '@/shared/utils';
import {
  doneKey,
  keptBookIds,
  nextKeptJob,
  type KeptJob,
} from '../services/keptBooks';

/** What the queue reads and does; the store's listener gives it (M9 step 5). */
export interface KeptAudioHost {
  readonly ttsEngine: TtsEngine;
  /** The library, in order. */
  books(): readonly BookMeta[];
  /** The Kokoro voices, the saved one first (M9 step 6c); none: nothing to prepare. */
  voiceIds(): Promise<readonly string[]>;
  /** Sends the whole book to the voice, kept. */
  start(book: BookMeta, voiceId: string): void;
  /** Every sentence of the book is on disk for the voice already (M9); `false` when unknown. */
  isComplete(book: BookMeta, voiceId: string): Promise<boolean>;
}

interface Running {
  readonly bookId: BookId;
  readonly voiceId: string;
}

/**
 * Books marked `keepAudio` are turned into audio one at a time, in library order, in every voice
 * prepared ahead (Kokoro): the saved one for every book first, then the others (M9 step 6c). `sync` after anything that may change which book is next
 * (boot, a book, the voice); the native side reports when the book is over, and the next one starts.
 * A book already complete on disk is skipped without starting it (no notification at every start).
 */
export class KeptAudioQueue {
  private running: Running | null = null;
  private readonly done = new Set<string>();
  private sentKept: string | null = null;
  private readonly leave: () => void;
  /** The latest `sync`: an older one still checking the disk gives up. */
  private token = 0;
  private disposed = false;

  constructor(private readonly host: KeptAudioHost) {
    this.leave = host.ttsEngine.onPrepare(progress =>
      this.progressed(progress),
    );
  }

  sync(): void {
    this.token += 1;
    this.advance(this.token).catch(error =>
      logger.warn('keptAudio: choosing the next book', error),
    );
  }

  /** A new store took over: the old one's job stops with it. */
  dispose(): void {
    this.disposed = true;
    this.leave();
    this.stop();
  }

  private async advance(token: number): Promise<void> {
    const found = await this.nextJob();
    if (token !== this.token || this.disposed) {
      return;
    }
    if (found === null) {
      this.stop();
      return;
    }
    const { book: next, voiceId } = found;
    if (this.isRunning(next.id, voiceId)) {
      return;
    }
    const complete = await this.host.isComplete(next, voiceId);
    if (token !== this.token || this.disposed) {
      return;
    }
    if (complete) {
      this.done.add(doneKey(next.id, voiceId));
      await this.advance(token);
      return;
    }
    // Its audio in other voices stays, kept too (owner, 2026-12-02: trying a voice loses nothing)
    this.running = { bookId: next.id, voiceId };
    this.host.start(next, voiceId);
  }

  /** The next kept book and voice, after sending the kept ids; `null`: nothing to prepare. */
  private async nextJob(): Promise<KeptJob | null> {
    const books = this.host.books();
    this.sendKept(books);
    if (keptBookIds(books).length === 0) {
      return null;
    }
    const voiceIds = await this.host.voiceIds();
    return nextKeptJob(this.host.books(), voiceIds, this.done);
  }

  private isRunning(bookId: BookId, voiceId: string): boolean {
    return this.running?.bookId === bookId && this.running.voiceId === voiceId;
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
