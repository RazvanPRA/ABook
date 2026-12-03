import { StyleSheet } from 'react-native';
import { color, space } from '@/shared/theme';

const divider = {
  height: StyleSheet.hairlineWidth,
  backgroundColor: color.divider,
} as const;

export const styles = StyleSheet.create({
  // Rows split by dividers, as in 05-setari.png
  /** After the selects, which end at their outline. */
  afterPicker: { ...divider, marginVertical: space.lg },
  /** After a slider, whose touch target already leaves room under the thumb. */
  afterSlider: { ...divider, marginBottom: space.md },
  // The ghost button lines up with the card's text, as in the mockup
  sample: { alignItems: 'flex-start', marginTop: space.md },
});
