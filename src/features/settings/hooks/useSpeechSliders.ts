import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { formatRate } from '@/shared/utils';
import {
  pitchWord,
  rateAt,
  rateIndex,
  snapPitch,
} from '../model/speechSliders';
import { selectSettings } from '../state/selectors';
import { changeSettings } from '../state/settingsThunks';
import { useSettingsDispatch } from './useSettingsDispatch';

/**
 * "Viteză implicită" and "Ton": the label follows the finger while dragging, and the setting is
 * stored on release (the player restarts the current sentence when it changes, M5).
 */
export function useSpeechSliders() {
  const { t } = useTranslation();
  const dispatch = useSettingsDispatch();
  const { defaultRate, pitch } = useSelector(selectSettings);
  const [rateStep, setRateStep] = useState(() => rateIndex(defaultRate));
  const [pitchValue, setPitchValue] = useState(pitch);
  useEffect(() => setRateStep(rateIndex(defaultRate)), [defaultRate]);
  useEffect(() => setPitchValue(pitch), [pitch]);

  const onRate = useCallback(
    (step: number) => setRateStep(Math.round(step)),
    [],
  );
  const onRateDone = useCallback(
    (step: number) => dispatch(changeSettings({ defaultRate: rateAt(step) })),
    [dispatch],
  );
  const onPitch = useCallback(
    (value: number) => setPitchValue(snapPitch(value)),
    [],
  );
  const onPitchDone = useCallback(
    (value: number) => dispatch(changeSettings({ pitch: snapPitch(value) })),
    [dispatch],
  );
  return {
    rate: {
      value: rateStep,
      label: formatRate(rateAt(rateStep)),
      onChange: onRate,
      onComplete: onRateDone,
    },
    pitch: {
      value: pitchValue,
      label: t(`settings.pitch.${pitchWord(pitchValue)}`),
      onChange: onPitch,
      onComplete: onPitchDone,
    },
  };
}
