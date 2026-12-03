/** A sentence that waited longer than this for its synthesis kept the playback waiting (M6). */
export const LAG_LIMIT_MS = 700;
/** That many such sentences in a row mean the voice can't keep up. */
export const LAG_STREAK = 3;

export interface SentenceWait {
  readonly waitedMs: number;
  /** `false` for the first sentence after play, a seek or a load: its wait is expected. */
  readonly counted: boolean;
}

/** The sentences in a row that waited too long, after this one. */
export function nextLagStreak(
  streak: number,
  { waitedMs, counted }: SentenceWait,
): number {
  if (!counted) {
    return 0;
  }
  return waitedMs > LAG_LIMIT_MS ? streak + 1 : 0;
}

export const isBehind = (streak: number): boolean => streak >= LAG_STREAK;
