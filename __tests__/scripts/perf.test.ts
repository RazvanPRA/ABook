/**
 * @jest-environment node
 */
/// <reference types="node" />
import { parseArgs } from '../../scripts/perf';
import { isAppInFront } from '../../scripts/perf/adb';
import { summarizeWindow } from '../../scripts/perf/battery';
import {
  cpuPercent,
  parseAmStart,
  parseBatteryUse,
  parseDisplayed,
  parseGfxinfo,
  parseLogcatLine,
  parseMeminfo,
  parsePackageUid,
  parsePerfLines,
  parseProcStatTicks,
  perHour,
  startupFromLogcat,
  summarize,
  uidName,
} from '../../scripts/perf/parsers';

// Sample outputs in the Android 14–16 formats; step 3 checks the parsers on the phone.

const AM_START = `Starting: Intent { cmp=com.abook/.MainActivity (has extras) }
Status: ok
LaunchState: COLD
Activity: com.abook/.MainActivity
TotalTime: 412
WaitTime: 418
Complete
`;

const LOGCAT = [
  '1733080000.100  1500  1530 I ActivityManager: Start proc 12345:com.abook/u0a234 for next-top-activity {com.abook/com.abook.MainActivity}',
  '1733080000.150  1500  1530 I ActivityManager: Start proc 12399:com.abook.other/u0a235 for service',
  '1733080000.420 12345 12370 I ReactNativeJS: AbookPerf jsStart',
  '1733080000.512  1500  1560 I ActivityTaskManager: Displayed com.abook/.MainActivity for user 0: +412ms',
  '1733080000.980 12345 12370 I ReactNativeJS: AbookPerf firstScreen',
  '1733080001.200 12345 12370 I ReactNativeJS: AbookPerf stall ms=140 phase=import',
  '--------- beginning of main',
].join('\n');

const GFXINFO = `Applications Graphics Acceleration Info:
Uptime: 1000 Realtime: 1000

** Graphics info for pid 12345 [com.abook] **

Stats since: 123ns
Total frames rendered: 1200
Janky frames: 30 (2.50%)
Janky frames (legacy): 90 (7.50%)
50th percentile: 6ms
90th percentile: 9ms
95th percentile: 12ms
99th percentile: 24ms
Number Missed Vsync: 3
`;

const MEMINFO = `Applications Memory Usage (in Kilobytes):
** MEMINFO in pid 12345 [com.abook] **
                   Pss  Private
                 Total    Dirty
        TOTAL    99999    88888

 App Summary
                       Pss(KB)                        Rss(KB)
                        ------                         ------
           Java Heap:     5504                          21052
         Native Heap:    18332                          19212
                Code:    14488                          70496
            Graphics:     3456                           3456

           TOTAL PSS:    51995            TOTAL RSS:    120520       TOTAL SWAP PSS:       45
`;

const BATTERYSTATS = `Estimated power use (mAh):
    Capacity: 5000, Computed drain: 120, actual drain: 100-140
    Global
      screen: 12.0
    UID u0a12: 9.99 ( cpu=9.0 )
    UID u0a234: 3.21 fg: 0.20 bg: 0.00 fgs: 3.01 ( cpu=2.10 audio=0.80 wakelock=0.31 )
`;

describe('perf parsers', () => {
  it('reads am start -W', () => {
    expect(parseAmStart(AM_START)).toEqual({
      totalTime: 412,
      waitTime: 418,
      launchState: 'COLD',
    });
    expect(parseAmStart('Error')).toEqual({
      totalTime: null,
      waitTime: null,
      launchState: null,
    });
  });

  it('reads a logcat -v epoch line in ms', () => {
    expect(
      parseLogcatLine(
        '1733080000.420123 12345 12370 I ReactNativeJS: AbookPerf jsStart',
      ),
    ).toEqual({
      time: 1733080000420,
      tag: 'ReactNativeJS',
      message: 'AbookPerf jsStart',
    });
    expect(parseLogcatLine('--------- beginning of main')).toBeNull();
  });

  it('reads AbookPerf lines with numeric and text details', () => {
    expect(parsePerfLines(LOGCAT).map(({ event }) => event)).toEqual([
      'jsStart',
      'firstScreen',
      'stall',
    ]);
    expect(parsePerfLines(LOGCAT)[2]?.details).toEqual({
      ms: 140,
      phase: 'import',
    });
  });

  it('measures a cold start from the process start, for this app only', () => {
    expect(startupFromLogcat(LOGCAT, 'com.abook')).toEqual({
      jsStart: 320,
      firstScreen: 880,
      displayed: 412,
    });
  });

  it('has no startup times without the process start line', () => {
    const noProc = LOGCAT.split('\n').slice(2).join('\n');
    expect(startupFromLogcat(noProc, 'com.abook')).toMatchObject({
      jsStart: null,
      firstScreen: null,
    });
  });

  it('reads Displayed times over a second', () => {
    expect(parseDisplayed('Displayed com.abook/.MainActivity: +1s234ms')).toBe(
      1234,
    );
    expect(parseDisplayed('Displayed nothing')).toBeNull();
  });

  it('reads gfxinfo, not the legacy janky count', () => {
    expect(parseGfxinfo(GFXINFO)).toEqual({
      totalFrames: 1200,
      jankyFrames: 30,
      jankyPercent: 2.5,
      p50: 6,
      p90: 9,
      p95: 12,
      p99: 24,
    });
  });

  it('reads meminfo: TOTAL PSS first, the table row otherwise', () => {
    expect(parseMeminfo(MEMINFO)).toEqual({
      totalPssKb: 51995,
      javaHeapKb: 5504,
      nativeHeapKb: 18332,
      codeKb: 14488,
      graphicsKb: 3456,
    });
    expect(parseMeminfo(MEMINFO.replace(/TOTAL PSS:.*\n/, '')).totalPssKb).toBe(
      99999,
    );
  });

  it('reads CPU ticks from /proc/<pid>/stat, even with spaces in the name', () => {
    const stat =
      '12345 (com.ab ook) S 1 2 3 0 -1 4194560 100 0 5 0 1500 300 0 0 20 0';
    expect(parseProcStatTicks(stat)).toBe(1800);
    expect(parseProcStatTicks('')).toBeNull();
  });

  it('finds the uid of the exact package', () => {
    const list =
      'package:com.abook.test uid:10999\npackage:com.abook uid:10234\n';
    expect(parsePackageUid(list, 'com.abook')).toBe(10234);
    expect(parsePackageUid('', 'com.abook')).toBeNull();
    expect(uidName(10234)).toBe('u0a234');
  });

  it("reads the app's estimated battery use and the capacity", () => {
    expect(parseBatteryUse(BATTERYSTATS, 10234)).toEqual({
      mAh: 3.21,
      cpuMAh: 2.1,
      capacityMAh: 5000,
    });
    expect(parseBatteryUse('UID 10234: 1.5 ( cpu=1.0 )', 10234).mAh).toBe(1.5);
    // Android 16 puts the parts on the next line (and adb ends lines with \r\n)
    const next = [
      '  UID u0a192: 4.23 bg: 4.23',
      '      cpu=0.460 cpu:bg=0.460 audio=3.77 (3m 0s 892ms)',
      '  UID u0a231: 3.49 bg: 0.0249',
      '      screen=3.47 cpu=0.0175',
    ].join('\r\n');
    expect(parseBatteryUse(next, 10192)).toMatchObject({
      mAh: 4.23,
      cpuMAh: 0.46,
    });
    expect(
      parseBatteryUse('  UID u0a192: 4.23\n  UID u0a231: 3.49 cpu=1', 10192)
        .cpuMAh,
    ).toBeNull();
    expect(parseBatteryUse('', 10234)).toEqual({
      mAh: null,
      cpuMAh: null,
      capacityMAh: null,
    });
  });

  it('summarizes with median and nearest-rank p90, skipping what was not measured', () => {
    expect(summarize([5, 1, 3, NaN, 2, 4])).toEqual({
      n: 5,
      min: 1,
      median: 3,
      p90: 5,
      max: 5,
    });
    expect(summarize([NaN])).toBeNull();
  });

  it('turns ticks into a share of one core and windows into hours', () => {
    expect(cpuPercent(2400, 240)).toBe(10);
    expect(cpuPercent(10, 0)).toBeNull();
    expect(perHour(3.21, 4)).toBe(48.15);
    expect(perHour(null, 4)).toBeNull();
  });
});

describe('a battery window', () => {
  const base = {
    minutes: 4,
    start: { ticks: 1000, pssKb: 400_000, at: 0 },
    endTicks: 3400,
    endPss: 410_000,
    use: { mAh: 3.21, cpuMAh: 2.1, capacityMAh: 5000 },
    waits: parsePerfLines(
      [
        '1733080000.100 1 1 I ReactNativeJS: AbookPerf wait ms=120',
        '1733080001.100 1 1 I ReactNativeJS: AbookPerf wait ms=40',
      ].join('\n'),
    ),
    samePid: true,
  };

  it('extrapolates to an hour and counts the gaps', () => {
    expect(summarizeWindow(base)).toEqual({
      minutes: 4,
      samePid: true,
      cpuPercentOfOneCore: 10,
      mAh: 3.21,
      cpuMAh: 2.1,
      mAhPerHour: 48.15,
      batteryPercentPerHour: 0.96,
      pssStartKb: 400_000,
      pssEndKb: 410_000,
      waits: {
        count: 2,
        ms: { n: 2, min: 40, median: 40, p90: 120, max: 120 },
      },
    });
  });

  it('leaves out what could not be read', () => {
    expect(
      summarizeWindow({
        ...base,
        endTicks: null,
        use: { mAh: null, cpuMAh: null, capacityMAh: null },
        waits: [],
      }),
    ).toMatchObject({
      cpuPercentOfOneCore: null,
      mAhPerHour: null,
      batteryPercentPerHour: null,
      waits: { count: 0, ms: null },
    });
  });
});

describe('perf arguments', () => {
  it('reads the command, numbers, text options and switches', () => {
    const { command, options } = parseArgs([
      'battery',
      '--minutes',
      '3',
      '--unplug',
      '--label',
      'piper-1x',
      '--serial',
      'abc',
    ]);
    expect(command).toBe('battery');
    expect(options).toMatchObject({
      minutes: 3,
      unplug: true,
      label: 'piper-1x',
      serial: 'abc',
      runs: 10,
    });
  });

  it('refuses an unknown option', () => {
    expect(() => parseArgs(['startup', '--fast'])).toThrow('--fast');
  });
});

describe('the foreground guard', () => {
  it('lets input through only while the app is in front', () => {
    expect(
      isAppInFront(
        '  mCurrentFocus=Window{b52cc77 u0 com.abook/com.abook.MainActivity}',
      ),
    ).toBe(true);
    expect(
      isAppInFront(
        '  mCurrentFocus=Window{99e4ee2 u0 com.google.android.dialer/com.android.dialer.incall.activity.ui.InCallActivity}',
      ),
    ).toBe(false);
    expect(
      isAppInFront('  mCurrentFocus=Window{1 u0 com.abook.other/.Main}'),
    ).toBe(false);
    expect(isAppInFront('')).toBe(false);
  });
});
