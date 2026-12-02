import { incompleteTail, textCut } from '../textChunks';

const bytes = (text: string) => Uint8Array.from(Buffer.from(text, 'utf8'));

describe('textCut', () => {
  it('cuts after `size` characters, at the end of the text at most', () => {
    expect(textCut('abcdefgh', 0, 3)).toBe(3);
    expect(textCut('abcdefgh', 6, 3)).toBe(8);
  });

  it('never splits a surrogate pair', () => {
    const text = 'ab📚cd'; // 📚 is two UTF-16 units, at 2 and 3
    expect(textCut(text, 0, 3)).toBe(2);
    expect(textCut(text, 0, 4)).toBe(4);
  });

  it('still moves on when the piece is one half of a pair', () => {
    expect(textCut('📚', 0, 1)).toBe(1);
  });
});

describe('incompleteTail', () => {
  it.each([
    ['ASCII', 'abc', 0],
    ['a whole 2-byte character', 'aș', 0],
    ['a whole 3-byte character', 'a—', 0],
    ['a whole 4-byte character', '📚', 0],
  ])('is 0 after %s', (_name, text, expected) => {
    expect(incompleteTail(bytes(text).slice(-3))).toBe(expected);
  });

  it.each([
    ['ș', 1],
    ['—', 1],
    ['—', 2],
    ['📚', 1],
    ['📚', 2],
    ['📚', 3],
  ])('counts the first %s bytes of a split character (%i)', (char, kept) => {
    const tail = Uint8Array.from([0x61, ...bytes(char).slice(0, kept)]);
    expect(incompleteTail(tail.slice(-3))).toBe(kept);
  });

  it('is 0 for no bytes', () => {
    expect(incompleteTail(new Uint8Array(0))).toBe(0);
  });
});
