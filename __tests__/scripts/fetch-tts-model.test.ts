/**
 * @jest-environment node
 */
/// <reference types="node" />
import fs from 'fs';
import path from 'path';
import {
  LIBRARY,
  MODELS,
  keepsEspeakFile,
  library,
  selectModels,
} from '../../scripts/fetch-tts-model';

const ROOT = path.resolve(__dirname, '..', '..');
const gitignore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');

describe('fetch-tts-model', () => {
  it('pins every download to a GitHub release of sherpa-onnx and a SHA-256', () => {
    for (const { url, sha256 } of [LIBRARY, ...Object.values(MODELS)]) {
      expect(url).toMatch(
        /^https:\/\/github\.com\/k2-fsa\/sherpa-onnx\/releases\/download\//,
      );
      expect(sha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it('keeps espeak-ng-data and the tokens for every model', () => {
    for (const { keep } of Object.values(MODELS)) {
      expect(keep).toEqual(
        expect.arrayContaining(['espeak-ng-data', 'tokens.txt']),
      );
    }
  });

  it('selects all models by default, a list on request, and rejects unknown ids', () => {
    expect(selectModels(undefined)).toEqual(Object.keys(MODELS));
    expect(selectModels('piper-lessac-medium,')).toEqual([
      'piper-lessac-medium',
    ]);
    expect(() => selectModels('kokoro-v9')).toThrow(/unknown model kokoro-v9/);
  });

  it('writes only to gitignored places (models and the AAR are never committed)', () => {
    expect(gitignore).toMatch(/^\/\.tts-models\/$/m);
    expect(gitignore).toMatch(/^android\/app\/libs\/sherpa-onnx-\*\.aar$/m);
    expect(gitignore).toMatch(/^android\/app\/src\/main\/assets\/tts\/$/m);
    expect(LIBRARY.name).toMatch(/^sherpa-onnx-.*\.aar$/);
  });

  it('builds against the same AAR the script fetches by default', () => {
    const gradle = fs.readFileSync(
      path.join(ROOT, 'android/app/build.gradle'),
      'utf8',
    );
    const version = /findProperty\("sherpaOnnx"\) \?: "([\d.]+)"/.exec(gradle);
    expect(gradle).toContain(
      'libs/sherpa-onnx-static-link-onnxruntime-${sherpaOnnxVersion}.aar',
    );
    expect(library(version?.[1] ?? '').name).toBe(LIBRARY.name);
  });

  it('defaults to 1.13.8, the last espeak-ng release (Piper needs it), and rejects unpinned versions', () => {
    expect(LIBRARY.url).toContain('/v1.13.8/');
    expect(library('2.0.3').url).toContain('/v2.0.3/');
    expect(Object.keys(MODELS).sort()).toEqual([
      'kokoro-v1_0-int8',
      'piper-lessac-medium',
    ]);
    expect(() => library('9.9.9')).toThrow(/unknown sherpa-onnx 9\.9\.9/);
  });
});

describe('espeak-ng-data', () => {
  it('ships English only: every file but the other languages’ dictionaries', () => {
    expect(keepsEspeakFile('/x/espeak-ng-data/en_dict')).toBe(true);
    expect(keepsEspeakFile('/x/espeak-ng-data/ru_dict')).toBe(false);
    expect(keepsEspeakFile('/x/espeak-ng-data/cmn_dict')).toBe(false);
    for (const kept of [
      'phontab',
      'phondata',
      'phonindex',
      'intonations',
      'lang',
      'voices',
    ]) {
      expect(keepsEspeakFile(`/x/espeak-ng-data/${kept}`)).toBe(true);
    }
  });
});
