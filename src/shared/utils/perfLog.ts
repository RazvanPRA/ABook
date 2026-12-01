/** The tag `scripts/perf.js` looks for in logcat (the line goes out under `ReactNativeJS`). */
export const PERF_TAG = 'AbookPerf';

export type PerfDetails = Readonly<Record<string, number | string>>;

export interface PerfLog {
  /** Turned on only by a launch with the `abookPerf` intent extra (M8 decision 6). */
  enable(): void;
  isEnabled(): boolean;
  /** One line `AbookPerf <event> key=value…`, when enabled. */
  mark(event: string, details?: PerfDetails): void;
  /** As `mark`, at most once per process for `event`. */
  markOnce(event: string, details?: PerfDetails): void;
}

export function formatPerfLine(event: string, details?: PerfDetails): string {
  const pairs = Object.entries(details ?? {}).map(
    ([key, value]) => ` ${key}=${value}`,
  );
  return `${PERF_TAG} ${event}${pairs.join('')}`;
}

export function createPerfLog(write: (line: string) => void): PerfLog {
  let enabled = false;
  const logged = new Set<string>();
  const mark = (event: string, details?: PerfDetails) => {
    if (enabled) {
      write(formatPerfLine(event, details));
    }
  };
  return {
    enable: () => {
      enabled = true;
    },
    isEnabled: () => enabled,
    mark,
    markOnce: (event, details) => {
      if (enabled && !logged.has(event)) {
        logged.add(event);
        mark(event, details);
      }
    },
  };
}

/**
 * Measurement markers that stay in release builds, unlike `logger` (silent there): the console
 * reaches logcat in release too. Off unless the launch asked for them.
 */
export const perfLog = createPerfLog(line => console.log(line));
