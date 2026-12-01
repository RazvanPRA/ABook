import React, { useMemo } from 'react';
import { View } from 'react-native';
import { styles, segmentToneStyles } from './SegmentedBar.styles';
import type { SegmentedBarProps } from './SegmentedBar.types';
import { segmentWidths } from './segmentWidths';

/** A bar split into colored parts (the Settings storage bar); read aloud as one summary. */
export function SegmentedBar({
  segments,
  total,
  accessibilityLabel,
}: SegmentedBarProps) {
  const parts = useMemo(() => {
    const tones = new Map(segments.map(({ key, tone }) => [key, tone]));
    return segmentWidths(segments, total).map(({ key, percent }) => ({
      key,
      style: [
        styles.segment,
        segmentToneStyles[tones.get(key) ?? 'muted'],
        { width: `${percent}%` as const },
      ],
    }));
  }, [segments, total]);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={styles.track}
    >
      {parts.map(({ key, style }) => (
        <View key={key} testID={`segment-${key}`} style={style} />
      ))}
    </View>
  );
}
