import type { Voice } from '@/services/tts';
import { RO_VOICE } from '@/services/tts/testing';
import { perfLog } from '@/shared/utils';
import { sentenceText as s } from '../../../__fixtures__/chapters';
import {
  makeBook,
  settle,
  setupSession,
} from '../../../__fixtures__/sessionSetup';
import { LAG_LIMIT_MS } from '../../lagMonitor';

const neural = (id: string): Voice => ({
  id,
  name: id,
  language: 'ro-RO',
  quality: 1000,
  kind: 'neural',
});
const PIPER = neural('neural:piper:lessac');
const KOKORO = neural('neural:kokoro:af_heart');
const SLOW = LAG_LIMIT_MS + 100;

const ones = (length: number) => Array.from({ length }, () => 1);

async function setupWith(voices: Voice[], length = 10) {
  const chapters = [ones(length)];
  const setup = setupSession({ ...chapters });
  setup.engine.voices = voices;
  await setup.start(makeBook(chapters));
  const voiceOf = (index: number) =>
    setup.engine.utterances[index]?.options.voiceId;
  /** Ends the current sentence after it waited `waitedMs`, and lets the next one start. */
  const finish = async (waitedMs: number) => {
    setup.engine.complete(waitedMs);
    await settle();
  };
  /** The engine has prepared every sentence asked for (or failed to, with `error`). */
  const preparedAll = (error: 'model' | null = null) => {
    const asked = setup.engine.prepares.at(-1);
    setup.engine.progress({
      bookId: asked?.bookId ?? '',
      voiceId: asked?.voiceId ?? '',
      ready: error ? 0 : (asked?.texts.length ?? 0),
      readyMs: error ? 0 : 60_000,
      total: asked?.texts.length ?? 0,
      rtf: 1.2,
      error,
      whole: false,
      working: false,
      lowBattery: false,
      inRow: 0,
      inRowMs: 0,
      finished: false,
    });
  };
  return { ...setup, voiceOf, finish, preparedAll };
}

describe('a model that fails', () => {
  it('gives way to the system voice on the same sentence, at once', async () => {
    const setup = await setupWith([PIPER, RO_VOICE]);
    expect(setup.voiceOf(0)).toBe(PIPER.id);
    setup.engine.fail('model');
    await settle();
    expect(setup.engine.spoken).toEqual([s(0, 0), s(0, 0)]);
    expect(setup.voiceOf(1)).toBe(RO_VOICE.id);
    expect(setup.session.snapshot()).toMatchObject({
      status: 'playing',
      voiceFallback: 'model',
    });
    await setup.finish(0);
    expect(setup.voiceOf(2)).toBe(RO_VOICE.id);
  });

  it('without a system voice, it is the voice error', async () => {
    const setup = await setupWith([PIPER]);
    setup.engine.fail('model');
    await settle();
    expect(setup.session.snapshot()).toMatchObject({
      status: 'error',
      error: 'voice',
    });
  });

  it('a Kokoro model that fails gives way too', async () => {
    const setup = await setupWith([KOKORO, RO_VOICE]);
    // Preparing tells the model failed: the sentence is spoken, which fails the same way
    setup.preparedAll('model');
    await settle();
    setup.engine.fail('model');
    await settle();
    expect(setup.voiceOf(1)).toBe(RO_VOICE.id);
    expect(setup.session.snapshot().voiceFallback).toBe('model');
  });
});

describe('a live voice that falls behind', () => {
  it('gives way after three slow sentences in a row, repeating none', async () => {
    const setup = await setupWith([PIPER, RO_VOICE]);
    // The first sentence after play doesn't count
    await setup.finish(SLOW);
    await setup.finish(SLOW);
    await setup.finish(SLOW);
    expect(setup.session.snapshot().voiceFallback).toBeNull();
    setup.engine.start(SLOW);
    // The slow sentence plays to its end with the voice that started it
    expect(setup.session.snapshot().voiceFallback).toBe('slow');
    expect(setup.engine.speaking).toBe(s(0, 3));
    await setup.finish(0);
    expect(setup.engine.spoken).toEqual([0, 1, 2, 3, 4].map(i => s(0, i)));
    expect(setup.voiceOf(3)).toBe(PIPER.id);
    expect(setup.voiceOf(4)).toBe(RO_VOICE.id);
    expect(setup.engine.window.length).toBeGreaterThan(0);
    expect(setup.engine.windows.at(-1)?.voiceId).toBe(RO_VOICE.id);
  });

  it('a sentence on time starts the count over', async () => {
    const setup = await setupWith([PIPER, RO_VOICE]);
    for (const waited of [0, SLOW, SLOW, 0, SLOW, SLOW]) {
      await setup.finish(waited);
    }
    expect(setup.session.snapshot().voiceFallback).toBeNull();
  });

  it('the first sentence after a seek is not counted', async () => {
    const setup = await setupWith([PIPER, RO_VOICE]);
    await setup.finish(0);
    await setup.finish(SLOW);
    await setup.finish(SLOW);
    setup.session.seekSentence(1);
    await settle();
    // The sentence it landed on, then two counted ones
    await setup.finish(SLOW);
    await setup.finish(SLOW);
    await setup.finish(SLOW);
    expect(setup.session.snapshot().voiceFallback).toBeNull();
    await setup.finish(SLOW);
    expect(setup.session.snapshot().voiceFallback).toBe('slow');
  });

  it('nor the first one after a pause', async () => {
    const setup = await setupWith([PIPER, RO_VOICE]);
    await setup.finish(0);
    await setup.finish(SLOW);
    await setup.finish(SLOW);
    setup.session.pause();
    setup.session.play();
    await settle();
    await setup.finish(SLOW);
    expect(setup.session.snapshot().voiceFallback).toBeNull();
  });

  it('Kokoro waits for its sentences: never behind', async () => {
    const setup = await setupWith([KOKORO, RO_VOICE]);
    setup.preparedAll();
    await settle();
    for (let i = 0; i < 6; i += 1) {
      await setup.finish(SLOW * 10);
    }
    expect(setup.session.snapshot().voiceFallback).toBeNull();
    expect(setup.voiceOf(6)).toBe(KOKORO.id);
  });
});

describe('the M8 gap marker', () => {
  it('marks every counted sentence that waited for its audio, for any voice', async () => {
    const mark = jest.spyOn(perfLog, 'mark').mockImplementation(() => {});
    const setup = await setupWith([KOKORO, RO_VOICE]);
    setup.preparedAll();
    await settle();
    // The first sentence after play isn't counted; one on time isn't a gap
    await setup.finish(SLOW);
    await setup.finish(0);
    await setup.finish(250.4);
    const waits = mark.mock.calls.filter(([event]) => event === 'wait');
    expect(waits).toEqual([['wait', { ms: 250 }]]);
    mark.mockRestore();
  });
});

describe('after giving way', () => {
  async function fallenBack() {
    const setup = await setupWith([PIPER, RO_VOICE]);
    setup.engine.fail('model');
    await settle();
    return setup;
  }

  it('the notice is cleared once shown, the system voice stays', async () => {
    const setup = await fallenBack();
    setup.session.acknowledgeVoice();
    expect(setup.session.snapshot().voiceFallback).toBeNull();
    setup.session.pause();
    setup.session.play();
    await settle();
    expect(setup.engine.last?.options.voiceId).toBe(RO_VOICE.id);
  });

  it('choosing a voice tries it again', async () => {
    const setup = await fallenBack();
    setup.settings.voiceId = PIPER.id;
    setup.session.settingsChanged();
    await settle();
    expect(setup.engine.last?.options.voiceId).toBe(PIPER.id);
  });

  it('new speed keeps the system voice', async () => {
    const setup = await fallenBack();
    setup.settings.rate = 1.5;
    setup.session.settingsChanged();
    await settle();
    expect(setup.engine.last?.options).toMatchObject({
      voiceId: RO_VOICE.id,
      rate: 1.5,
    });
  });

  it('closing the book ends it', async () => {
    const setup = await fallenBack();
    setup.session.close();
    await setup.start();
    expect(setup.engine.last?.options.voiceId).toBe(PIPER.id);
    expect(setup.session.snapshot().voiceFallback).toBeNull();
  });
});
