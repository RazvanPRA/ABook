/** What the hidden WebView loads: the page itself, or where the platform keeps it. */
export type PdfWebViewSource =
  { readonly html: string } | { readonly uri: string };
