import React from 'react';
import { useTranslation } from 'react-i18next';
import { Card, ListRow, Section, Switch } from '@/shared/ui';
import { useReadingSettings } from '../../hooks/useReadingSettings';

/** "CITIRE": the switches the player follows. */
export function ReadingSection() {
  const { t } = useTranslation();
  const { highlightSentence, backgroundPlayback, set } = useReadingSettings();
  return (
    <Section title={t('settings.reading.title')}>
      <Card padded={false}>
        <ListRow
          title={t('settings.reading.highlight')}
          subtitle={t('settings.reading.highlightDetail')}
          divider
          trailing={
            <Switch
              value={highlightSentence}
              onValueChange={set.highlight}
              accessibilityLabel={t('settings.reading.highlight')}
            />
          }
        />
        <ListRow
          title={t('settings.reading.background')}
          subtitle={t('settings.reading.backgroundDetail')}
          trailing={
            <Switch
              value={backgroundPlayback}
              onValueChange={set.background}
              accessibilityLabel={t('settings.reading.background')}
            />
          }
        />
      </Card>
    </Section>
  );
}
