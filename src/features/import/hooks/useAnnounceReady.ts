import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo } from 'react-native';
import type { ImportPhaseType } from '../model/types';

/**
 * Tells a screen reader once that the import is done: the steps turn "gata" silently (M8 step 9).
 * A failure needs nothing here, its notice is a live region.
 */
export function useAnnounceReady(phase: ImportPhaseType): void {
  const { t } = useTranslation();
  const last = useRef(phase);
  useEffect(() => {
    if (phase === 'ready' && last.current !== 'ready') {
      AccessibilityInfo.announceForAccessibility(t('import.readyAnnounce'));
    }
    last.current = phase;
  }, [phase, t]);
}
