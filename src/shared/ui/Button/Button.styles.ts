import { StyleSheet, type ViewStyle } from 'react-native';
import { color, radius, size, space, type ColorToken } from '@/shared/theme';
import type { ButtonSize, ButtonVariant } from './Button.types';

export const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
});

/**
 * The vertical padding only shows with a large font scale: the label then grows the button instead
 * of filling it edge to edge (M8 step 9).
 */
export const sizeStyles = StyleSheet.create<Record<ButtonSize, ViewStyle>>({
  md: {
    minHeight: size.touchTarget,
    paddingHorizontal: space.lg,
    paddingVertical: space.xs,
    borderRadius: radius.button,
  },
  lg: {
    minHeight: size.buttonLg,
    paddingHorizontal: space.xxl,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
  },
});

export const variantStyles = StyleSheet.create<
  Record<ButtonVariant, ViewStyle>
>({
  primary: { backgroundColor: color.accent },
  secondary: { backgroundColor: color.surfaceRaised },
  ghost: { backgroundColor: 'transparent' },
  danger: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: color.dangerBorder,
  },
});

/** Label, icon and spinner color per variant. */
export const contentColor: Record<ButtonVariant, ColorToken> = {
  primary: 'onAccent',
  secondary: 'text',
  ghost: 'accent',
  danger: 'danger',
};
