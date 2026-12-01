import { createSlice } from '@reduxjs/toolkit';
import { generatedAudioCleared } from '@/shared/domain';

/** Bumped whenever storage changed behind the section's back: the sizes are read again. */
export interface StorageRevisionState {
  revision: number;
}

const storageRevisionSlice = createSlice({
  name: 'storageRevision',
  initialState: (): StorageRevisionState => ({ revision: 0 }),
  reducers: {},
  extraReducers: builder => {
    builder.addCase(generatedAudioCleared, state => {
      state.revision += 1;
    });
  },
});

export const storageRevisionReducer = storageRevisionSlice.reducer;

/** The part of the root state this slice needs; the app's store mounts it at `storageRevision`. */
export interface StorageRevisionRootState {
  storageRevision: StorageRevisionState;
}

export const selectStorageRevision = (state: StorageRevisionRootState) =>
  state.storageRevision.revision;
