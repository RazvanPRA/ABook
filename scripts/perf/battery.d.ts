// Types for scripts/perf/battery.js (a Node script), used by its tests.
import type { PerfEntry, Summary } from './parsers';

export interface WindowInput {
  minutes: number;
  start: { ticks: number | null; pssKb: number | null; at: number };
  endTicks: number | null;
  endPss: number | null;
  use: {
    mAh: number | null;
    cpuMAh: number | null;
    capacityMAh: number | null;
  };
  waits: PerfEntry[];
  samePid: boolean;
}

export function summarizeWindow(input: WindowInput): {
  minutes: number;
  samePid: boolean;
  cpuPercentOfOneCore: number | null;
  mAh: number | null;
  cpuMAh: number | null;
  mAhPerHour: number | null;
  batteryPercentPerHour: number | null;
  pssStartKb: number | null;
  pssEndKb: number | null;
  waits: { count: number; ms: Summary | null };
};
