// The measurements of scripts/perf.js. Each one returns a plain result object (written to
// android/build/perf/ by the caller) and prints what it sees as it goes.
const { ACTIVITY, APP_ID, sleep } = require('./adb');
const p = require('./parsers');

/** Starts the app with the AbookPerf markers on (a cold start: the process is stopped first). */
function launch(adb) {
  adb.shell(`am force-stop ${APP_ID}`);
  return adb.shell(`am start -W -n ${ACTIVITY} --ez abookPerf true`);
}

async function waitForPerf(adb, event, timeoutMs = 20_000) {
  for (let waited = 0; waited < timeoutMs; waited += 250) {
    const text = adb.run(['logcat', '-d', '-v', 'epoch']);
    if (p.parsePerfLines(text).some(entry => entry.event === event)) {
      return text;
    }
    await sleep(250);
  }
  return null;
}

async function coldRun(adb) {
  adb.shell(`am force-stop ${APP_ID}`);
  await sleep(1500);
  adb.run(['logcat', '-c']);
  const am = p.parseAmStart(launch(adb));
  const log = await waitForPerf(adb, 'firstScreen');
  return { ...am, ...(log ? p.startupFromLogcat(log, APP_ID) : {}) };
}

async function warmRun(adb) {
  adb.requireForeground();
  adb.shell('input keyevent KEYCODE_HOME');
  await sleep(1500);
  return p.parseAmStart(adb.shell(`am start -W -n ${ACTIVITY}`));
}

/** Cold starts ×runs (am start -W and the firstScreen marker), then warm starts ×runs. */
async function startup(adb, { runs }) {
  const cold = [];
  for (let i = 0; i < runs; i += 1) {
    cold.push(await coldRun(adb));
    console.log(`cold ${i + 1}/${runs}`, cold.at(-1));
  }
  const warm = [];
  for (let i = 0; i < runs; i += 1) {
    warm.push(await warmRun(adb));
    console.log(`warm ${i + 1}/${runs}`, warm.at(-1));
  }
  const of = (list, key) => p.summarize(list.map(run => run[key] ?? NaN));
  return {
    cold,
    warm,
    summary: {
      coldTotalTime: of(cold, 'totalTime'),
      coldFirstScreen: of(cold, 'firstScreen'),
      coldJsStart: of(cold, 'jsStart'),
      warmTotalTime: of(warm, 'totalTime'),
    },
  };
}

/** Swipes the screen that is open (down ×swipes, then back up) and reads the app's frame stats. */
async function scroll(adb, { swipes }) {
  const size = /(\d+)x(\d+)\s*$/.exec(adb.shell('wm size').trim());
  const [width, height] = size
    ? [Number(size[1]), Number(size[2])]
    : [1080, 2400];
  const x = Math.round(width / 2);
  const [low, high] = [Math.round(height * 0.75), Math.round(height * 0.3)];
  adb.shell(`dumpsys gfxinfo ${APP_ID} reset`);
  // The reset itself blocks the app's JS thread for up to ~1.2 s (M8 step 6): let it pass first,
  // so the swipes' stalls are their own
  await sleep(3000);
  for (const [from, to] of [
    [low, high],
    [high, low],
  ]) {
    for (let i = 0; i < swipes; i += 1) {
      adb.requireForeground();
      adb.shell(`input swipe ${x} ${from} ${x} ${to} 250`);
      await sleep(500);
    }
  }
  return p.parseGfxinfo(adb.shell(`dumpsys gfxinfo ${APP_ID}`));
}

/** `dumpsys meminfo` every `every` seconds, `samples` times. */
async function memory(adb, { samples, every }) {
  const rows = [];
  for (let i = 0; i < samples; i += 1) {
    rows.push({
      at: i * every,
      ...p.parseMeminfo(adb.shell(`dumpsys meminfo ${APP_ID}`)),
    });
    console.log(rows.at(-1));
    if (i < samples - 1) {
      await sleep(every * 1000);
    }
  }
  return {
    rows,
    totalPssKb: p.summarize(rows.map(row => row.totalPssKb ?? NaN)),
  };
}

module.exports = { coldRun, launch, memory, scroll, startup, waitForPerf };
