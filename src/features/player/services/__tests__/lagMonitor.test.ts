import {
  isBehind,
  LAG_LIMIT_MS,
  LAG_STREAK,
  nextLagStreak,
} from '../lagMonitor';

const slow = { waitedMs: LAG_LIMIT_MS + 1, counted: true };
const onTime = { waitedMs: LAG_LIMIT_MS, counted: true };

describe('lagMonitor', () => {
  it('counts the sentences in a row that waited over the limit', () => {
    expect(nextLagStreak(0, slow)).toBe(1);
    expect(nextLagStreak(2, slow)).toBe(3);
  });

  it('a sentence on time starts over', () => {
    expect(nextLagStreak(2, onTime)).toBe(0);
  });

  it('a sentence that does not count starts over, however slow', () => {
    expect(nextLagStreak(2, { ...slow, counted: false })).toBe(0);
  });

  it(`is behind after ${LAG_STREAK} in a row`, () => {
    expect(LAG_STREAK).toBe(3);
    expect(isBehind(LAG_STREAK - 1)).toBe(false);
    expect(isBehind(LAG_STREAK)).toBe(true);
  });
});
