import { StyleSheet } from 'react-native';
import { radius, size } from '@/shared/theme';

export const styles = StyleSheet.create({
  // A rounded square, as in the mockup's legend
  dot: {
    width: size.segmentedBar.dot,
    height: size.segmentedBar.dot,
    borderRadius: radius.xs / 2,
  },
});
