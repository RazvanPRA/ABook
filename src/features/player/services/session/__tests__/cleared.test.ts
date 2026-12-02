import type { PrepareProgress, Voice } from '@/services/tts';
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
const SECOND = 1000;

/** Kokoro chosen; `voices` decides whether Piper can bridge. */
async function setupCleared(voices: Voice[]) {
  const chapters = [ones(4), ones(3)];
  const setup = setupSession({ ...chapters });
  setup.engine.voices = voices;
  setup.settings.voiceId = KOKORO.id;
  await setup.start(makeBook(chapters));
  const asked = () => setup.engine.prepares.at(-1);
  const prepared = async (ready: number) => {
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
    } satisfies PrepareProgress);
    await settle();
  };
  const next = async () => {
    setup.engine.complete();
    await settle();
  };
  const voice = () => setup.engine.last?.options.voiceId;
  return { ...setup, asked, prepared, next, voice };
}

describe('the generated audio removed while Kokoro plays (M7 step 5)', () => {
  it('asks for the same sentences again and lets the current one finish', async () => {
    const setup = await setupCleared([KOKORO, RO_VOICE]);
    await setup.prepared(4);
    expect(setup.engine.speaking).toBe(s(0, 0));
    const before = setup.engine.prepares.length;

    setup.session.preparedAudioRemoved();

    expect(setup.engine.prepares).toHaveLength(before + 1);
    expect(setup.asked()).toMatchObject({
      voiceId: KOKORO.id,
      texts: [s(0, 0), s(0, 1), s(0, 2), s(0, 3), s(1, 0), s(1, 1), s(1, 2)],
    });
    expect(setup.engine.speaking).toBe(s(0, 0));
    expect(setup.status()).toBe('playing');
  });

  it('without a bridge voice, waits at the next sentence until it is prepared again', async () => {
    const setup = await setupCleared([KOKORO, RO_VOICE]);
    await setup.prepared(4);
    setup.session.preparedAudioRemoved();
    await setup.prepared(0);

    await setup.next();
    expect(setup.engine.speaking).toBeNull();
    expect(setup.status()).toBe('loading');

    await setup.prepared(3);
    expect(setup.engine.speaking).toBe(s(0, 1));
    expect(setup.voice()).toBe(KOKORO.id);
  });

  it('with Piper installed, Piper reads on from the next sentence', async () => {
    const setup = await setupCleared([KOKORO, PIPER, RO_VOICE]);
    await setup.prepared(4);
    expect(setup.voice()).toBe(KOKORO.id);
    setup.session.preparedAudioRemoved();
    await setup.prepared(0);

    await setup.next();
    // The engine answers each request at once (M6): nothing is on disk any more
    await setup.prepared(0);
    expect(setup.engine.speaking).toBe(s(0, 1));
    expect(setup.voice()).toBe(PIPER.id);
    expect(setup.status()).toBe('playing');
  });

  it('does nothing for a voice read live', async () => {
    const chapters = [ones(4)];
    const setup = setupSession({ ...chapters });
    setup.engine.voices = [RO_VOICE];
    await setup.start(makeBook(chapters));
    const before = setup.engine.prepares.length;
    setup.session.preparedAudioRemoved();
    expect(setup.engine.prepares).toHaveLength(before);
    expect(setup.engine.speaking).toBe(s(0, 0));
  });
});
