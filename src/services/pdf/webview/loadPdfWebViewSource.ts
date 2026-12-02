import type { PdfWebViewSource } from './pdfWebViewSource';

/**
 * The generated page as HTML (iOS, and tests): loaded only when the WebView is first mounted, so
 * app start doesn't pay for it (PROMPT §8). Android loads it as an asset instead
 * (`loadPdfWebViewSource.android.ts`).
 */
export const loadPdfWebViewSource = async (): Promise<PdfWebViewSource> => ({
  html: (await import('./generated/pdfWebViewHtml')).PDF_WEBVIEW_HTML,
});
