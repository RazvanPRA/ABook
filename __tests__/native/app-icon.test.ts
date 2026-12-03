/// <reference types="node" />
/**
 * @jest-environment node
 *
 * Guards the app icon built by scripts/build-app-icon.js (npm run icon) from
 * assets/brand/app-icon.svg: every file the launchers need exists at its size, and the background
 * stays the `color.bg` token.
 */
import fs from 'fs';
import path from 'path';

import { color } from '../../src/shared/theme/colors';

const ROOT = path.resolve(__dirname, '..', '..');
const RES = 'android/app/src/main/res';
const IOS_SET = 'ios/ABook/Images.xcassets/AppIcon.appiconset';
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');

/** Width and height from a PNG's IHDR chunk. */
function pngSize(file: string): [number, number] {
  const bytes = fs.readFileSync(path.join(ROOT, file));
  expect(bytes.subarray(1, 4).toString('latin1')).toBe('PNG');
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

it('the manifest uses the launcher icons', () => {
  const manifest = read('android/app/src/main/AndroidManifest.xml');
  expect(manifest).toContain('android:icon="@mipmap/ic_launcher"');
  expect(manifest).toContain('android:roundIcon="@mipmap/ic_launcher_round"');
});

it.each(['ic_launcher', 'ic_launcher_round'])(
  '%s is adaptive, with a themed (monochrome) layer',
  name => {
    const xml = read(`${RES}/mipmap-anydpi-v26/${name}.xml`);
    expect(xml).toContain(
      '<background android:drawable="@color/ic_launcher_background" />',
    );
    expect(xml).toContain(
      '<foreground android:drawable="@mipmap/ic_launcher_foreground" />',
    );
    expect(xml).toContain(
      '<monochrome android:drawable="@mipmap/ic_launcher_monochrome" />',
    );
  },
);

it('the adaptive background is color.bg', () => {
  const colors = read(`${RES}/values/colors.xml`);
  expect(colors).toContain(
    `<color name="ic_launcher_background">${color.bg}</color>`,
  );
});

describe.each(Object.entries(DENSITIES))('mipmap-%s', (density, scale) => {
  it.each([
    ['ic_launcher', 48],
    ['ic_launcher_round', 48],
    ['ic_launcher_foreground', 108],
    ['ic_launcher_monochrome', 108],
  ])('%s is %i dp', (name, dp) => {
    const px = Math.round(dp * scale);
    expect(pngSize(`${RES}/mipmap-${density}/${name}.png`)).toEqual([px, px]);
  });
});

it('the Play Store icon is 512 px', () => {
  expect(pngSize('android/app/src/main/ic_launcher-playstore.png')).toEqual([
    512, 512,
  ]);
});

it('every iOS AppIcon slot has its image at the right size', () => {
  const contents = JSON.parse(read(`${IOS_SET}/Contents.json`)) as {
    images: { filename?: string; scale: string; size: string }[];
  };
  expect(contents.images.length).toBeGreaterThan(0);
  for (const { filename, scale, size } of contents.images) {
    expect(filename).toBeDefined();
    const px = parseFloat(size) * parseFloat(scale);
    expect(pngSize(`${IOS_SET}/${filename ?? ''}`)).toEqual([px, px]);
  }
});
