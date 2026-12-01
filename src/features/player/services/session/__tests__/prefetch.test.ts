import type { Voice } from '@/services/tts';
import { RO_VOICE } from '@/services/tts/testing';
import { sentenceText as s } from '../../../__fixtures__/chapters';
import {
  makeBook,
  settle,
  setupSession,
} from '../../../__fixtures__/sessionSetup';

const NEURAL: Voice = {
  id: 'neural:piper:lessac',
  name: 'Piper · Lessac',
  language: 'ro-RO',
  quality: 1000,
  kind: 'neural',
};

const ones = (length: number) => Array.from({ length }, () => 1);

describe('sentences prepared ahead', () => {
  it('sends the next three after each sentence, with the voice that reads', async () => {
    const chapters = [ones(6)];
    const setup = setupSession({ ...chapters });
    await setup.start(makeBook(chapters));
    expect(setup.engine.windows).toEqual([
      { voiceId: RO_VOICE.id, texts: [s(0, 1), s(0, 2), s(0, 3)] },
    ]);
    setup.engine.complete();
    await settle();
    expect(setup.engine.window).toEqual([s(0, 2), s(0, 3), s(0, 4)]);
    expect(setup.engine.windows).toHaveLength(2);
  });

  it('at a chapter end, takes only the chapters already in memory', async () => {
    const chapters = [ones(5), [2], [3]];
    const setup = setupSession({ ...chapters });
    await setup.start(makeBook(chapters), [0, 3]);
    // The next chapter is only being read at 80%
    expect(setup.engine.window).toEqual([s(0, 4)]);
    setup.engine.complete();
    await settle();
    expect(setup.engine.window).toEqual([s(1, 0)]);
    setup.engine.complete();
    await settle();
    // A one-sentence chapter is all past 80%: the next one is read only now
    expect(setup.engine.window).toEqual([]);
    setup.engine.complete();
    await settle();
    expect(setup.engine.speaking).toBe(s(2, 0));
  });

  it('after ten quick taps the last window wins', async () => {
    const chapters = [ones(30)];
    const setup = setupSession({ ...chapters });
    await setup.start(makeBook(chapters));
    for (let i = 0; i < 10; i += 1) {
      setup.session.seekSentence(1);
    }
    await settle();
    expect(setup.engine.speaking).toBe(s(0, 10));
    expect(setup.engine.windows).toHaveLength(11);
    expect(setup.engine.window).toEqual([s(0, 11), s(0, 12), s(0, 13)]);
  });

  it('a pause keeps what was prepared, and play sends it again', async () => {
    const setup = setupSession();
    await setup.start();
    setup.session.pause();
    expect(setup.engine.windows).toHaveLength(1);
    setup.session.play();
    await settle();
    expect(setup.engine.windows).toHaveLength(2);
    expect(setup.engine.window).toEqual([s(0, 1), s(0, 2)]);
  });

  it('a new voice prepares for itself', async () => {
    const setup = setupSession();
    setup.engine.voices = [NEURAL, RO_VOICE];
    await setup.start();
    expect(setup.engine.windows[0]?.voiceId).toBe(NEURAL.id);
    setup.settings.voiceId = RO_VOICE.id;
    setup.session.settingsChanged();
    await settle();
    expect(setup.engine.windows[1]).toEqual({
      voiceId: RO_VOICE.id,
      texts: [s(0, 1), s(0, 2)],
    });
  });

  it('closing the book drops what was prepared', async () => {
    const setup = setupSession();
    await setup.start();
    setup.session.close();
    expect(setup.engine.windows.at(-1)).toEqual({ voiceId: null, texts: [] });
  });
});
