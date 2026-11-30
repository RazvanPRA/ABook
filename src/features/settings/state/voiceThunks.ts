import type { ThunkAction, UnknownAction } from '@reduxjs/toolkit';
import type { TtsEngine, Voice } from '@/services/tts';
import type { SettingsRootState } from './selectors';
import type { SettingsDependencies } from './settingsThunks';

/** Settings only lists voices; speaking belongs to the player (M5: one owner of the voice). */
export interface VoiceListDependencies {
  ttsEngine: Pick<TtsEngine, 'listVoices'>;
}

export type SettingsScreenDependencies = SettingsDependencies &
  VoiceListDependencies;

/** The device's voices; none when there is no speech engine. */
export const loadVoices =
  (): ThunkAction<
    Promise<Voice[]>,
    SettingsRootState,
    SettingsScreenDependencies,
    UnknownAction
  > =>
  (_dispatch, _getState, extra) =>
    extra.ttsEngine.listVoices().catch(() => []);
