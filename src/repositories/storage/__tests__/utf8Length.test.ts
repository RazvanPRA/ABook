/// <reference types="node" />
import { utf8Length } from '../utf8Length';

describe('utf8Length', () => {
  it.each([
    ['', 0],
    ['abc', 3],
    ['ș', 2], // U+0219
    ['Ștefan', 7],
    ['€', 3], // U+20AC
    ['“quoted”', 12],
    ['😀', 4], // a surrogate pair
    ['a😀b', 6],
    ['\ud800', 3], // a lone high surrogate: the replacement character
    ['\udc00x', 4], // a lone low surrogate
  ])('%j is %i bytes', (text, bytes) => {
    expect(utf8Length(text)).toBe(bytes);
  });

  it('agrees with an encoder on mixed text', () => {
    const text = 'Nică fugea desculț — „ce zi!” 😀 €5';
    expect(utf8Length(text)).toBe(Buffer.byteLength(text, 'utf8'));
  });
});
