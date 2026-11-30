import { useMemo } from 'react';
import { useSelector } from 'react-redux';
import { selectSettings } from '../state/selectors';
import { changeSettings } from '../state/settingsThunks';
import { useSettingsDispatch } from './useSettingsDispatch';

/** The "Citire" switches the player already follows (highlight, background playback). */
export function useReadingSettings() {
  const dispatch = useSettingsDispatch();
  const { highlightSentence, backgroundPlayback } = useSelector(selectSettings);
  const set = useMemo(
    () => ({
      highlight: (value: boolean) =>
        dispatch(changeSettings({ highlightSentence: value })),
      background: (value: boolean) =>
        dispatch(changeSettings({ backgroundPlayback: value })),
    }),
    [dispatch],
  );
  return { highlightSentence, backgroundPlayback, set };
}
