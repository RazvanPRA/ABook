import type { PrepareProgress, Voice } from '@/services/tts';
import { isPlayOn } from '../../playerView';
import { RO_VOICE } from '@/services/tts/testing';
import { sentenceText as s } from '../../../__fixtures__/chapters';
import {
  makeBook,
  settle,
  setupSession,
} from '../../../__fixtures__/sessionSetup';

const neural = (id: string, quality: number): Voice => ({
  id,
  name: id,
  language: 'ro-RO',
  quality,
  kind: 'neural',
});
const KOKORO = neural('neural:kokoro:af_heart', 900);
const PIPER = neural('neural:piper:lessac', 1000);

const ones = (length: number) => Array.from({ length }, () => 1);
/** Each test sentence ("Fraza 0.1.") is 10 characters; 1 s of audio each, at 1.2 RTF. */
const SECOND = 1000;

/** Kokoro is chosen, Piper is installed: Piper reads while Kokoro is prepared (M6 step 10). */
async function setupBridge(chapters = [ones(4), ones(3), ones(3)]) {
  const setup = setupSession({ ...chapters });
  setup.engine.voices = [KOKORO, PIPER, RO_VOICE];
  setup.settings.voiceId = KOKORO.id;
  await setup.start(makeBook(chapters));
  const asked = () => setup.engine.prepares.at(-1);
  /** `ready` sentences of the last request are on disk. */
  const prepared = async (
    ready: number,
    extra: Partial<PrepareProgress> = {},
  ) => {
    const request = asked();
    setup.engine.progress({
      bookId: request?.bookId ?? '',
      voiceId: request?.voiceId ?? '',
      ready,
      readyMs: ready * SECOND,
      total: request?.texts.length ?? 0,
      rtf: 1.2,
      error: null,
      whole: false,
      working: false,
      lowBattery: false,
      inRow: 0,
      inRowMs: 0,
      finished: false,
      ...extra,
    });
    await settle();
  };
  const next = async () => {
    setup.engine.complete();
    await settle();
  };
  const voice = () => setup.engine.last?.options.voiceId;
  return { ...setup, asked, prepared, next, voice };
}

describe('the bridge voice', () => {
  it('waits for the first progress: the chapter may be prepared already', async () => {
    const setup = await setupBridge();
    expect(setup.engine.speaking).toBeNull();
    await setup.prepared(4);
    expect(setup.engine.speaking).toBe(s(0, 0));
    expect(setup.voice()).toBe(KOKORO.id);
  });

  it('reads the chapter with Piper while Kokoro prepares the next one', async () => {
    const setup = await setupBridge();
    await setup.prepared(0);
    expect(setup.engine.speaking).toBe(s(0, 0));
    expect(setup.voice()).toBe(PIPER.id);
    expect(setup.status()).toBe('playing');
    await setup.next();
    expect(setup.voice()).toBe(PIPER.id);
    expect(setup.asked()).toMatchObject({
      voiceId: KOKORO.id,
      texts: [s(1, 0), s(1, 1), s(1, 2)],
    });
    expect(setup.session.snapshot().preparing).toMatchObject({
      bridged: true,
      readyMs: 0,
    });
    // The prefetch window is Piper's, read live
    expect(setup.engine.windows.at(-1)?.voiceId).toBe(PIPER.id);
  });

  it('Kokoro takes over at the next chapter once its lead covers it', async () => {
    const setup = await setupBridge();
    await setup.prepared(0);
    await setup.next();
    await setup.prepared(3);
    expect(setup.session.snapshot().preparing).toMatchObject({ bridged: true });
    await setup.next();
    await setup.next();
    expect(setup.voice()).toBe(PIPER.id);
    await setup.next();
    expect(setup.engine.speaking).toBe(s(1, 0));
    expect(setup.voice()).toBe(KOKORO.id);
    expect(setup.asked()?.texts[0]).toBe(s(1, 0));
    expect(setup.session.snapshot().preparing).toBeNull();
  });

  it('Piper reads the next chapter too when the lead is short, and Kokoro prepares the one after', async () => {
    const setup = await setupBridge();
    await setup.prepared(0);
    await setup.next();
    // Chapter 1 is being prepared, none of it ready yet
    await setup.prepared(0);
    for (let i = 0; i < 3; i += 1) {
      await setup.next();
    }
    expect(setup.engine.speaking).toBe(s(1, 0));
    expect(setup.voice()).toBe(PIPER.id);
    // Chapter 2 is read into memory as chapter 1 starts
    await setup.next();
    expect(setup.asked()?.texts).toEqual([s(2, 0), s(2, 1), s(2, 2)]);
  });

  it('Kokoro falling behind mid-chapter hands the rest of it to Piper', async () => {
    const setup = await setupBridge();
    await setup.prepared(0);
    await setup.next();
    // One sentence of chapter 1: 2 s missing need 0.64 s of lead
    await setup.prepared(1);
    for (let i = 0; i < 3; i += 1) {
      await setup.next();
    }
    expect(setup.voice()).toBe(KOKORO.id);
    await setup.next();
    expect(setup.engine.speaking).toBe(s(1, 1));
    expect(setup.voice()).toBe(PIPER.id);
    expect(setup.asked()?.texts[0]).toBe(s(2, 0));
  });

  it('a broken Piper model leaves the play waiting for Kokoro', async () => {
    const setup = await setupBridge();
    await setup.prepared(0);
    setup.engine.fail('model');
    await settle();
    expect(setup.engine.speaking).toBeNull();
    expect(setup.session.snapshot()).toMatchObject({
      status: 'loading',
      preparing: { bridged: false },
      voiceFallback: null,
    });
    await setup.prepared(4);
    expect(setup.voice()).toBe(KOKORO.id);
  });

  it('another Kokoro voice, prepared here, takes over from Piper at once', async () => {
    const setup = await setupBridge();
    await setup.prepared(0);
    expect(setup.voice()).toBe(PIPER.id);
    const bella = neural('neural:kokoro:af_bella', 899);
    setup.engine.voices = [KOKORO, bella, PIPER, RO_VOICE];
    setup.settings.voiceId = bella.id;
    setup.session.settingsChanged();
    await settle();
    await setup.prepared(4);
    expect(setup.engine.speaking).toBe(s(0, 0));
    expect(setup.voice()).toBe(bella.id);
  });

  it('a voice read live never bridges', async () => {
    const setup = await setupBridge();
    setup.settings.voiceId = PIPER.id;
    setup.session.settingsChanged();
    await settle();
    expect(setup.voice()).toBe(PIPER.id);
    expect(setup.asked()).toMatchObject({ voiceId: null, texts: [] });
    expect(setup.session.snapshot().preparing).toBeNull();
  });

  it('stays paused while Kokoro goes on preparing: the button shows play, and play resumes', async () => {
    const setup = await setupBridge();
    await setup.prepared(0);
    expect(setup.voice()).toBe(PIPER.id);
    setup.session.pause();
    expect(setup.status()).toBe('paused');
    // Kokoro's preparation keeps reporting while the play is paused (M7 step 9, on the emulator)
    await setup.prepared(1);
    expect(setup.session.snapshot().preparing).toBeNull();
    expect(isPlayOn(setup.session.snapshot())).toBe(false);
    setup.session.play();
    await settle();
    expect(setup.status()).toBe('playing');
  });
});
