// adb helpers for scripts/perf.js. `serial` picks the device (`adb -s`); omitted, adb's default.
const { execFileSync, spawn } = require('child_process');

const APP_ID = 'com.abook';
const ACTIVITY = `${APP_ID}/.MainActivity`;

function createAdb(serial) {
  const base = serial ? ['-s', serial] : [];
  const run = args =>
    execFileSync('adb', [...base, ...args], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      // Git Bash would turn /proc/… into a Windows path
      env: { ...process.env, MSYS_NO_PATHCONV: '1' },
    });
  const shell = command => run(['shell', command]);
  return {
    run,
    shell,
    pid: () => shell(`pidof ${APP_ID} || true`).trim().split(/\s+/)[0] || null,
    /**
     * Throws unless the app is in front. Called before every tap, swipe or key: on the owner's
     * phone an incoming call can take the screen, and a swipe up answers it (M8 step 5).
     */
    requireForeground() {
      const focus = shell('dumpsys window | grep mCurrentFocus || true');
      if (!isAppInFront(focus)) {
        throw new Error(`stopped: ${APP_ID} is not in front (${focus.trim()})`);
      }
    },
    /** Streams `logcat -v epoch` until `stop()`, which returns everything read. */
    follow(filter = []) {
      const child = spawn('adb', [...base, 'logcat', '-v', 'epoch', ...filter]);
      let text = '';
      child.stdout.on('data', chunk => {
        text += chunk;
      });
      return {
        stop: () => {
          child.kill();
          return text;
        },
      };
    },
  };
}

/** `dumpsys window`'s mCurrentFocus line shows the app's activity. */
const isAppInFront = focus => focus.includes(` ${APP_ID}/`);

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

module.exports = { ACTIVITY, APP_ID, createAdb, isAppInFront, sleep };
