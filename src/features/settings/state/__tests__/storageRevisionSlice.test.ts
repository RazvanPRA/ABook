import { generatedAudioCleared, playbackRequested } from '@/shared/domain';
import { BOOK_IDS } from '@/shared/domain/__fixtures__/books';
import type { BookId } from '@/shared/domain';
import {
  selectStorageRevision,
  storageRevisionReducer,
} from '../storageRevisionSlice';

describe('storageRevisionSlice', () => {
  it('starts at 0 and counts each clean-up of the generated audio', () => {
    let state = storageRevisionReducer(undefined, { type: '@@init' });
    expect(state.revision).toBe(0);
    state = storageRevisionReducer(state, generatedAudioCleared());
    state = storageRevisionReducer(state, generatedAudioCleared());
    expect(selectStorageRevision({ storageRevision: state })).toBe(2);
  });

  it('ignores other actions', () => {
    const state = storageRevisionReducer(
      { revision: 3 },
      playbackRequested({ bookId: BOOK_IDS[0] as BookId }),
    );
    expect(state.revision).toBe(3);
  });
});
