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
