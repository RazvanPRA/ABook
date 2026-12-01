import {
  DEFAULT_MS_PER_CHAR,
  DEFAULT_RTF,
  LEAD_MARGIN,
  leadNeededMs,
  mayPlay,
  type PreparedState,
} from '../preparationLead';

/** 10 sentences of 100 characters ready (60 s), 1000 characters missing. */
const STATE: PreparedState = {
  ready: 10,
  readyMs: 60_000,
  readyChars: 1000,
  missingChars: 1000,
  rtf: 1.2,
};

describe('leadNeededMs', () => {
  it('is the missing audio times r·s − 1, with the margin', () => {
    expect(leadNeededMs(STATE, 1)).toBeCloseTo(
      60_000 * (1.2 * LEAD_MARGIN - 1),
    );
  });

  it('grows with the speed', () => {
    expect(leadNeededMs(STATE, 1.5)).toBeCloseTo(
      60_000 * (1.2 * LEAD_MARGIN * 1.5 - 1),
    );
  });

  it('is zero when synthesis keeps up, or nothing is missing', () => {
    expect(leadNeededMs({ ...STATE, rtf: 0.5 }, 1)).toBe(0);
    expect(leadNeededMs({ ...STATE, missingChars: 0 }, 2)).toBe(0);
  });

  it('uses the defaults before anything was prepared', () => {
    const none = { ...STATE, ready: 0, readyMs: 0, readyChars: 0, rtf: 0 };
    expect(leadNeededMs(none, 1)).toBeCloseTo(
      1000 * DEFAULT_MS_PER_CHAR * (DEFAULT_RTF * LEAD_MARGIN - 1),
    );
  });
});

describe('mayPlay', () => {
  it('never before the current sentence is prepared', () => {
    expect(mayPlay({ ...STATE, ready: 0 }, { rate: 1, chained: true })).toBe(
      false,
    );
  });

  it('after play or a seek, only with the lead', () => {
    expect(mayPlay(STATE, { rate: 1, chained: false })).toBe(true);
    expect(mayPlay(STATE, { rate: 2, chained: false })).toBe(false);
  });

  it('a sentence that follows the last one plays once it is prepared', () => {
    expect(mayPlay(STATE, { rate: 2, chained: true })).toBe(true);
  });
});
