// Types for scripts/perf/parsers.js (a Node script), used by its tests.

export const PERF_TAG: 'AbookPerf';

export interface Summary {
  n: number;
  min: number;
  median: number;
  p90: number;
  max: number;
}

export interface PerfEntry {
  time: number;
  event: string;
  details: Record<string, number | string>;
}

export function parseAmStart(text: string): {
  totalTime: number | null;
  waitTime: number | null;
  launchState: string | null;
};
export function parseLogcatLine(
  line: string,
): { time: number; tag: string; message: string } | null;
export function parsePerfLines(text: string): PerfEntry[];
export function startupFromLogcat(
  text: string,
  appId: string,
): {
  jsStart: number | null;
  firstScreen: number | null;
  displayed: number | null;
};
export function parseDisplayed(message: string): number | null;
export function parseGfxinfo(text: string): {
  totalFrames: number | null;
  jankyFrames: number | null;
  jankyPercent: number | null;
  p50: number | null;
  p90: number | null;
  p95: number | null;
  p99: number | null;
};
export function parseMeminfo(text: string): {
  totalPssKb: number | null;
  javaHeapKb: number | null;
  nativeHeapKb: number | null;
  codeKb: number | null;
  graphicsKb: number | null;
};
export function parseProcStatTicks(text: string): number | null;
export function parsePackageUid(text: string, appId: string): number | null;
export function uidName(uid: number): string;
export function parseBatteryUse(
  text: string,
  uid: number,
): { mAh: number | null; cpuMAh: number | null; capacityMAh: number | null };
export function summarize(values: number[]): Summary | null;
export function cpuPercent(
  ticks: number,
  seconds: number,
  hz?: number,
): number | null;
export function perHour(value: number | null, minutes: number): number | null;
