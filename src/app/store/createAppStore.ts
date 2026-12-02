import { configureStore } from '@reduxjs/toolkit';
import {
  bookContentReducer,
  bookDeletionReducer,
  createKeptAudioListeners,
} from '@/features/book';
import { importReducer } from '@/features/import';
import {
  libraryFilterReducer,
  libraryProgressReducer,
  libraryReducer,
} from '@/features/library';
import { createPlayerListeners, playerReducer } from '@/features/player';
import { settingsReducer, storageRevisionReducer } from '@/features/settings';
import type { FeatureDependencies } from '../dependencies';

/**
 * The single store. Slices are owned by features and mounted at the key their selectors expect
 * (`LibraryRootState`, `SettingsRootState`, `ImportRootState`). Thunks receive `FeatureDependencies` as `extra`.
 */
export const createAppStore = (dependencies: FeatureDependencies) =>
  configureStore({
    reducer: {
      library: libraryReducer,
      libraryProgress: libraryProgressReducer,
      libraryFilter: libraryFilterReducer,
      bookContent: bookContentReducer,
      bookDeletion: bookDeletionReducer,
      import: importReducer,
      player: playerReducer,
      settings: settingsReducer,
      storageRevision: storageRevisionReducer,
    },
    middleware: getDefaultMiddleware =>
      getDefaultMiddleware({
        thunk: { extraArgument: dependencies },
      }).prepend(
        createPlayerListeners(dependencies),
        createKeptAudioListeners(dependencies),
      ),
  });

export type AppStore = ReturnType<typeof createAppStore>;
export type RootState = ReturnType<AppStore['getState']>;
export type AppDispatch = AppStore['dispatch'];
