import type { Segment } from './SegmentedBar.types';

const positive = (value: number) =>
  Number.isFinite(value) && value > 0 ? value : 0;

/**
 * Each segment's share of `total` in percent; empty segments are left out. A total smaller than
 * the segments' sum (or none) is replaced by the sum, so the bar never overflows.
 */
export function segmentWidths(
  segments: readonly Segment[],
  total?: number,
): { key: string; percent: number }[] {
  const sum = segments.reduce((acc, { value }) => acc + positive(value), 0);
  const length = Math.max(sum, positive(total ?? 0));
  if (length === 0) {
    return [];
  }
  return segments
    .filter(({ value }) => positive(value) > 0)
    .map(({ key, value }) => ({
      key,
      percent: (positive(value) / length) * 100,
    }));
}
