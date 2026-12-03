import type { ColorToken } from '@/shared/theme';

export type SegmentTone = 'info' | 'accent' | 'success' | 'muted';

/** Each tone's color token, so a legend next to the bar can draw the same colors. */
export const SEGMENT_COLORS: Readonly<Record<SegmentTone, ColorToken>> = {
  info: 'info',
  accent: 'accent',
  success: 'success',
  muted: 'textRead',
};

export interface Segment {
  key: string;
  /** Any unit (bytes); negative or NaN counts as 0. */
  value: number;
  tone: SegmentTone;
}

export interface SegmentedBarProps {
  segments: readonly Segment[];
  /** The bar's full length in the segments' unit; the sum of the segments when absent. */
  total?: number;
  /** Already translated summary of every segment ("Fișiere PDF 8,9 MB, …"). */
  accessibilityLabel: string;
}
