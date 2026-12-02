// Pure parsers for the M8 measurements (scripts/perf.js): adb / dumpsys / logcat text in, numbers out.
// The formats are Android 14–16 (Pixel 8 Pro, the emulator image); each parser returns null for what
// it can't find instead of guessing.

const PERF_TAG = 'AbookPerf';

const numberAfter = (text, pattern) => {
  const match = pattern.exec(text);
  return match ? Number(match[1]) : null;
};

/** `am start -W`: TotalTime / WaitTime in ms and the launch state (COLD, WARM, HOT). */
function parseAmStart(text) {
  return {
    totalTime: numberAfter(text, /^TotalTime: (\d+)/m),
    waitTime: numberAfter(text, /^WaitTime: (\d+)/m),
    launchState: /^LaunchState: (\w+)/m.exec(text)?.[1] ?? null,
  };
}

/** One `logcat -v epoch` line: `1733080000.123  1234  1256 I Tag: message`. */
function parseLogcatLine(line) {
  const match =
    /^\s*(\d+)\.(\d{3})\d*\s+\d+\s+\d+\s+[VDIWEF]\s+(.+?)\s*:\s(.*)$/.exec(
      line,
    );
  if (!match) {
    return null;
  }
  const [, seconds, millis, tag, message] = match;
  return { time: Number(seconds) * 1000 + Number(millis), tag, message };
}

/** `AbookPerf <event> key=value…` lines, with their logcat time. */
function parsePerfLines(text) {
  return text
    .split(/\r?\n/)
    .map(parseLogcatLine)
    .filter(entry => entry?.message.startsWith(`${PERF_TAG} `))
    .map(({ time, message }) => {
      const [, event, ...pairs] = message.trim().split(/\s+/);
      const details = Object.fromEntries(
        pairs.map(pair => {
          const [key, value] = pair.split('=');
          const number = Number(value);
          return [key, Number.isNaN(number) ? value : number];
        }),
      );
      return { time, event, details };
    });
}

/**
 * A cold start read from logcat: from the system starting the app's process to `jsStart` and to
 * `firstScreen` (the first useful screen), plus the system's own "Displayed +Nms".
 */
function startupFromLogcat(text, appId) {
  const entries = text.split(/\r?\n/).map(parseLogcatLine).filter(Boolean);
  const proc = entries.find(
    ({ message }) =>
      message.startsWith('Start proc ') && message.includes(`:${appId}/`),
  );
  const perf = parsePerfLines(text);
  const since = event => {
    const found = perf.find(entry => entry.event === event);
    return proc && found ? found.time - proc.time : null;
  };
  const displayed = entries.find(({ message }) =>
    message.startsWith(`Displayed ${appId}/`),
  );
  return {
    jsStart: since('jsStart'),
    firstScreen: since('firstScreen'),
    displayed: displayed ? parseDisplayed(displayed.message) : null,
  };
}

/** `Displayed com.abook/.MainActivity for user 0: +1s234ms` → 1234. */
function parseDisplayed(message) {
  const match = /\+(?:(\d+)s)?(\d+)ms/.exec(message);
  return match ? Number(match[1] ?? 0) * 1000 + Number(match[2]) : null;
}

/** `dumpsys gfxinfo <app>`: the app's frame totals and percentiles (the first block). */
function parseGfxinfo(text) {
  const janky = /^Janky frames: (\d+) \(([\d.]+)%\)/m.exec(text);
  const percentile = n =>
    numberAfter(text, new RegExp(`^${n}th percentile: (\\d+)ms`, 'm'));
  return {
    totalFrames: numberAfter(text, /^Total frames rendered: (\d+)/m),
    jankyFrames: janky ? Number(janky[1]) : null,
    jankyPercent: janky ? Number(janky[2]) : null,
    p50: percentile(50),
    p90: percentile(90),
    p95: percentile(95),
    p99: percentile(99),
  };
}

/** `dumpsys meminfo <app>`: total PSS and the App Summary rows, in KB. */
function parseMeminfo(text) {
  const row = label =>
    numberAfter(text, new RegExp(`^\\s*${label}:\\s+(\\d+)`, 'm'));
  return {
    totalPssKb:
      numberAfter(text, /TOTAL PSS:\s+(\d+)/) ??
      numberAfter(text, /^\s*TOTAL\s+(\d+)/m),
    javaHeapKb: row('Java Heap'),
    nativeHeapKb: row('Native Heap'),
    codeKb: row('Code'),
    graphicsKb: row('Graphics'),
  };
}

/** `/proc/<pid>/stat`: user + system CPU time in clock ticks (the name may hold spaces). */
function parseProcStatTicks(text) {
  const after = text
    .slice(text.lastIndexOf(')') + 1)
    .trim()
    .split(/\s+/);
  const user = Number(after[11]);
  const system = Number(after[12]);
  return Number.isNaN(user) || Number.isNaN(system) ? null : user + system;
}

/** `cmd package list packages -U <app>` → the app's uid (exact package name only). */
function parsePackageUid(text, appId) {
  const line = text
    .split(/\r?\n/)
    .find(entry => entry.trim().startsWith(`package:${appId} `));
  return line ? numberAfter(line, /uid:(\d+)/) : null;
}

/** 10234 → `u0a234`, the name batterystats uses for an app uid. */
const uidName = uid => `u0a${uid - 10000}`;

/** `dumpsys batterystats`: the app's estimated mAh (and its CPU share), and the battery capacity. */
function parseBatteryUse(text, uid) {
  // The parts follow on the same line (Android 14) or on the next one (Android 16, Pixel 8 Pro)
  const pattern = new RegExp(
    `^\\s*UID (?:${uidName(uid)}|${uid}): ([\\d.]+)(.*(?:\\r?\\n\\s+[a-z].*)?)$`,
    'm',
  );
  const match = pattern.exec(text);
  return {
    mAh: match ? Number(match[1]) : null,
    cpuMAh: match ? numberAfter(match[2], /cpu=([\d.]+)/) : null,
    capacityMAh: numberAfter(text, /Capacity: (\d+)/),
  };
}

/** Median and p90 (nearest rank) of the numbers that were measured. */
function summarize(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (sorted.length === 0) {
    return null;
  }
  const rank = p => sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)];
  return {
    n: sorted.length,
    min: sorted[0],
    median: rank(0.5),
    p90: rank(0.9),
    max: sorted[sorted.length - 1],
  };
}

/** CPU time over a window as a percentage of one core (100 ticks a second on Android). */
const cpuPercent = (ticks, seconds, hz = 100) =>
  seconds > 0 ? Math.round((ticks / hz / seconds) * 1000) / 10 : null;

/** A value measured over `minutes`, scaled to one hour. */
const perHour = (value, minutes) =>
  value === null || minutes <= 0
    ? null
    : Math.round((value * 60 * 100) / minutes) / 100;

module.exports = {
  PERF_TAG,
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
};
