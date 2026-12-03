import { preparedAhead, type Voice } from '@/services/tts';
import { perfLog } from '@/shared/utils';
import { isBehind, nextLagStreak, type SentenceWait } from '../lagMonitor';
import { update } from './core';
import type { SessionCore, VoiceFallback } from './types';

export const systemVoices = (voices: readonly Voice[]): Voice[] =>
  voices.filter(({ kind }) => kind === 'system');

/**
 * The best system voice reads from the next sentence on, until the book is closed or another voice
 * is chosen; told once in the snapshot. `false` when it already happened.
 */
export function fallBack(core: SessionCore, reason: VoiceFallback): boolean {
  if (core.fallback !== null) {
    return false;
  }
  core.fallback = reason;
  core.voiceId = undefined;
  core.lagStreak = 0;
  update(core, { voiceFallback: reason });
  return true;
}

/** At a sentence's start: a live neural voice that keeps making the playback wait falls back. */
export function noteWait(core: SessionCore, wait: SentenceWait): void {
  // A gap between sentences, counted by the M8 measurements (off unless launched for them)
  if (wait.counted && wait.waitedMs > 0) {
    perfLog.mark('wait', { ms: Math.round(wait.waitedMs) });
  }
  if (core.fallback !== null || preparedAhead(core.voiceId ?? null)) {
    return;
  }
  core.lagStreak = nextLagStreak(core.lagStreak, wait);
  if (isBehind(core.lagStreak)) {
    fallBack(core, 'slow');
  }
}
