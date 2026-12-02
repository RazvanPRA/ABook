import React from 'react';
import { useTranslation } from 'react-i18next';
import { AppText, ListRow, Switch } from '@/shared/ui';

interface KeepAudioRowProps {
  /** The saved voice is prepared ahead (Kokoro); otherwise only a hint is shown. */
  available: boolean;
  value: boolean;
  onChange: (value: boolean) => void;
}

/** "Pregătește audio imediat" (M9): Kokoro turns the book into audio as soon as it is imported. */
export function KeepAudioRow({
  available,
  value,
  onChange,
}: KeepAudioRowProps) {
  const { t } = useTranslation();
  if (!available) {
    return (
      <AppText variant="caption" color="textMuted">
        {t('import.form.keepAudioUnavailable')}
      </AppText>
    );
  }
  return (
    <ListRow
      title={t('import.form.keepAudio')}
      subtitle={t('import.form.keepAudioDetail')}
      divider={false}
      trailing={
        <Switch
          value={value}
          onValueChange={onChange}
          accessibilityLabel={t('import.form.keepAudio')}
        />
      }
    />
  );
}
