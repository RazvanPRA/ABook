import type { Chapter } from '@/shared/domain';
import type { WholeBookState } from './wholeBookState';

/** Where a chapter's audio is, for the saved Kokoro voice (M9 step 6d). */
export type ChapterAudio =
  | { readonly type: 'ready' }
  | { readonly type: 'preparing'; readonly percent: number }
  | { readonly type: 'paused'; readonly percent: number }
  | { readonly type: 'waiting' };

const READY: ChapterAudio = { type: 'ready' };
const WAITING: ChapterAudio = { type: 'waiting' };

/** The engine is writing this book's audio right now (not waiting for the charger or space). */
const isPreparing = (state: WholeBookState): boolean =>
  state.type === 'working' && state.working && !state.lowBattery;

/** The chapter being prepared: its share of sentences on disk, and whether it moves. */
function partial(
  done: number,
  count: number,
  state: WholeBookState,
): ChapterAudio {
  const percent = count > 0 ? Math.floor((done * 100) / count) : 0;
  if (isPreparing(state)) {
    return { type: 'preparing', percent };
  }
  return percent > 0 ? { type: 'paused', percent } : WAITING;
}

/**
 * Each chapter's audio, in toc order, from the sentences on disk in a row from the first
 * (`PrepareProgress.inRow`): chapters within them are ready, the first one past them is being
 * prepared (or paused part way), the rest wait. A book is prepared in order, so there is at most
 * one partial chapter.
 */
export function chapterAudio(
  inRow: number,
  toc: readonly Pick<Chapter, 'sentenceCount'>[],
  state: WholeBookState,
): ChapterAudio[] {
  let before = 0;
  let partialSeen = false;
  return toc.map(({ sentenceCount }) => {
    const start = before;
    before += sentenceCount;
    if (before <= inRow) {
      return READY;
    }
    if (partialSeen) {
      return WAITING;
    }
    partialSeen = true;
    return partial(inRow - start, sentenceCount, state);
  });
}
