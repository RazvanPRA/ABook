import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  SectionList,
  StyleSheet,
  View,
  type SectionListData,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, space } from '@/shared/theme';
import { AppText, ScreenHeader } from '@/shared/ui';
import { LicenseCard } from '../components/LicenseCard';
import {
  useLicenseSections,
  type LicenseEntry,
  type LicenseSection,
} from '../hooks/useLicenseSections';

export interface LicensesScreenProps {
  onBack: () => void;
}

const renderSectionHeader = ({
  section,
}: {
  section: SectionListData<LicenseEntry, LicenseSection>;
}) => (
  <AppText
    variant="overline"
    color="textMuted"
    accessibilityRole="header"
    style={styles.sectionTitle}
  >
    {section.title}
  </AppText>
);

const renderItem = ({ item }: { item: LicenseEntry }) => (
  <LicenseCard entry={item} />
);

/**
 * "Licențe" (M8 step 11, decision 4): the notices of the voices, the fonts' licences and the
 * licences of the app's libraries. About 40 KB of text, so the cards are a virtualized list.
 */
export function LicensesScreen({ onBack }: LicensesScreenProps) {
  const { t } = useTranslation();
  const { bottom } = useSafeAreaInsets();
  const sections = useLicenseSections();
  return (
    <View style={styles.screen} testID="screen-licenses">
      <ScreenHeader
        title={t('settings.licenses.title')}
        back={{
          icon: 'chevron-left',
          accessibilityLabel: t('settings.licenses.back'),
          onPress: onBack,
        }}
      />
      <SectionList
        sections={sections}
        renderItem={renderItem}
        renderSectionHeader={renderSectionHeader}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={
          <AppText color="textMuted">{t('settings.licenses.intro')}</AppText>
        }
        ItemSeparatorComponent={Gap}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: bottom + space.xxl },
        ]}
      />
    </View>
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  content: { paddingHorizontal: space.screenPadding },
  sectionTitle: { marginTop: space.xxl, marginBottom: space.sm },
  gap: { height: space.md },
});
