// One battery / CPU window of scripts/perf.js (M8 decision 2): batterystats reset → `minutes` of
// whatever the app is doing (e.g. playing with the screen off) → the app's estimated mAh, its CPU
// time, PSS at the start and end, and the sentences that waited for audio (`AbookPerf wait`).
const { APP_ID, sleep } = require('./adb');
const p = require('./parsers');

const readTicks = (adb, pid) =>
  p.parseProcStatTicks(adb.shell(`cat /proc/${pid}/stat`));
const readPss = adb =>
  p.parseMeminfo(adb.shell(`dumpsys meminfo ${APP_ID}`)).totalPssKb;

async function battery(adb, { minutes, unplug }) {
  const uid = p.parsePackageUid(
    adb.shell(`cmd package list packages -U ${APP_ID}`),
    APP_ID,
  );
  const pid = adb.pid();
  if (uid === null || pid === null) {
    throw new Error(`${APP_ID} is not installed or not running`);
  }
  if (unplug) {
    adb.shell('dumpsys battery unplug');
  }
  adb.shell('dumpsys batterystats --reset');
  const log = adb.follow(['ReactNativeJS:I', '*:S']);
  const start = {
    ticks: readTicks(adb, pid),
    pssKb: readPss(adb),
    at: Date.now(),
  };
  for (let minute = 1; minute <= minutes; minute += 1) {
    await sleep(60_000);
    console.log(`minute ${minute}/${minutes}`);
  }
  const seconds = (Date.now() - start.at) / 1000;
  const endTicks = readTicks(adb, pid);
  const use = p.parseBatteryUse(adb.shell('dumpsys batterystats'), uid);
  const waits = p
    .parsePerfLines(log.stop())
    .filter(({ event }) => event === 'wait');
  if (unplug) {
    adb.shell('dumpsys battery reset');
  }
  return summarizeWindow({
    minutes: seconds / 60,
    start,
    endTicks,
    endPss: readPss(adb),
    use,
    waits,
    samePid: adb.pid() === pid,
  });
}

function summarizeWindow({
  minutes,
  start,
  endTicks,
  endPss,
  use,
  waits,
  samePid,
}) {
  const ticks =
    start.ticks === null || endTicks === null ? null : endTicks - start.ticks;
  const mAhPerHour = p.perHour(use.mAh, minutes);
  return {
    minutes: Math.round(minutes * 10) / 10,
    // A restarted process (killed during the window) makes the CPU and PSS numbers meaningless
    samePid,
    cpuPercentOfOneCore:
      ticks === null ? null : p.cpuPercent(ticks, minutes * 60),
    mAh: use.mAh,
    cpuMAh: use.cpuMAh,
    mAhPerHour,
    batteryPercentPerHour:
      mAhPerHour === null || !use.capacityMAh
        ? null
        : Math.round((mAhPerHour / use.capacityMAh) * 10_000) / 100,
    pssStartKb: start.pssKb,
    pssEndKb: endPss,
    waits: {
      count: waits.length,
      ms: p.summarize(waits.map(({ details }) => details.ms)),
    },
  };
}

module.exports = { battery, summarizeWindow };
