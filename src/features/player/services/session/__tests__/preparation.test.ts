import type { PrepareProgress, Voice } from '@/services/tts';
import { RO_VOICE } from '@/services/tts/testing';
import { sentenceText as s } from '../../../__fixtures__/chapters';
import {
  makeBook,
  settle,
  setupSession,
} from '../../../__fixtures__/sessionSetup';

const KOKORO: Voice = {
  id: 'neural:kokoro:af_heart',
  name: 'Kokoro · Heart',
  language: 'ro-RO',
  quality: 900,
  kind: 'neural',
};

const ones = (length: number) => Array.from({ length }, () => 1);
/** Each test sentence ("Fraza 0.1.") is 10 characters; 1 s of audio each, at 1.2 RTF. */
const SECOND = 1000;

async function setupKokoro(chapters = [ones(4), ones(3)]) {
  const setup = setupSession({ ...chapters });
  setup.engine.voices = [KOKORO, RO_VOICE];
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
  return { ...setup, asked, prepared };
}

describe('a voice prepared ahead', () => {
  it('asks for the rest of the chapter and the next one, and waits', async () => {
    const setup = await setupKokoro();
    // The next chapter is read at once, not at 80%
    expect(setup.readChapter.mock.calls.map(call => call[1])).toEqual([0, 1]);
    expect(setup.asked()).toMatchObject({
      voiceId: KOKORO.id,
      texts: [s(0, 0), s(0, 1), s(0, 2), s(0, 3)],
    });
    expect(setup.engine.speaking).toBeNull();
    expect(setup.session.snapshot()).toMatchObject({
      status: 'loading',
      preparing: { readyMs: 0 },
    });
  });

  it('plays once the lead covers the chapter, from disk', async () => {
    const setup = await setupKokoro();
    await setup.prepared(1);
    // 3 s missing at 1.2 × 1.1 RTF: 0.96 s of lead needed, 1 s ready
    expect(setup.engine.speaking).toBe(s(0, 0));
    expect(setup.engine.last?.options.bookId).toBe(setup.asked()?.bookId);
    expect(setup.session.snapshot()).toMatchObject({
      status: 'playing',
      preparing: null,
    });
  });

  it('a faster speed needs more lead, told in listening time', async () => {
    const setup = await setupKokoro();
    setup.settings.rate = 2;
    setup.session.settingsChanged();
    await setup.prepared(1);
    expect(setup.engine.speaking).toBeNull();
    const preparing = setup.session.snapshot().preparing;
    expect(preparing?.readyMs).toBe(500);
    expect(preparing?.neededMs).toBeGreaterThan(500);
    await setup.prepared(3);
    expect(setup.engine.speaking).toBe(s(0, 0));
  });

  it('the next sentence plays as soon as it is prepared, or waits for it', async () => {
    const setup = await setupKokoro();
    await setup.prepared(1);
    setup.engine.complete();
    await settle();
    // Asked again from the next sentence, which isn't on disk yet
    expect(setup.asked()?.texts[0]).toBe(s(0, 1));
    expect(setup.engine.speaking).toBeNull();
    expect(setup.status()).toBe('loading');
    await setup.prepared(3);
    expect(setup.engine.spoken).toEqual([s(0, 0), s(0, 1)]);
  });

  it('keeps the progress it had when moving one sentence on', async () => {
    const setup = await setupKokoro();
    await setup.prepared(4);
    setup.engine.complete();
    await settle();
    expect(setup.engine.speaking).toBe(s(0, 1));
  });

  it('includes the next chapter once it is in memory', async () => {
    const setup = await setupKokoro();
    await setup.prepared(4);
    setup.engine.complete();
    await settle();
    expect(setup.asked()?.texts).toEqual([
      s(0, 1),
      s(0, 2),
      s(0, 3),
      s(1, 0),
      s(1, 1),
      s(1, 2),
    ]);
  });

  it('a sentence that can not be prepared is spoken anyway', async () => {
    const setup = await setupKokoro();
    await setup.prepared(0, { error: 'synthesis' });
    expect(setup.engine.speaking).toBe(s(0, 0));
  });

  it('a pause while waiting stops waiting', async () => {
    const setup = await setupKokoro();
    setup.session.pause();
    expect(setup.session.snapshot()).toMatchObject({
      status: 'paused',
      preparing: null,
    });
    await setup.prepared(4);
    expect(setup.engine.speaking).toBeNull();
  });

  it('ignores the progress of another book or voice', async () => {
    const setup = await setupKokoro();
    await setup.prepared(4, { bookId: 'other' });
    await setup.prepared(4, { voiceId: RO_VOICE.id });
    expect(setup.engine.speaking).toBeNull();
  });

  it('another voice stops the preparation', async () => {
    const setup = await setupKokoro();
    setup.settings.voiceId = RO_VOICE.id;
    setup.session.settingsChanged();
    await settle();
    expect(setup.asked()).toMatchObject({ voiceId: null, texts: [] });
    expect(setup.engine.speaking).toBe(s(0, 0));
  });

  it('another voice chosen while paused stops it at once, and nothing speaks (M8 step 7)', async () => {
    const setup = await setupKokoro();
    await setup.prepared(1);
    setup.session.pause();
    await settle();
    const asked = setup.engine.prepares.length;
    setup.settings.voiceId = RO_VOICE.id;
    setup.session.settingsChanged();
    await settle();
    expect(setup.engine.prepares).toHaveLength(asked + 1);
    expect(setup.asked()).toMatchObject({ voiceId: null, texts: [] });
    expect(setup.engine.speaking).toBeNull();
    expect(setup.session.snapshot().status).toBe('paused');
  });

  it('closing the book stops it', async () => {
    const setup = await setupKokoro();
    setup.session.close();
    expect(setup.asked()).toMatchObject({ voiceId: null, texts: [] });
  });

  it('a live voice asks nothing to be prepared', async () => {
    const setup = setupSession();
    await setup.start();
    setup.session.close();
    expect(setup.engine.prepares).toEqual([]);
  });
});
