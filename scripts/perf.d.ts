// Types for scripts/perf.js (a Node script), used by its tests.

export interface PerfOptions {
  runs: number;
  swipes: number;
  samples: number;
  every: number;
  minutes: number;
  unplug: boolean;
  serial: string | null;
  label: string | null;
}

/** The command and its options; throws on an unknown option. */
export function parseArgs(argv: string[]): {
  command: string | undefined;
  options: PerfOptions;
};
