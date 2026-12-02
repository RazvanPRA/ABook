import type { PrepareProgress } from '@/services/tts';

/** What the book screen shows of the whole book's preparation (M6 step 7). */
export type WholeBookState =
  | { readonly type: 'idle' }
  | {
      readonly type: 'working';
      readonly percent: number;
      readonly working: boolean;
      /** A kept book waits: low battery, not charging (M9). */
      readonly lowBattery: boolean;
    }
  | { readonly type: 'done' }
  | { readonly type: 'full' };

/** A snapshot of the disk is never `working`: done, or waiting as before. */
const diskState = (disk: PrepareProgress | null): WholeBookState =>
  disk?.finished ? { type: 'done' } : { type: 'idle' };

/** The one of the two with more audio in a row from the start. */
function furthest(
  live: PrepareProgress | null,
  disk: PrepareProgress | null,
): PrepareProgress | null {
  if (live === null || disk === null) {
    return live ?? disk;
  }
  return live.inRow >= disk.inRow ? live : disk;
}

/**
 * What the screen shows (M9): the live job when there is one, otherwise what is on disk, so a book
 * done before shows done; the audio ahead is the furthest of the two.
 */
export function wholeBookView(
  live: PrepareProgress | null,
  disk: PrepareProgress | null,
) {
  const state = live ? wholeBookState(live) : diskState(disk);
  const ahead = furthest(live, disk);
  return { state, inRow: ahead?.inRow ?? 0, inRowMs: ahead?.inRowMs ?? 0 };
}

/** From the last progress of the book's whole-book job; `null`: nothing asked (or it was stopped). */
export function wholeBookState(
  progress: PrepareProgress | null,
): WholeBookState {
  if (progress === null) {
    return { type: 'idle' };
  }
  if (progress.error === 'storage') {
    return { type: 'full' };
  }
  if (progress.total > 0 && progress.ready >= progress.total) {
    return { type: 'done' };
  }
  const percent =
    progress.total > 0
      ? Math.floor((progress.ready * 100) / progress.total)
      : 0;
  return {
    type: 'working',
    percent,
    working: progress.working,
    lowBattery: progress.lowBattery,
  };
}
