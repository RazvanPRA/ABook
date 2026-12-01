import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { FONT_SCALE_NAMES, type FontScale } from '@/shared/domain';

/** The translated name of a text size ("Mică", "Medie", "Mare"), shared with the player. */
export function useFontScaleName(): (scale: FontScale) => string {
  const { t } = useTranslation();
  return useCallback(
    (scale: FontScale) => t(`settings.fontScale.${FONT_SCALE_NAMES[scale]}`),
    [t],
  );
}
