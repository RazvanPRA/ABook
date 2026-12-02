import { cancelWholeBook } from '@/features/book';
import { bookRemoved, bookUpserted } from '@/features/library';
import { settingsChanged, settingsHydrated } from '@/features/settings';
import type { PrepareProgress } from '@/services/tts';
import {
  DEFAULT_SETTINGS,
  generatedAudioClearRequested,
  type BookId,
} from '@/shared/domain';
import { BOOK_IDS } from '@/shared/domain/__fixtures__/books';
import { featureDependencies } from '../dependencies';
import { createAppStore } from '../store';
import { A, B, playerApp, settle } from '../__fixtures__/playerApp';

const C = BOOK_IDS[2] as BookId;
const KOKORO = 'neural:kokoro:af_heart';
const KOKORO_OTHER = 'neural:kokoro:am_michael';
const PIPER = 'neural:piper:lessac';

/** Two kept books and one that isn't; the library lists them C, B, A. */
async function keptLibrary() {
  const app = await playerApp(
    { id: A, meta: { keepAudio: true } },
    { id: B, meta: { keepAudio: true } },
    { id: C },
  );
  return app;
}

async function withVoice(
  app: Awaited<ReturnType<typeof keptLibrary>>,
  voiceId: string | null,
) {
  app.store.dispatch(settingsHydrated({ ...DEFAULT_SETTINGS, voiceId }));
  await settle();
}

const whole = (
  bookId: BookId,
  extra: Partial<PrepareProgress> = {},
): PrepareProgress => ({
  bookId,
  voiceId: KOKORO,
  ready: 0,
  readyMs: 0,
  total: 12,
  rtf: 1.2,
  error: null,
  whole: true,
  working: true,
  lowBattery: false,
  inRow: 0,
  inRowMs: 0,
  finished: false,
  ...extra,
});

describe('kept books (M9 step 5)', () => {
  it('prepares the first kept book in library order, kept, with every sentence', async () => {
    const app = await keptLibrary();
    await withVoice(app, KOKORO);
    expect(app.tts.prepares).toHaveLength(1);
    expect(app.tts.prepares[0]).toMatchObject({
      bookId: B,
      voiceId: KOKORO,
      keep: true,
      wholeBook: { working: 'Se pregătește vocea' },
    });
    expect(app.tts.prepares[0]?.texts).toHaveLength(12);
    expect(app.tts.keptBooks.at(-1)).toEqual([B, A]);
    expect(app.tts.otherVoicesRemoved).toEqual([
      { bookId: B, keptVoiceId: KOKORO },
    ]);
  });

  it('goes on with the next book when one is over or full, then stops asking', async () => {
    const app = await keptLibrary();
    await withVoice(app, KOKORO);
    app.tts.progress(whole(B, { ready: 5 }));
    await settle();
    expect(app.tts.prepares).toHaveLength(1);
    app.tts.progress(whole(B, { ready: 12, finished: true }));
    await settle();
    expect(app.tts.prepares.at(-1)).toMatchObject({ bookId: A, keep: true });
    app.tts.progress(whole(A, { error: 'storage' }));
    await settle();
    expect(app.tts.prepares).toHaveLength(2);
    expect(app.tts.wholeCancels).toBe(0);
  });

  it('ignores the progress of the play and of another voice', async () => {
    const app = await keptLibrary();
    await withVoice(app, KOKORO);
    app.tts.progress(whole(B, { whole: false, finished: true }));
    app.tts.progress(whole(B, { voiceId: KOKORO_OTHER, finished: true }));
    await settle();
    expect(app.tts.prepares).toHaveLength(1);
  });

  it('gives the slot to a book prepared on demand, and takes it back after', async () => {
    const app = await keptLibrary();
    await withVoice(app, KOKORO);
    app.tts.progress(whole(C, { ready: 1 }));
    await settle();
    expect(app.tts.prepares).toHaveLength(1);
    app.tts.progress(whole(C, { ready: 12, finished: true }));
    await settle();
    expect(app.tts.prepares.at(-1)).toMatchObject({ bookId: B, keep: true });
    expect(app.tts.prepares).toHaveLength(2);
  });

  it('takes the slot back when the book prepared on demand is stopped', async () => {
    const app = await keptLibrary();
    await withVoice(app, KOKORO);
    app.tts.progress(whole(C, { ready: 1 }));
    await settle();
    await app.store.dispatch(cancelWholeBook());
    await settle();
    expect(app.tts.prepares.at(-1)).toMatchObject({ bookId: B, keep: true });
    expect(app.tts.prepares).toHaveLength(2);
  });

  it('waits for a voice prepared ahead, and stops when another kind is chosen', async () => {
    const app = await keptLibrary();
    await withVoice(app, PIPER);
    expect(app.tts.prepares).toHaveLength(0);
    expect(app.tts.keptBooks.at(-1)).toEqual([B, A]);
    app.store.dispatch(settingsChanged({ voiceId: KOKORO }));
    await settle();
    expect(app.tts.prepares).toHaveLength(1);
    app.store.dispatch(settingsChanged({ voiceId: null }));
    await settle();
    expect(app.tts.wholeCancels).toBe(1);
  });

  it('prepares the book again for another Kokoro voice, dropping the old one', async () => {
    const app = await keptLibrary();
    await withVoice(app, KOKORO);
    app.store.dispatch(settingsChanged({ voiceId: KOKORO_OTHER }));
    await settle();
    expect(app.tts.prepares.at(-1)).toMatchObject({
      bookId: B,
      voiceId: KOKORO_OTHER,
    });
    expect(app.tts.otherVoicesRemoved.at(-1)).toEqual({
      bookId: B,
      keptVoiceId: KOKORO_OTHER,
    });
  });

  it('moves on when the book being prepared is removed or no longer kept', async () => {
    const app = await keptLibrary();
    await withVoice(app, KOKORO);
    app.store.dispatch(bookRemoved(B));
    await settle();
    expect(app.tts.prepares.at(-1)).toMatchObject({ bookId: A });
    expect(app.tts.keptBooks.at(-1)).toEqual([A]);
    const a = app.store.getState().library.entities[A];
    if (a) {
      app.store.dispatch(bookUpserted({ ...a, keepAudio: false }));
    }
    await settle();
    expect(app.tts.wholeCancels).toBe(1);
    expect(app.tts.keptBooks.at(-1)).toEqual([]);
  });

  it('starts an imported book once it is ready, not while it is imported', async () => {
    const app = await playerApp({
      id: A,
      meta: { keepAudio: true, status: 'processing' },
    });
    await withVoice(app, KOKORO);
    expect(app.tts.prepares).toHaveLength(0);
    const a = app.store.getState().library.entities[A];
    if (a) {
      app.store.dispatch(bookUpserted({ ...a, status: 'ready' }));
    }
    await settle();
    expect(app.tts.prepares.at(-1)).toMatchObject({ bookId: A, keep: true });
  });

  it('"Șterge audio generat" turns the option off for every book', async () => {
    const app = await keptLibrary();
    await withVoice(app, KOKORO);
    app.store.dispatch(generatedAudioClearRequested());
    await settle();
    const { bookRepository } = app.services;
    expect(await bookRepository.getMeta(A)).toMatchObject({ keepAudio: false });
    expect(await bookRepository.getMeta(B)).toMatchObject({ keepAudio: false });
    expect(app.tts.wholeCancels).toBeGreaterThanOrEqual(1);
    expect(app.tts.keptBooks.at(-1)).toEqual([]);
  });
  it('stops the job of the old store when a new store takes over', async () => {
    const app = await keptLibrary();
    await withVoice(app, KOKORO);
    const next = createAppStore(featureDependencies(app.services));
    next.dispatch(settingsHydrated({ ...DEFAULT_SETTINGS, voiceId: null }));
    await settle();
    expect(app.tts.wholeCancels).toBe(1);
    app.tts.progress(whole(B, { finished: true }));
    await settle();
    expect(app.tts.prepares).toHaveLength(1);
  });
});
