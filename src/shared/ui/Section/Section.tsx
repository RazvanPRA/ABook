import React from 'react';
import { StyleSheet, View } from 'react-native';
import { space } from '@/shared/theme';
import { AppText } from '../AppText';
import type { SectionProps } from './Section.types';

/** An overline title over its content: "CUPRINS" on a book, "VOCE" in Settings. */
export function Section({ title, children }: SectionProps) {
  return (
    <View style={styles.root}>
      <AppText variant="overline" color="textMuted" accessibilityRole="header">
        {title}
      </AppText>
      <View>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.sm },
});
