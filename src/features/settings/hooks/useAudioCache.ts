import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import {
  AUDIO_CAPS_MB,
  DEFAULT_SETTINGS,
  generatedAudioClearRequested,
  type AudioCapMb,
} from '@/shared/domain';
import { useByteUnits } from '@/shared/i18n';
import type { SelectOption } from '@/shared/ui';
import { formatBytes } from '@/shared/utils';
import { selectSettings } from '../state/selectors';
import { changeSettings } from '../state/settingsThunks';
import { useSettingsDispatch } from './useSettingsDispatch';

const MB = 1024 * 1024;

const capOf = (value: string): AudioCapMb =>
  AUDIO_CAPS_MB.find(cap => String(cap) === value) ??
  DEFAULT_SETTINGS.audioCapMb;

/** The generated audio's limit, and its removal behind a confirmation (M7 step 5). */
export function useAudioCache(audioBytes: number) {
  const { t } = useTranslation();
  const units = useByteUnits();
  const dispatch = useDispatch();
  const settingsDispatch = useSettingsDispatch();
  const { audioCapMb } = useSelector(selectSettings);
  const [confirming, setConfirming] = useState(false);
  const options = useMemo<SelectOption<string>[]>(
    () =>
      AUDIO_CAPS_MB.map(cap => ({
        value: String(cap),
        label: formatBytes(cap * MB, units),
      })),
    [units],
  );
  const cap = {
    value: String(audioCapMb),
    options,
    onChange: (value: string) =>
      settingsDispatch(changeSettings({ audioCapMb: capOf(value) })),
  };
  const clear = useCallback(() => {
    setConfirming(false);
    dispatch(generatedAudioClearRequested());
  }, [dispatch]);
  return {
    cap,
    canClear: audioBytes > 0,
    confirming,
    ask: () => setConfirming(true),
    cancel: () => setConfirming(false),
    clear,
    lines: [
      t('settings.storage.clearSpace', {
        size: formatBytes(audioBytes, units),
      }),
      t('settings.storage.clearAgain'),
      t('settings.storage.clearKept'),
    ],
  };
}
