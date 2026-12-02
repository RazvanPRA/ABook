// Built with `new RegExp` and double escapes: Prettier 3.10 turns `\uXXXX` in regex literals into the
// literal (here invisible or look-alike) characters.

/**
 * Characters the voice can't read as text, so it names them ("black square", "bullet") or skips
 * them unpredictably: control characters that aren't whitespace, bullets and the middle dot, arrows,
 * technical symbols, box drawing, blocks, geometric shapes, miscellaneous symbols, dingbats, the
 * Private Use Area (Wingdings / Symbol glyphs), variation selectors, the object and replacement
 * characters. Letters, digits, punctuation, quotes, dashes and `% & + = / $ € © ®` stay.
 */
const BMP_SYMBOLS =
  '\\u0000-\\u0008\\u000e-\\u001f\\u007f-\\u009f' +
  '\\u00b7\\u2022\\u2023\\u2043\\u204c\\u204d\\u2219' +
  '\\u2190-\\u21ff\\u2300-\\u23ff\\u2500-\\u27bf\\u27f0-\\u27ff\\u2900-\\u297f\\u2b00-\\u2bff' +
  '\\ue000-\\uf8ff\\ufe00-\\ufe0f\\ufffc\\ufffd';

/**
 * Astral symbols as surrogate pairs (no `u` flag, which Hermes regexes don't fully support): emoji
 * and pictographs (U+1F000–U+1FFFF), the supplementary Private Use Area (U+F0000 and up).
 */
const ASTRAL_SYMBOLS = '[\\ud83c-\\ud83e\\udb80-\\udbff][\\udc00-\\udfff]';

const SYMBOL_RUN = new RegExp(`(?:[${BMP_SYMBOLS}]|${ASTRAL_SYMBOLS})+`, 'g');

/**
 * Replaces every run of unreadable symbols with one space, so `word■word` keeps two words. Run it
 * before `normalizeWhitespace`, which collapses the spaces it leaves.
 */
export function stripSymbols(text: string): string {
  return text.replace(SYMBOL_RUN, ' ');
}
