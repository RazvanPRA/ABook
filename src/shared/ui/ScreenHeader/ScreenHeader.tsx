import React from 'react';
import { View } from 'react-native';
import { size } from '@/shared/theme';
import { AppText } from '../AppText';
import { IconButton } from '../IconButton';
import { styles } from './ScreenHeader.styles';
import type { ScreenHeaderProps } from './ScreenHeader.types';
import { useScreenHeader } from './useScreenHeader';

const TITLE_ACTION = 'titleAction';

export function ScreenHeader({
  title,
  variant = 'large',
  overline,
  back,
  right,
  titleAction,
}: ScreenHeaderProps) {
  const safeTop = useScreenHeader();
  if (variant === 'large') {
    return (
      <View style={[styles.root, styles.largeRoot, safeTop]}>
        {back ? <IconButton {...back} /> : null}
        <AppText
          // A tab's title is a display; next to a back button (Import PDF) it is a title (02-import-pdf.png)
          variant={back ? 'title' : 'display'}
          accessibilityRole="header"
          style={styles.largeTitle}
        >
          {title}
        </AppText>
        {right}
      </View>
    );
  }
  return (
    <View style={[styles.root, safeTop]}>
      <View style={styles.side}>{back ? <IconButton {...back} /> : null}</View>
      <View style={styles.center}>
        {overline ? (
          <AppText variant="caption" color="textMuted" numberOfLines={1}>
            {overline}
          </AppText>
        ) : null}
        {title === '' ? null : (
          <AppText
            variant="bodyStrong"
            accessibilityRole="header"
            maxFontSizeMultiplier={size.maxFontScaleHeader}
            numberOfLines={1}
            accessibilityActions={
              titleAction
                ? [{ name: TITLE_ACTION, label: titleAction.label }]
                : undefined
            }
            onAccessibilityAction={
              titleAction
                ? ({ nativeEvent }) => {
                    if (nativeEvent.actionName === TITLE_ACTION) {
                      titleAction.onAction();
                    }
                  }
                : undefined
            }
          >
            {title}
          </AppText>
        )}
      </View>
      <View style={[styles.side, styles.sideRight]}>{right}</View>
    </View>
  );
}
