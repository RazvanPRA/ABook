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

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

module.exports = { ACTIVITY, APP_ID, createAdb, sleep };
