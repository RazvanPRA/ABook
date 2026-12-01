import React, { useCallback, useMemo } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  FONT_SCALE_NAMES,
  DEFAULT_SETTINGS,
  FONT_SCALES,
  type FontScale,
} from '@/shared/domain';
import { AppText, ChipGroup, type ChipOption } from '@/shared/ui';
import { useFontScaleName } from '../../hooks/useFontScaleName';
import { styles } from './FontScaleRow.styles';

type FontScaleName = (typeof FONT_SCALE_NAMES)[FontScale];

const scaleOf = (name: FontScaleName): FontScale =>
  FONT_SCALES.find(scale => FONT_SCALE_NAMES[scale] === name) ??
  DEFAULT_SETTINGS.fontScale;

export interface FontScaleRowProps {
  value: FontScale;
  onChange: (scale: FontScale) => void;
}

/** "Mărimea textului": the player's text size, as chips (the player sets it from its menu too). */
export function FontScaleRow({ value, onChange }: FontScaleRowProps) {
  const { t } = useTranslation();
  const nameOf = useFontScaleName();
  const options = useMemo<ChipOption<FontScaleName>[]>(
    () =>
      FONT_SCALES.map(scale => ({
        value: FONT_SCALE_NAMES[scale],
        label: nameOf(scale),
      })),
    [nameOf],
  );
  const change = useCallback(
    (name: FontScaleName) => onChange(scaleOf(name)),
    [onChange],
  );
  const title = t('settings.reading.fontScale');
  return (
    <View style={styles.row}>
      <AppText>{title}</AppText>
      <ChipGroup
        options={options}
        value={FONT_SCALE_NAMES[value]}
        onChange={change}
        accessibilityLabel={title}
      />
    </View>
  );
}
