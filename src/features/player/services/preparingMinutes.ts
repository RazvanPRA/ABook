import type { Preparing } from './session';

/** "X din Y min": whole minutes ready, rounded down, of those needed, rounded up (at least 1). */
export function preparingMinutes({
  readyMs,
  neededMs,
}: Pick<Preparing, 'readyMs' | 'neededMs'>): {
  ready: number;
  needed: number;
} {
  const needed = Math.max(1, Math.ceil(neededMs / 60_000));
  return { ready: Math.min(Math.floor(readyMs / 60_000), needed), needed };
}
