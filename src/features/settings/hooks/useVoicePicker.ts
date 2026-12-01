import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import type { Voice } from '@/services/tts';
import {
  effectiveVoice,
  engineOf,
  engines,
  firstVoiceOf,
  voiceOptions,
} from '../model/voiceOptions';
import { selectSettings } from '../state/selectors';
import { chooseVoice, loadVoices } from '../state/voiceThunks';
import { useSettingsDispatch } from './useSettingsDispatch';
import { useVoiceLabels } from './useVoiceLabels';

/**
 * "Motor" and "Voce": the engines with an English voice on the device, the voices of the chosen
 * one, and choosing another (which also loads its model, so Play doesn't wait for it).
 */
export function useVoicePicker() {
  const dispatch = useSettingsDispatch();
  const { voiceId } = useSelector(selectSettings);
  const [voices, setVoices] = useState<readonly Voice[] | null>(null);
  useEffect(() => {
    let live = true;
    dispatch(loadVoices()).then(list => live && setVoices(list));
    return () => {
      live = false;
    };
  }, [dispatch]);
  const { voice: labels, engine: engineLabel } = useVoiceLabels();
  const list = useMemo(() => voices ?? [], [voices]);
  const current = effectiveVoice(list, voiceId);
  const engine = current ? engineOf(current) : '';
  const engineOptions = useMemo(
    () => engines(list).map(value => ({ value, label: engineLabel(value) })),
    [list, engineLabel],
  );
  const options = useMemo(
    () => voiceOptions(list, engine, labels),
    [list, engine, labels],
  );
  const onVoice = useCallback(
    (id: string) => dispatch(chooseVoice(id)),
    [dispatch],
  );
  const onEngine = useCallback(
    (value: string) => {
      const id = firstVoiceOf(list, value);
      if (id !== null && value !== engine) {
        dispatch(chooseVoice(id));
      }
    },
    [dispatch, list, engine],
  );
  return {
    engine: { options: engineOptions, value: engine, onChange: onEngine },
    voice: { options, value: current?.id ?? '', onChange: onVoice },
    /** Loaded, and not one English voice on the device. */
    none: voices !== null && current === null,
  };
}
