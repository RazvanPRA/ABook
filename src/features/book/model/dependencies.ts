import type { ThunkAction, UnknownAction } from '@reduxjs/toolkit';
import type { ImportDependencies, ImportRootState } from '@/features/import';
import type {
  LibraryProgressRootState,
  LibraryRootState,
} from '@/features/library';
import type { SettingsRootState } from '@/features/settings';
import type { AppDependencies } from '@/repositories';
import type { BookRelease } from '@/services/bookRelease';
import type { TtsEngine } from '@/services/tts';
import type { BookContentRootState } from '../state/contentSlice';
import type { BookDeletionRootState } from '../state/deletionSlice';

/** What the book thunks use of `extra`: a part of the app's `FeatureDependencies`. */
export type BookDependencies = ImportDependencies &
  Pick<AppDependencies, 'progressRepository'> & {
    bookRelease: BookRelease;
    /** Prepares a whole book with a neural voice (M6 step 7). */
    ttsEngine: TtsEngine;
  };

/** The part of the root state this feature reads. */
export type BookRootState = BookContentRootState &
  BookDeletionRootState &
  ImportRootState &
  LibraryRootState &
  LibraryProgressRootState &
  SettingsRootState;

export type BookThunk<Result = void> = ThunkAction<
  Promise<Result>,
  BookRootState,
  BookDependencies,
  UnknownAction
>;
