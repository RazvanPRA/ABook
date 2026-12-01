import { StyleSheet } from 'react-native';
import { color, radius, size } from '@/shared/theme';
import { SEGMENT_COLORS, type SegmentTone } from './SegmentedBar.types';

export const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    gap: size.segmentedBar.gap,
    height: size.segmentedBar.height,
    borderRadius: radius.pill,
    backgroundColor: color.border,
    overflow: 'hidden',
  },
  segment: { height: '100%' },
});

export const segmentToneStyles = StyleSheet.create(
  Object.fromEntries(
    Object.entries(SEGMENT_COLORS).map(([tone, token]) => [
      tone,
      { backgroundColor: color[token] },
    ]),
  ) as Record<SegmentTone, { backgroundColor: string }>,
);
