import React from 'react';
import { View } from 'react-native';
import {
  AppText,
  ListRow,
  segmentToneStyles,
  type SegmentTone,
} from '@/shared/ui';
import { styles } from './StorageLegendRow.styles';

export interface StorageLegendRowProps {
  /** Already translated. */
  label: string;
  detail?: string;
  /** Already formatted ("8,9 MB"). */
  value: string;
  tone: SegmentTone;
  divider?: boolean;
}

/** One part of the storage bar: its color, its name and its size (05-setari.png). */
export function StorageLegendRow({
  label,
  detail,
  value,
  tone,
  divider = true,
}: StorageLegendRowProps) {
  return (
    <ListRow
      title={label}
      subtitle={detail}
      divider={divider}
      leading={<View style={[styles.dot, segmentToneStyles[tone]]} />}
      trailing={<AppText color="textMuted">{value}</AppText>}
    />
  );
}
