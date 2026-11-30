import { selectBookById, type LibraryRootState } from '@/features/book';
import type { BookMeta } from '@/shared/domain';
import type {
  Preparing,
  SessionSnapshot,
  VoiceFallback,
} from '../services/session';
import type { PlayerRootState } from './playerSlice';

export const selectSession = (state: PlayerRootState): SessionSnapshot =>
  state.player.session;

export const selectIsOpening = (state: PlayerRootState): boolean =>
  state.player.opening !== null;

/** What the player says about its voice: another one reads, and why. */
export type VoiceNotice = VoiceFallback | 'replaced';

/** A neural voice that gave way is told before a saved voice that is gone. */
export const selectVoiceNotice = (
  state: PlayerRootState,
): VoiceNotice | null => {
  const { voiceFallback, voiceReplaced } = state.player.session;
  return voiceFallback ?? (voiceReplaced ? 'replaced' : null);
};

/** A voice prepared ahead waits for its lead, `null` otherwise. */
export const selectPreparing = (state: PlayerRootState): Preparing | null =>
  state.player.session.preparing;

/** The book being played, `null` when none is. */
export const selectPlayerBook = (
  state: PlayerRootState & LibraryRootState,
): BookMeta | null => {
  const { bookId } = state.player.session;
  return bookId === null ? null : selectBookById(state, bookId);
};

/** The player has a book: it takes the whole tab. */
export const selectPlayerHasBook = (state: PlayerRootState): boolean =>
  state.player.session.status !== 'idle' || state.player.opening !== null;
