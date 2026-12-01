import { StyleSheet } from 'react-native';
import { space } from '@/shared/theme';

export const styles = StyleSheet.create({
  rows: { gap: space.xl },
  // The ghost button lines up with the card's text, as in the mockup
  sample: { alignItems: 'flex-start', marginTop: space.md },
});
