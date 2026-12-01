import { createAction } from '@reduxjs/toolkit';
import type { BookId, ChapterIndex, SentenceIndex } from './ids';

export interface PlaybackRequest {
  readonly bookId: BookId;
  /** Where to start; without them, where listening stopped. */
  readonly chapter?: ChapterIndex;
  readonly sentence?: SentenceIndex;
}

/**
 * The user wants to listen to a book, from the library or its details. The player (M5) handles it;
 * the features that dispatch it don't know the player.
 */
export const playbackRequested =
  createAction<PlaybackRequest>('playback/requested');

/**
 * Settings wants to hear the chosen voice. The player, the voice's only owner, pauses the book and
 * speaks a sample with the current settings; Settings doesn't know the player.
 */
export const voiceSampleRequested = createAction(
  'playback/voiceSampleRequested',
);

/**
 * Settings' "Șterge audio generat". The player, the voice's only owner (M7 decision 12), stops what
 * is prepared ahead, removes every book's generated audio and prepares the current play again.
 */
export const generatedAudioClearRequested = createAction(
  'playback/generatedAudioClearRequested',
);

/** The generated audio is gone (after `generatedAudioClearRequested`): sizes may be read again. */
export const generatedAudioCleared = createAction(
  'playback/generatedAudioCleared',
);
