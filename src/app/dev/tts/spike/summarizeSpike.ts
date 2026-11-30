import type { SpikeRow } from './spikeSynth';

export interface SpikeSummary {
  readonly sentences: number;
  /** Synthesis time / audio time over the warm sentences; ≤ ~0.6 passes the gate. */
  readonly rtf: number;
  /** The first sentence after loading, which pays the runtime's warm-up. */
  readonly coldFirstMs: number;
  readonly firstMedianMs: number;
  readonly firstP90Ms: number;
  readonly firstMaxMs: number;
  /**
   * Sentences whose synthesis took longer than the previous one plays: with one sentence
   * synthesized ahead, each of them is an audible gap.
   */
  readonly gaps: number;
  readonly worstRtf: number;
}

const percentile = (sorted: readonly number[], p: number) =>
  sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0;

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);

/** Timings of one spike run; the first row only counts as `coldFirstMs`. */
export function summarizeSpike(rows: readonly SpikeRow[]): SpikeSummary {
  const warm = rows.slice(1);
  const first = warm.map(row => row.firstMs).sort((a, b) => a - b);
  const audio = sum(warm.map(row => row.audioMs));
  // warm[i] follows rows[i]
  const gaps = warm.filter(
    (row, i) => row.synthMs > (rows[i]?.audioMs ?? Infinity),
  ).length;
  return {
    sentences: rows.length,
    rtf: audio > 0 ? sum(warm.map(row => row.synthMs)) / audio : 0,
    coldFirstMs: rows[0]?.firstMs ?? 0,
    firstMedianMs: percentile(first, 0.5),
    firstP90Ms: percentile(first, 0.9),
    firstMaxMs: first.at(-1) ?? 0,
    gaps,
    worstRtf: Math.max(
      0,
      ...warm.map(row => (row.audioMs > 0 ? row.synthMs / row.audioMs : 0)),
    ),
  };
}
