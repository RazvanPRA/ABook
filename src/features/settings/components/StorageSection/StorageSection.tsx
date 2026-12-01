import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Card, Section, SegmentedBar, Skeleton } from '@/shared/ui';
import { size } from '@/shared/theme';
import { AudioCacheControls } from '../AudioCacheControls';
import { PdfFilesCard } from '../PdfFilesCard';
import { StorageLegendRow } from '../StorageLegendRow';
import { styles } from './StorageSection.styles';
import { useStorageSection } from './useStorageSection';

export interface StorageSectionProps {
  /** Changes each time the screen is focused: the sizes are read again. */
  visit: number;
}

/** "STOCARE PE DISPOZITIV": PDFs, text, generated audio and voice models, as a bar and a legend. */
export function StorageSection({ visit }: StorageSectionProps) {
  const { t } = useTranslation();
  const storage = useStorageSection(visit);
  return (
    <Section title={t('settings.storage.title')}>
      <Card padded={false}>
        <View style={styles.bar}>
          {storage ? (
            <SegmentedBar
              segments={storage.segments}
              accessibilityLabel={storage.label}
            />
          ) : (
            <View accessible accessibilityLabel={t('settings.storage.loading')}>
              <Skeleton
                width="100%"
                height={size.segmentedBar.height}
                corner="pill"
              />
            </View>
          )}
        </View>
        {storage?.rows.map(({ key, ...row }) => (
          <StorageLegendRow key={key} {...row} divider />
        ))}
        {storage ? (
          <AudioCacheControls audioBytes={storage.audioBytes} />
        ) : null}
      </Card>
      {storage ? <PdfFilesCard books={storage.books} /> : null}
    </Section>
  );
}
