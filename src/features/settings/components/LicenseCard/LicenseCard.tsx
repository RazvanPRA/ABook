import React, { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space } from '@/shared/theme';
import { AppText, Card } from '@/shared/ui';
import type { LicenseEntry } from '../../hooks/useLicenseSections';

/** One notice or library: its title over the licence text, as the licensor wrote it. */
export const LicenseCard = memo(function LicenseCardView({
  entry,
}: {
  entry: LicenseEntry;
}) {
  const { t } = useTranslation();
  return (
    <Card>
      <View style={styles.body}>
        <AppText variant="bodyStrong">{entry.title}</AppText>
        <AppText variant="caption" color="textMuted">
          {entry.text ?? t('settings.licenses.noText')}
        </AppText>
      </View>
    </Card>
  );
});

const styles = StyleSheet.create({
  body: { gap: space.sm },
});
