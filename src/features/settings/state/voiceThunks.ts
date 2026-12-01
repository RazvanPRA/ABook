import type { ThunkAction, UnknownAction } from '@reduxjs/toolkit';
import type { TtsEngine, Voice } from '@/services/tts';
import type { SettingsRootState } from './selectors';
import { changeSettings, type SettingsDependencies } from './settingsThunks';

/**
 * Settings lists voices and loads a chosen one's model; speaking belongs to the player (M5: one
 * owner of the voice).
 */
export interface VoiceListDependencies {
  ttsEngine: Pick<TtsEngine, 'listVoices' | 'warmUp'>;
}

export type SettingsScreenDependencies = SettingsDependencies &
  VoiceListDependencies;

type VoiceThunk<Result> = ThunkAction<
  Promise<Result>,
  SettingsRootState,
  SettingsScreenDependencies,
  UnknownAction
>;

/** The device's voices; none when there is no speech engine. */
export const loadVoices =
  (): VoiceThunk<Voice[]> => (_dispatch, _getState, extra) =>
    extra.ttsEngine.listVoices().catch(() => []);

/** Saves the voice and loads its model now, so the first sentence doesn't wait for it (M6). */
export const chooseVoice =
  (voiceId: string): VoiceThunk<void> =>
  async (dispatch, _getState, extra) => {
    extra.ttsEngine.warmUp(voiceId);
    dispatch(changeSettings({ voiceId }));
  };
