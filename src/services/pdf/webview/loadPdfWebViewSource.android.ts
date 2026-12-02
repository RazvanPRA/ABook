import type { PdfWebViewSource } from './pdfWebViewSource';

/** Where `scripts/build-pdf-webview.js` puts the page in the APK (always readable by a WebView). */
export const PDF_WEBVIEW_ASSET_URL = 'file:///android_asset/pdf-webview.html';

/**
 * Android loads the page as an asset, by URL: as a 2.4 MB `html` prop it crossed to native twice
 * (`source` and `newSource`) and blocked the JS thread for ~250 ms on a Pixel 8 Pro (M8 step 6).
 * Metro takes this file for Android, so the Android bundle doesn't carry the page at all.
 */
export const loadPdfWebViewSource = async (): Promise<PdfWebViewSource> => ({
  uri: PDF_WEBVIEW_ASSET_URL,
});
