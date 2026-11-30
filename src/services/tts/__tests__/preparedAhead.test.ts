import { neuralModelOf, preparedAhead } from '../preparedAhead';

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
