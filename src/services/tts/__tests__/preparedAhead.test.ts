import { preparedAhead } from '../preparedAhead';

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
