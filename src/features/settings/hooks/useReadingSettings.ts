import { useMemo } from 'react';
import { useSelector } from 'react-redux';
import type { FontScale } from '@/shared/domain';
import { selectSettings } from '../state/selectors';
import { changeSettings } from '../state/settingsThunks';
import { useSettingsDispatch } from './useSettingsDispatch';

/** The "Citire" settings: the player's switches, the import's headers switch, the text size. */
export function useReadingSettings() {
  const dispatch = useSettingsDispatch();
  const {
    highlightSentence,
    skipHeadersFooters,
    backgroundPlayback,
    fontScale,
  } = useSelector(selectSettings);
  const set = useMemo(
    () => ({
      highlight: (value: boolean) =>
        dispatch(changeSettings({ highlightSentence: value })),
      headers: (value: boolean) =>
        dispatch(changeSettings({ skipHeadersFooters: value })),
      background: (value: boolean) =>
        dispatch(changeSettings({ backgroundPlayback: value })),
      fontScale: (value: FontScale) =>
        dispatch(changeSettings({ fontScale: value })),
    }),
    [dispatch],
  );
  return {
    highlightSentence,
    skipHeadersFooters,
    backgroundPlayback,
    fontScale,
    set,
  };
}
