import { cancelWholeBook } from '@/features/book';
import { bookRemoved, bookUpserted } from '@/features/library';
import { settingsChanged, settingsHydrated } from '@/features/settings';
import type { PrepareProgress } from '@/services/tts';
import {
  DEFAULT_SETTINGS,
  generatedAudioClearRequested,
  playbackRequested,
  toChapterIndex,
  type BookId,
} from '@/shared/domain';
import { KOKORO_VOICES } from '@/services/tts/testing';
import { BOOK_IDS } from '@/shared/domain/__fixtures__/books';
import { featureDependencies } from '../dependencies';
import { createAppStore, hydrateStore } from '../store';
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
    expect(app.tts.removed).toEqual([]);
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

  it('prepares the book for another Kokoro voice and back, keeping both voices', async () => {
    const app = await keptLibrary();
    await withVoice(app, KOKORO);
    app.store.dispatch(settingsChanged({ voiceId: KOKORO_OTHER }));
    await settle();
    expect(app.tts.prepares.at(-1)).toMatchObject({
      bookId: B,
      voiceId: KOKORO_OTHER,
    });
    app.store.dispatch(settingsChanged({ voiceId: KOKORO }));
    await settle();
    expect(app.tts.prepares.at(-1)).toMatchObject({
      bookId: B,
      voiceId: KOKORO,
    });
    expect(app.tts.removed).toEqual([]);
    expect(app.tts.allRemoved).toBe(0);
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

describe('kept books already on disk (M9 audit, C)', () => {
  it('skips a book complete on disk without starting it', async () => {
    const app = await keptLibrary();
    app.tts.onDisk.set(B, { ready: 12 });
    await withVoice(app, KOKORO);
    expect(app.tts.prepares.map(request => request.bookId)).toEqual([A]);
  });

  it('starts nothing when every kept book is complete', async () => {
    const app = await keptLibrary();
    app.tts.onDisk.set(A, { ready: 12 });
    app.tts.onDisk.set(B, { ready: 12 });
    await withVoice(app, KOKORO);
    expect(app.tts.prepares).toEqual([]);
    expect(app.tts.wholeCancels).toBe(0);
  });

  it('a check overtaken by a newer change starts nothing', async () => {
    const app = await keptLibrary();
    await withVoice(app, KOKORO);
    app.store.dispatch(settingsChanged({ voiceId: KOKORO_OTHER }));
    app.store.dispatch(settingsChanged({ voiceId: KOKORO }));
    await settle();
    expect(app.tts.prepares.map(request => request.voiceId)).toEqual([KOKORO]);
  });
});

describe('kept audio is not reset (M9 audit)', () => {
  /** Nothing restarted, cancelled or removed since the first preparation. */
  const untouched = (app: Awaited<ReturnType<typeof keptLibrary>>) => {
    expect(app.tts.prepares.filter(request => request.wholeBook)).toHaveLength(
      1,
    );
    expect(app.tts.wholeCancels).toBe(0);
    expect(app.tts.removed).toEqual([]);
    expect(app.tts.allRemoved).toBe(0);
  };

  it.each([
    ['speed', { defaultRate: 1.5 }],
    ['pitch', { pitch: 1.2 }],
    ['highlight', { highlightSentence: false }],
    ['background playback', { backgroundPlayback: false }],
    ['chapters before listening', { readyChapters: 5 as const }],
    ['the audio limit', { audioCapMb: 512 as const }],
  ])('a change of %s keeps the job and the audio', async (_name, change) => {
    const app = await keptLibrary();
    await withVoice(app, KOKORO);
    app.store.dispatch(settingsChanged(change));
    await settle();
    untouched(app);
  });

  it('a live voice and back pauses the job, then goes on with the same book, removing nothing', async () => {
    const app = await keptLibrary();
    await withVoice(app, KOKORO);
    app.store.dispatch(settingsChanged({ voiceId: PIPER }));
    await settle();
    app.store.dispatch(settingsChanged({ voiceId: KOKORO }));
    await settle();
    expect(app.tts.wholeCancels).toBe(1);
    expect(
      app.tts.prepares.filter(request => request.wholeBook).map(r => r.bookId),
    ).toEqual([B, B]);
    expect(app.tts.removed).toEqual([]);
  });

  it('playing a later chapter of a kept book keeps the whole job', async () => {
    const app = await keptLibrary();
    app.tts.voices = [
      ...app.tts.voices,
      {
        id: KOKORO,
        name: 'Kokoro · Heart',
        language: 'en-US',
        quality: 1000,
        kind: 'neural',
      },
    ];
    await withVoice(app, KOKORO);
    app.store.dispatch(
      playbackRequested({ bookId: B, chapter: toChapterIndex(2) }),
    );
    await settle();
    const plays = app.tts.prepares.filter(request => !request.wholeBook);
    expect(plays.length).toBeGreaterThan(0);
    expect(plays.every(request => request.keep !== true)).toBe(true);
    untouched(app);
  });

  it('at boot the kept books reach the voice before the audio limit', async () => {
    const app = await keptLibrary();
    const next = createAppStore(featureDependencies(app.services));
    const kept = jest.spyOn(app.tts, 'setKeptBooks');
    const cap = jest.spyOn(app.tts, 'setPreparedCap');
    hydrateStore(next.dispatch, {
      books: await app.services.bookRepository.listBooks(),
      settings: { ...DEFAULT_SETTINGS, voiceId: KOKORO },
    });
    await settle();
    expect(kept).toHaveBeenCalledWith(expect.arrayContaining([A, B]));
    const [keptFirst] = kept.mock.invocationCallOrder;
    const [capFirst] = cap.mock.invocationCallOrder;
    expect(keptFirst).toBeLessThan(capFirst ?? 0);
  });
});

describe('every Kokoro voice (M9 step 6c)', () => {
  const [HEART, BELLA, MICHAEL, FENRIR] = KOKORO_VOICES.map(voice => voice.id);

  /** One kept book, A, with the four Kokoro voices listed. */
  async function oneKept() {
    const app = await playerApp({ id: A, meta: { keepAudio: true } });
    app.tts.voices = [...app.tts.voices, ...KOKORO_VOICES];
    return app;
  }

  /** Finishes the job being prepared, as the engine would. */
  async function finishLast(app: Awaited<ReturnType<typeof oneKept>>) {
    const last = app.tts.prepares.at(-1);
    if (last?.voiceId) {
      app.tts.progress(
        whole(A, {
          voiceId: last.voiceId,
          ready: 12,
          finished: true,
        }),
      );
    }
    await settle();
  }

  const voicesPrepared = (app: Awaited<ReturnType<typeof oneKept>>) =>
    app.tts.prepares
      .filter(request => request.wholeBook)
      .map(request => request.voiceId);

  it('prepares a kept book in all four voices, the saved one first', async () => {
    const app = await oneKept();
    await withVoice(app, MICHAEL ?? null);
    await finishLast(app);
    await finishLast(app);
    await finishLast(app);
    await finishLast(app);
    expect(voicesPrepared(app)).toEqual([MICHAEL, HEART, BELLA, FENRIR]);
    expect(app.tts.prepares.every(request => request.keep)).toBe(true);
    expect(app.tts.prepares[1]?.wholeBook?.title).toMatch(/Kokoro · Heart$/);
    expect(app.tts.removed).toEqual([]);
  });

  it('prepares the Kokoro voices when the saved voice is Piper', async () => {
    const app = await oneKept();
    await withVoice(app, PIPER);
    await finishLast(app);
    expect(voicesPrepared(app)).toEqual([HEART, BELLA]);
  });

  it('skips only the voices complete on disk', async () => {
    const app = await oneKept();
    app.tts.onDisk.set(`${A}|${HEART}`, { ready: 12 });
    app.tts.onDisk.set(`${A}|${MICHAEL}`, { ready: 12 });
    await withVoice(app, HEART ?? null);
    await finishLast(app);
    expect(voicesPrepared(app)).toEqual([BELLA, FENRIR]);
  });

  it('a new saved voice goes first', async () => {
    const app = await oneKept();
    await withVoice(app, HEART ?? null);
    app.store.dispatch(settingsChanged({ voiceId: FENRIR }));
    await settle();
    expect(voicesPrepared(app)).toEqual([HEART, FENRIR]);
  });
});
