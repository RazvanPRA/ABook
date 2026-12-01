import { preparingMinutes } from '../preparingMinutes';

describe('preparingMinutes', () => {
  it('rounds what is ready down and what is needed up', () => {
    expect(preparingMinutes({ readyMs: 150_000, neededMs: 361_000 })).toEqual({
      ready: 2,
      needed: 7,
    });
  });

  it('needs at least a minute', () => {
    expect(preparingMinutes({ readyMs: 0, neededMs: 1 })).toEqual({
      ready: 0,
      needed: 1,
    });
  });

  it('never shows more ready than needed', () => {
    expect(preparingMinutes({ readyMs: 130_000, neededMs: 60_000 })).toEqual({
      ready: 1,
      needed: 1,
    });
  });
});
