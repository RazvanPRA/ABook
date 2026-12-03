/**
 * When a voice prepared ahead (Kokoro, M6 step 7) may play on: synthesis is slower than speech
 * (RTF r > 1), so playing to the chapter's end without a gap needs a lead of prepared audio.
 * Playing the lead L takes L / s at speed s while the U still missing takes r · U to prepare, so
 * the condition is L ≥ U · (r · s − 1).
 */

/** Until a sentence was prepared: the spike's Kokoro RTF on a Pixel 8 Pro (step 2). */
export const DEFAULT_RTF = 1.3;
/** Until a sentence was prepared: about 15 characters per second of English speech. */
export const DEFAULT_MS_PER_CHAR = 65;
/** Estimates drift: ask for a tenth more. */
export const LEAD_MARGIN = 1.1;

export interface PreparedState {
  /** Prepared sentences in a row from the current one. */
  readonly ready: number;
  /** Their audio, ms at speed 1, and their characters. */
  readonly readyMs: number;
  readonly readyChars: number;
  /** Characters of the chapter's sentences after those. */
  readonly missingChars: number;
  /** Measured synthesis time over audio length; 0 when unknown. */
  readonly rtf: number;
}

/** Audio still to prepare to the chapter's end, in ms at speed 1. */
const missingMs = ({ readyMs, readyChars, missingChars }: PreparedState) =>
  missingChars * (readyChars > 0 ? readyMs / readyChars : DEFAULT_MS_PER_CHAR);

/** The lead needed before playing on, in ms of audio at speed 1. */
export function leadNeededMs(state: PreparedState, rate: number): number {
  const rtf = state.rtf > 0 ? state.rtf : DEFAULT_RTF;
  return Math.max(0, missingMs(state) * (rtf * LEAD_MARGIN * rate - 1));
}

/**
 * The current sentence may be spoken: it is prepared and, unless it simply follows the one that
 * just ended (`chained`), the lead covers the rest of the chapter.
 */
export function mayPlay(
  state: PreparedState,
  { rate, chained }: { rate: number; chained: boolean },
): boolean {
  if (state.ready === 0) {
    return false;
  }
  return chained || state.readyMs >= leadNeededMs(state, rate);
}
