/**
 * @jest-environment node
 */
/// <reference types="node" />
import fs from 'fs';
import path from 'path';
import vm from 'vm';

import * as builder from '../../../../../scripts/build-pdf-webview';
import {
  PDF_WEBVIEW_ASSET_URL,
  loadPdfWebViewSource as loadAndroid,
} from '../loadPdfWebViewSource.android';

describe('the generated WebView page', () => {
  it('is up to date with its sources (run `npm run pdf:webview` if this fails)', () => {
    expect(fs.existsSync(builder.OUTPUT)).toBe(true);
    const generated = fs.readFileSync(builder.OUTPUT, 'utf8');
    const hash = /PDF_WEBVIEW_SOURCE_HASH = '([0-9a-f]{64})'/.exec(
      generated,
    )?.[1];
    expect(hash).toBe(builder.sourceHash());
  });

  describe('its HTML', () => {
    const html = builder.buildHtml();
    const script = /<script>([\s\S]*)<\/script>/.exec(html)?.[1] ?? '';

    it('has a CSP that allows no network access', () => {
      expect(html).toContain(
        "default-src 'none'; script-src 'unsafe-inline' blob:",
      );
      expect(html).not.toMatch(/https?:\/\//);
    });

    it('is one valid script, without imports or exports left', () => {
      expect(() => new vm.Script(script)).not.toThrow();
      expect(script).not.toMatch(/^\s*(import|export)\s/m);
    });

    it('contains the page logic and pdf.js', () => {
      for (const name of [
        'function createRequestHandler',
        'function parseRequest',
        'function groupLines',
        'async function readOutline',
        'const MAX_PAGES_PER_REQUEST',
        'const PDFJS_LIB',
        'const PDFJS_WORKER',
      ]) {
        expect(script).toContain(name);
      }
    });
  });
});

describe('the page as an Android asset', () => {
  it('is the same page, and up to date (run `npm run pdf:webview` if this fails)', () => {
    expect(fs.existsSync(builder.ANDROID_ASSET)).toBe(true);
    expect(fs.readFileSync(builder.ANDROID_ASSET, 'utf8')).toBe(
      builder.buildHtml(),
    );
  });

  it('is where Android loads it from', () => {
    expect(PDF_WEBVIEW_ASSET_URL).toBe(
      'file:///android_asset/pdf-webview.html',
    );
    expect(
      builder.ANDROID_ASSET.split(path.sep)
        .join('/')
        .endsWith('android/app/src/main/assets/pdf-webview.html'),
    ).toBe(true);
  });

  it('is what Android loads, by URL', async () => {
    await expect(loadAndroid()).resolves.toEqual({
      uri: PDF_WEBVIEW_ASSET_URL,
    });
  });
});
