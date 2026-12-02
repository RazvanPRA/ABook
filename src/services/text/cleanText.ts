import { expandLigatures } from './expandLigatures';
import { isLetter } from './letters';
import { normalizeDiacritics } from './normalizeDiacritics';
import { normalizeWhitespace } from './normalizeWhitespace';
import { stripSymbols } from './stripSymbols';

const DIGIT = /[0-9]/;

/**
 * Text as the voice should get it: ligatures expanded, diacritics unified, unreadable symbols
 * removed, whitespace collapsed. Used for sentences and chapter titles alike.
 */
export function cleanText(text: string): string {
  return normalizeWhitespace(
    stripSymbols(normalizeDiacritics(expandLigatures(text))),
  );
}

/** The text has something to read: at least one letter or digit (`* * *` or `—` has none). */
export function isReadable(text: string): boolean {
  return [...text].some(char => isLetter(char) || DIGIT.test(char));
}
