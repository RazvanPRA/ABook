#!/usr/bin/env node
// Accessibility audit of the screen on the device (M8 step 8): labels, 48 dp targets, toggle
// states. Read-only: it never taps. Results go to android/build/a11y/ (gitignored).
//
//   npm run a11y -- --label library-empty [--serial emulator-5554]
//   npm run a11y -- --file some-dump.xml --density 420     (an existing dump, no device)
const fs = require('fs');
const path = require('path');
const { createAdb } = require('./perf/adb');
const { audit } = require('./a11y/audit');

const OUT_DIR = path.join(__dirname, '..', 'android', 'build', 'a11y');

function parseArgs(argv) {
  const options = { serial: null, label: 'screen', file: null, density: null };
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i].replace(/^--/, '');
    if (!(name in options)) {
      throw new Error(`unknown option ${argv[i]}`);
    }
    options[name] = name === 'density' ? Number(argv[i + 1]) : argv[i + 1];
  }
  return options;
}

function dumpScreen(adb) {
  // `uiautomator dump` to stdout mixes in a status line; a file on the device doesn't
  adb.shell('uiautomator dump /sdcard/abook-a11y.xml');
  const xml = adb.shell('cat /sdcard/abook-a11y.xml');
  adb.shell('rm -f /sdcard/abook-a11y.xml');
  return xml;
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  let { density } = options;
  let xml;
  if (options.file) {
    xml = fs.readFileSync(options.file, 'utf8');
  } else {
    const adb = createAdb(options.serial);
    xml = dumpScreen(adb);
    density ??= Number(/(\d+)\s*$/.exec(adb.shell('wm density'))?.[1]);
  }
  if (!density) {
    throw new Error('no density: pass --density');
  }
  const findings = audit(xml, { density });
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const out = path.join(OUT_DIR, `${options.label}.json`);
  fs.writeFileSync(out, JSON.stringify({ density, findings }, null, 2));
  if (!options.file) {
    fs.writeFileSync(path.join(OUT_DIR, `${options.label}.xml`), xml);
  }
  for (const { rule, node, detail } of findings) {
    console.log(`${rule.padEnd(12)} ${node}${detail ? ` (${detail})` : ''}`);
  }
  console.log(`${findings.length} findings → ${out}`);
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
