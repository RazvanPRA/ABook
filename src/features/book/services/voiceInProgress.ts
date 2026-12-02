import type { PrepareProgress } from '@/services/tts';

/** The Kokoro voice the book's whole-book job is preparing now, and how far it is. */
export interface VoiceInProgress {
  readonly voiceId: string;
  /** Sentences on disk over all of them, rounded down. */
  readonly percent: number;
  /** `false`: waiting (low battery, or not allowed to run now). */
  readonly working: boolean;
}

/**
 * The voice a whole-book progress is about (M9 step 6d), so the screen can say that the other
 * Kokoro voices are being prepared too; `null` once the job is over or out of space.
 */
export function voiceInProgress(
  progress: PrepareProgress,
): VoiceInProgress | null {
  if (!progress.whole || progress.finished || progress.error === 'storage') {
    return null;
  }
  const { total, ready } = progress;
  return {
    voiceId: progress.voiceId,
    percent: total === 0 ? 0 : Math.floor((ready * 100) / total),
    working: progress.working && !progress.lowBattery,
  };
}
