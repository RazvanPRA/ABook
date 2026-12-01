import { useEffect } from 'react';
import { AppState } from 'react-native';
import { createStallMeter, perfLog } from '@/shared/utils';

/** One frame: a tick later than this plus the limit shows the JS thread was busy. */
export const STALL_TICK_MS = 16;
/** PROMPT §8: no JS stall over 100 ms while importing. */
export const STALL_LIMIT_MS = 100;

/**
 * While `active`, logs `AbookPerf stall ms=<gap>` for every JS stall over the limit. JS timers stop
 * in the background on Android, so the meter restarts when the app comes back (no false stall).
 */
export function useStallTicker(active: boolean): void {
  useEffect(() => {
    if (!active) {
      return;
    }
    const meter = createStallMeter(STALL_LIMIT_MS);
    meter.reset(Date.now());
    const timer = setInterval(() => {
      const gap = meter.tick(Date.now());
      if (gap !== null && AppState.currentState === 'active') {
        perfLog.mark('stall', { ms: gap });
      }
    }, STALL_TICK_MS);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        meter.reset(Date.now());
      }
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [active]);
}
