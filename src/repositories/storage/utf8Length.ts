/**
 * Bytes of `text` in UTF-8, counted from its UTF-16 code units: no encoder, no copy. A lone
 * surrogate counts as the 3-byte replacement character, as an encoder would write it.
 */
export function utf8Length(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i += 1) {
    const unit = text.charCodeAt(i);
    if (unit < 0x80) {
      bytes += 1;
    } else if (unit < 0x800) {
      bytes += 2;
    } else if (isPair(text, i)) {
      bytes += 4;
      i += 1;
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

const isHigh = (unit: number) => unit >= 0xd800 && unit <= 0xdbff;
const isLow = (unit: number) => unit >= 0xdc00 && unit <= 0xdfff;

const isPair = (text: string, i: number): boolean =>
  isHigh(text.charCodeAt(i)) && isLow(text.charCodeAt(i + 1));
