import { bridgeVoiceOf, neuralModelOf, preparedAhead } from '../preparedAhead';
import type { Voice } from '../types';

describe('preparedAhead', () => {
  it.each([
    ['neural:kokoro:af_heart', true],
    ['neural:piper:lessac', false],
    ['en-us-x-tpc-local', false],
    ['kokoro', false],
    ['system:kokoro:x', false],
    [null, false],
  ])('%s → %s', (voiceId, expected) => {
    expect(preparedAhead(voiceId)).toBe(expected);
  });
});

describe('neuralModelOf', () => {
  it.each([
    ['neural:kokoro:af_heart', 'kokoro'],
    ['neural:piper:lessac', 'piper'],
    ['neural:', null],
    ['en-us-x-tpc-local', null],
    [null, null],
  ])('%s → %s', (voiceId, expected) => {
    expect(neuralModelOf(voiceId)).toBe(expected);
  });
});

describe('bridgeVoiceOf', () => {
  const voice = (id: string, kind: Voice['kind'], quality: number): Voice => ({
    id,
    name: id,
    language: 'en-US',
    quality,
    kind,
  });

  it('is the best neural voice read live', () => {
    expect(
      bridgeVoiceOf([
        voice('neural:kokoro:af_heart', 'neural', 900),
        voice('en-us-x-tpc-local', 'system', 400),
        voice('neural:piper:lessac', 'neural', 1000),
      ]),
    ).toBe('neural:piper:lessac');
  });

  it('is none without one: Kokoro and the system voices never bridge', () => {
    expect(
      bridgeVoiceOf([
        voice('neural:kokoro:af_heart', 'neural', 900),
        voice('en-us-x-tpc-local', 'system', 400),
      ]),
    ).toBeNull();
  });
});
