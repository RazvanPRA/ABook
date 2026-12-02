export interface StallMeter {
  /** Starts measuring from `now` (also after the app was in the background). */
  reset(now: number): void;
  /** The gap since the last tick when it is longer than the limit, `null` otherwise. */
  tick(now: number): number | null;
}

/**
 * Fed by a short JS timer: a tick that comes late means the JS thread was busy that long.
 */
export function createStallMeter(limitMs: number): StallMeter {
  let last: number | null = null;
  return {
    reset: now => {
      last = now;
    },
    tick: now => {
      const gap = last === null ? 0 : now - last;
      last = now;
      return gap > limitMs ? gap : null;
    },
  };
}
