import { StyleSheet } from 'react-native';
import { space } from '@/shared/theme';

export const styles = StyleSheet.create({
  // Below the legend, inside the card: the limit, its note, then the clean-up
  controls: { gap: space.sm, paddingTop: space.md, paddingBottom: space.lg },
  clear: { alignItems: 'flex-start' },
});
