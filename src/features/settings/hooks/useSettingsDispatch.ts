import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit';
import { useDispatch } from 'react-redux';
import type { SettingsRootState } from '../state/selectors';
import type { SettingsScreenDependencies } from '../state/voiceThunks';

/** The store's dispatch, typed for this feature's thunks. */
export const useSettingsDispatch = () =>
  useDispatch<
    ThunkDispatch<SettingsRootState, SettingsScreenDependencies, UnknownAction>
  >();
