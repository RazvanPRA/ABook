import React from 'react';
import { useTranslation } from 'react-i18next';
import { Card, ListRow, Section, Switch } from '@/shared/ui';
import { useReadingSettings } from '../../hooks/useReadingSettings';
import { FontScaleRow } from '../FontScaleRow';

type SwitchName = 'highlight' | 'headers' | 'background';

/** "CITIRE": the switches the player and the import follow, then the text size. */
export function ReadingSection() {
  const { t } = useTranslation();
  const reading = useReadingSettings();
  const values: Record<SwitchName, boolean> = {
    highlight: reading.highlightSentence,
    headers: reading.skipHeadersFooters,
    background: reading.backgroundPlayback,
  };
  const row = (name: SwitchName) => (
    <ListRow
      key={name}
      title={t(`settings.reading.${name}`)}
      subtitle={t(`settings.reading.${name}Detail`)}
      trailing={
        <Switch
          value={values[name]}
          onValueChange={reading.set[name]}
          accessibilityLabel={t(`settings.reading.${name}`)}
        />
      }
    />
  );
  return (
    <Section title={t('settings.reading.title')}>
      <Card padded={false}>
        {(['highlight', 'headers', 'background'] as const).map(row)}
        <FontScaleRow
          value={reading.fontScale}
          onChange={reading.set.fontScale}
        />
      </Card>
    </Section>
  );
}
