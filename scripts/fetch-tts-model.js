#!/usr/bin/env node
// Downloads the neural voice's native library and models, pinned by URL and SHA-256 (M6).
// Neither is committed: the AAR is ~40 MB and a Kokoro model ~100 MB or more.
//
//   node scripts/fetch-tts-model.js [--models a,b] [--library <version>]
//
// - The sherpa-onnx AAR goes to android/app/libs/ (gitignored); Gradle needs it to build.
// - Each model is extracted into .tts-models/<id>/ (gitignored), keeping only the files it needs,
//   then installed into android/app/src/main/assets/tts/ (gitignored): the model files in <id>/ and
//   one espeak-ng-data/ shared by both models (identical in both archives, M6 step 3).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const CACHE_DIR = path.join(ROOT, '.tts-models');
const DOWNLOADS_DIR = path.join(CACHE_DIR, 'downloads');
const ASSETS_DIR = path.join(
  ROOT,
  'android',
  'app',
  'src',
  'main',
  'assets',
  'tts',
);
const SHARED = 'espeak-ng-data';

const RELEASES = 'https://github.com/k2-fsa/sherpa-onnx/releases/download';

/**
 * sherpa-onnx with ONNX Runtime linked in: one .so per ABI, 16 KB aligned (checked in M6 step 2).
 * 1.13.8 is the last release with espeak-ng, which Piper needs (M6 decision 16); 2.x dropped it
 * (pronunciation only from lexicon files) and stays pinned for comparison only (`--library 2.0.3`,
 * Gradle `-PsherpaOnnx=2.0.3`).
 */
const LIBRARY_SHA256 = {
  '2.0.3': '7744a3a8f08f017d59c2d8ed8d9b700345561f5abe9f4e06dc6eaef3a0b977b4',
  '1.13.8': 'b22c3fc1b6a45666d28892bb2f7694beeb77a8362d7ebd77c1a5431ec9435471',
};
const DEFAULT_LIBRARY = '1.13.8';

function library(version) {
  const sha256 = LIBRARY_SHA256[version];
  if (!sha256) {
    throw new Error(
      `unknown sherpa-onnx ${version}; known: ${Object.keys(LIBRARY_SHA256).join(', ')}`,
    );
  }
  const name = `sherpa-onnx-static-link-onnxruntime-${version}.aar`;
  return {
    name,
    url: `${RELEASES}/v${version}/${name}`,
    sha256,
    dest: path.join(ROOT, 'android', 'app', 'libs'),
  };
}

const LIBRARY = library(DEFAULT_LIBRARY);

/** `keep`: the entries of the archive's top folder the app uses; the rest is dropped. */
const MODELS = {
  'kokoro-v1_0-int8': {
    url: `${RELEASES}/tts-models/kokoro-int8-multi-lang-v1_0.tar.bz2`,
    sha256: '72c347230107ef8a31098ec4d468a605244beef5f1ed00db97efa13518800653',
    keep: [
      'model.int8.onnx',
      'voices.bin',
      'tokens.txt',
      'lexicon-us-en.txt',
      'espeak-ng-data',
    ],
  },
  'piper-lessac-medium': {
    url: `${RELEASES}/tts-models/vits-piper-en_US-lessac-medium.tar.bz2`,
    sha256: '9e3febfacf0abf4270172d2958bcec246032b7e88efc2720840cc80c93de334e',
    keep: ['en_US-lessac-medium.onnx', 'tokens.txt', 'espeak-ng-data'],
  },
};

function sha256Of(file) {
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(file, 'r');
  const buffer = Buffer.alloc(1024 * 1024);
  try {
    let read;
    while ((read = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0) {
      hash.update(buffer.subarray(0, read));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}

/** Downloads `url` to `file` unless a copy with the right hash is there; throws on a mismatch. */
async function download(url, file, sha256) {
  if (fs.existsSync(file) && sha256Of(file) === sha256) {
    return false;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  console.log(`downloading ${url}`);
  const response = await fetch(url);
  if (!response.ok || !response.body) {
    throw new Error(`${url}: HTTP ${response.status}`);
  }
  const partial = `${file}.part`;
  const out = fs.createWriteStream(partial);
  for await (const chunk of response.body) {
    if (!out.write(chunk)) {
      await new Promise(resolve => out.once('drain', resolve));
    }
  }
  await new Promise((resolve, reject) =>
    out.end(error => (error ? reject(error) : resolve())),
  );
  const actual = sha256Of(partial);
  if (actual !== sha256) {
    fs.rmSync(partial, { force: true });
    throw new Error(`${url}: SHA-256 ${actual}, expected ${sha256}`);
  }
  fs.renameSync(partial, file);
  return true;
}

/** Git Bash's GNU tar reads `C:` as a remote host; Windows' own bsdtar does not. */
function tarBinary() {
  return process.platform === 'win32'
    ? path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
    : 'tar';
}

/** Extracts the archive into a fresh folder and keeps only `keep` from its single top folder. */
function extract(archive, id, keep) {
  const target = path.join(CACHE_DIR, id);
  const staging = `${target}.extracting`;
  fs.rmSync(staging, { recursive: true, force: true });
  fs.mkdirSync(staging, { recursive: true });
  execFileSync(tarBinary(), ['-xjf', archive, '-C', staging], {
    stdio: 'inherit',
  });
  const [top, ...others] = fs.readdirSync(staging);
  if (!top || others.length > 0) {
    throw new Error(`${archive}: expected one top folder`);
  }
  const missing = keep.filter(
    name => !fs.existsSync(path.join(staging, top, name)),
  );
  if (missing.length > 0) {
    throw new Error(`${archive}: missing ${missing.join(', ')}`);
  }
  fs.rmSync(target, { recursive: true, force: true });
  fs.mkdirSync(target);
  for (const name of keep) {
    fs.renameSync(path.join(staging, top, name), path.join(target, name));
  }
  fs.rmSync(staging, { recursive: true, force: true });
  return target;
}

function sizeOf(entry) {
  const stat = fs.statSync(entry);
  return stat.isDirectory()
    ? fs
        .readdirSync(entry)
        .reduce((total, name) => total + sizeOf(path.join(entry, name)), 0)
    : stat.size;
}

const megabytes = bytes => `${(bytes / 1e6).toFixed(1)} MB`;

/**
 * Books are read only in English (M5): of espeak-ng-data's per-language dictionaries only
 * `en_dict` is shipped (18 MB → about 1 MB); phonemes, intonations, languages and voices stay.
 */
function keepsEspeakFile(file) {
  const name = path.basename(file);
  return !name.endsWith('_dict') || name === 'en_dict';
}

/** Copies a model into the app's assets: its own files in <id>/, espeak-ng-data shared and trimmed. */
function install(id, folder) {
  const target = path.join(ASSETS_DIR, id);
  fs.rmSync(target, { recursive: true, force: true });
  fs.mkdirSync(target, { recursive: true });
  for (const name of fs.readdirSync(folder)) {
    const from = path.join(folder, name);
    if (name === SHARED) {
      const to = path.join(ASSETS_DIR, SHARED);
      fs.rmSync(to, { recursive: true, force: true });
      fs.cpSync(from, to, { recursive: true, filter: keepsEspeakFile });
    } else {
      fs.cpSync(from, path.join(target, name), { recursive: true });
    }
  }
  console.log(`installed ${id} into ${path.relative(ROOT, ASSETS_DIR)}`);
}

function option(argv, name) {
  const index = argv.indexOf(name);
  return index >= 0 ? argv[index + 1] : undefined;
}

/** The model ids asked for, all of them by default; throws on an unknown one. */
function selectModels(list) {
  const ids = list ? list.split(',').filter(Boolean) : Object.keys(MODELS);
  const unknown = ids.filter(id => !(id in MODELS));
  if (unknown.length > 0) {
    throw new Error(
      `unknown model ${unknown.join(', ')}; known: ${Object.keys(MODELS).join(', ')}`,
    );
  }
  return ids;
}

async function main(argv) {
  const ids = selectModels(option(argv, '--models'));
  const lib = library(option(argv, '--library') ?? DEFAULT_LIBRARY);
  await download(lib.url, path.join(lib.dest, lib.name), lib.sha256);
  console.log(`library: ${path.relative(ROOT, path.join(lib.dest, lib.name))}`);
  for (const id of ids) {
    const model = MODELS[id];
    const archive = path.join(DOWNLOADS_DIR, path.basename(model.url));
    const fresh = await download(model.url, archive, model.sha256);
    const folder = path.join(CACHE_DIR, id);
    if (fresh || !fs.existsSync(folder)) {
      extract(archive, id, model.keep);
    }
    console.log(
      `${id}: ${megabytes(sizeOf(folder))} in ${path.relative(ROOT, folder)}`,
    );
    install(id, folder);
  }
}

if (require.main === module) {
  main(process.argv.slice(2)).catch(error => {
    console.error(error.message);
    process.exit(1);
  });
}

module.exports = {
  MODELS,
  LIBRARY,
  library,
  selectModels,
  keepsEspeakFile,
  CACHE_DIR,
  ASSETS_DIR,
};
