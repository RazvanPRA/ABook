// Types for scripts/perf/adb.js (a Node script), used by its tests.

/** Whether `dumpsys window`'s mCurrentFocus line shows com.abook's activity. */
export function isAppInFront(focus: string): boolean;
