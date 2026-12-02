/** Lets the JS thread handle what waits (taps, renders, native events) before work goes on. */
export type Pause = () => Promise<void>;

export const yieldToEventLoop: Pause = () =>
  new Promise(resolve => {
    setTimeout(resolve, 0);
  });

/** Called after each unit of work: pauses once the work since the last pause used the budget. */
export type TimeSlice = () => Promise<void>;

export interface TimeSlicerOptions {
  /** Work allowed between two pauses; half of PROMPT §8's 100 ms stall limit by default. */
  readonly budgetMs?: number;
  readonly now?: () => number;
  readonly pause?: Pause;
}

export const SLICE_BUDGET_MS = 50;

/**
 * Splits long synchronous work (checking a whole backup) into slices of about `budgetMs`, so the
 * UI stays responsive (M8 step 5). A unit longer than the budget still runs whole.
 */
export function createTimeSlicer({
  budgetMs = SLICE_BUDGET_MS,
  now = Date.now,
  pause = yieldToEventLoop,
}: TimeSlicerOptions = {}): TimeSlice {
  let started = now();
  return async () => {
    if (now() - started < budgetMs) {
      return;
    }
    await pause();
    started = now();
  };
}

/** For callers with nothing to slice (small inputs, tests). */
export const noSlice: TimeSlice = () => Promise.resolve();
