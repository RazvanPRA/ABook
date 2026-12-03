#!/usr/bin/env node
// M8 measurements on a device (release build on the phone; see .claude/plans/M8-*.md). Results are
// printed and written as JSON to android/build/perf/ (gitignored).
//
//   npm run perf -- launch                          cold start with the AbookPerf markers on
//   npm run perf -- startup [--runs 10]             cold ×runs (firstScreen) + warm ×runs
//   npm run perf -- scroll [--swipes 10]            frame stats while swiping the open screen
//   npm run perf -- memory [--samples 6] [--every 30]
//   npm run perf -- battery [--minutes 4] [--unplug] a CPU / battery / gaps window (launch first)
//
// Every command takes --serial <id> (adb -s) and --label <name> (the result file's name).
const fs = require('fs');
const path = require('path');
const { createAdb } = require('./perf/adb');
const { battery } = require('./perf/battery');
const commands = require('./perf/commands');

const OUT_DIR = path.join(__dirname, '..', 'android', 'build', 'perf');

const DEFAULTS = { runs: 10, swipes: 10, samples: 6, every: 30, minutes: 4 };

/** `--name value` pairs and `--flag` switches after the command. */
function parseArgs(argv) {
  const [command, ...rest] = argv;
  const options = { ...DEFAULTS, unplug: false, serial: null, label: null };
  for (let i = 0; i < rest.length; i += 1) {
    const name = rest[i].replace(/^--/, '');
    if (name === 'unplug') {
      options.unplug = true;
    } else if (name in options) {
      const value = rest[(i += 1)];
      options[name] = name in DEFAULTS ? Number(value) : value;
    } else {
      throw new Error(`unknown option ${rest[i]}`);
    }
  }
  return { command, options };
}

const RUNNERS = {
  launch: adb => ({ am: commands.launch(adb) }),
  startup: commands.startup,
  scroll: commands.scroll,
  memory: commands.memory,
  battery,
};

function save(command, label, result) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = path.join(OUT_DIR, `${command}-${label ?? 'run'}-${stamp}.json`);
  fs.writeFileSync(file, `${JSON.stringify(result, null, 2)}\n`);
  return file;
}

async function main() {
  const { command, options } = parseArgs(process.argv.slice(2));
  const runner = RUNNERS[command];
  if (!runner) {
    throw new Error(`command: ${Object.keys(RUNNERS).join(' | ')}`);
  }
  const result = await runner(createAdb(options.serial), options);
  console.log(JSON.stringify(result.summary ?? result, null, 2));
  console.log(`→ ${save(command, options.label, result)}`);
}

if (require.main === module) {
  main().catch(error => {
    console.error(error.message);
    process.exit(1);
  });
}

module.exports = { parseArgs };
