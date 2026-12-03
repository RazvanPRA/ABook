import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit';
import { useDispatch } from 'react-redux';
import type { LibraryRootState } from '@/features/library';
import type { SettingsRootState } from '@/features/settings';
import type { ImportDependencies } from '../model/dependencies';
import type { ImportRootState } from '../state/selectors';

/** Dispatch that accepts the import thunks (the app store's dispatch satisfies it). */
export type ImportDispatch = ThunkDispatch<
  ImportRootState & LibraryRootState & SettingsRootState,
  ImportDependencies,
  UnknownAction
>;

export const useImportDispatch = (): ImportDispatch =>
  useDispatch<ImportDispatch>();
