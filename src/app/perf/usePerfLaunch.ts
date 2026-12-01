import { useState } from 'react';
import { perfLog } from '@/shared/utils';
import { useStallTicker } from './useStallTicker';

/**
 * `perf` comes from the launch (`--ez abookPerf true`, read by MainActivity). It is turned on during
 * the first render, so `jsStart` is logged before anything else and every later marker counts.
 */
export function usePerfLaunch(perf: boolean): void {
  const [enabled] = useState(() => {
    if (perf) {
      perfLog.enable();
      perfLog.markOnce('jsStart');
    }
    return perfLog.isEnabled();
  });
  useStallTicker(enabled);
}
