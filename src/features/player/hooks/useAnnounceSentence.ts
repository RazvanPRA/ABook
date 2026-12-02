import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo } from 'react-native';
import { useSelector } from 'react-redux';
import { selectSession } from '../state/selectors';
import { readText } from '../state/thunks';
import { usePlayerDispatch } from './usePlayerDispatch';

/**
 * Says the current sentence, for a screen reader that asks (PROMPT §8: announced only on request,
 * never while the voice reads; M8 step 9).
 */
export function useAnnounceSentence(): () => void {
  const { t } = useTranslation();
  const dispatch = usePlayerDispatch();
  const sentence = useSelector(selectSession).position?.sentence;
  return useCallback(() => {
    const text =
      sentence === undefined
        ? undefined
        : dispatch(readText())?.sentences[sentence];
    AccessibilityInfo.announceForAccessibility(
      text ?? t('player.text.noCurrent'),
    );
  }, [dispatch, sentence, t]);
}
