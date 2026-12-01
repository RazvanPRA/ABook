import { createAction, createSlice } from '@reduxjs/toolkit';
import { generatedAudioCleared, type BookId } from '@/shared/domain';

/** A book's PDF was deleted from Settings (M7 step 6). */
export const bookPdfRemoved = createAction<BookId>('storage/bookPdfRemoved');

/** Bumped whenever storage changed behind the section's back: the sizes are read again. */
export interface StorageRevisionState {
  revision: number;
}

const storageRevisionSlice = createSlice({
  name: 'storageRevision',
  initialState: (): StorageRevisionState => ({ revision: 0 }),
  reducers: {},
  extraReducers: builder => {
    const bump = (state: StorageRevisionState) => {
      state.revision += 1;
    };
    builder.addCase(generatedAudioCleared, bump).addCase(bookPdfRemoved, bump);
  },
});

export const storageRevisionReducer = storageRevisionSlice.reducer;

/** The part of the root state this slice needs; the app's store mounts it at `storageRevision`. */
export interface StorageRevisionRootState {
  storageRevision: StorageRevisionState;
}

export const selectStorageRevision = (state: StorageRevisionRootState) =>
  state.storageRevision.revision;
