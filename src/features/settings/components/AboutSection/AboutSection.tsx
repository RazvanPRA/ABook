import React from 'react';
import { useTranslation } from 'react-i18next';
import { Card, Icon, ListRow, Section } from '@/shared/ui';

export interface AboutSectionProps {
  /** Opens the "Licențe" page (`app/` navigates). */
  onOpenLicenses: () => void;
}

/** "DESPRE": the licences of what ships inside the app (M8 step 11). */
export function AboutSection({ onOpenLicenses }: AboutSectionProps) {
  const { t } = useTranslation();
  return (
    <Section title={t('settings.about.title')}>
      <Card padded={false}>
        <ListRow
          title={t('settings.about.licenses')}
          subtitle={t('settings.about.licensesDetail')}
          trailing={<Icon name="chevron-right" color="textMuted" />}
          onPress={onOpenLicenses}
          divider={false}
        />
      </Card>
    </Section>
  );
}
