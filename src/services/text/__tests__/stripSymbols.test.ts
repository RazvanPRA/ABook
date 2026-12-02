import { cleanText, isReadable } from '../cleanText';
import { charFromCode } from '../letters';
import { stripSymbols } from '../stripSymbols';

const BLACK_SQUARE = charFromCode(0x25a0);
const BULLET = charFromCode(0x2022);
const SMALL_SQUARE = charFromCode(0x25aa);
const BLACK_CIRCLE = charFromCode(0x25cf);
const DIAMOND = charFromCode(0x25c6);
const CHECK = charFromCode(0x2713);
const ARROWHEAD = charFromCode(0x27a2);
const RIGHT_ARROW = charFromCode(0x2192);
const DOUBLE_ARROW = charFromCode(0x21d2);
const MIDDLE_DOT = charFromCode(0x00b7);
const PUA_GLYPH = charFromCode(0xf0b7);
const REPLACEMENT = charFromCode(0xfffd);
const VARIATION = charFromCode(0xfe0f);
const BOOK_EMOJI = charFromCode(0xd83d) + charFromCode(0xdcd6);
const ASTRAL_PUA = charFromCode(0xdb80) + charFromCode(0xdc00);
const CONTROL = charFromCode(0x0007);

describe('stripSymbols', () => {
  it.each([
    ['black square bullet', `${BLACK_SQUARE} First item`, '  First item'],
    ['bullet', `${BULLET} Item`, '  Item'],
    ['small square', `${SMALL_SQUARE} Item`, '  Item'],
    ['black circle', `${BLACK_CIRCLE} Item`, '  Item'],
    ['diamond', `${DIAMOND} Item`, '  Item'],
    ['check mark', `${CHECK} Done`, '  Done'],
    ['dingbat arrowhead', `${ARROWHEAD} Tip`, '  Tip'],
    ['arrows', `A ${RIGHT_ARROW} B ${DOUBLE_ARROW} C`, 'A   B   C'],
    ['middle dot', `one${MIDDLE_DOT}two`, 'one two'],
    ['a Wingdings glyph (Private Use Area)', `${PUA_GLYPH} Note`, '  Note'],
    ['the replacement character', `bro${REPLACEMENT}ken`, 'bro ken'],
    [
      'an emoji with its variation selector',
      `Read ${BOOK_EMOJI}${VARIATION}`,
      'Read  ',
    ],
    ['an astral Private Use glyph', `x${ASTRAL_PUA}y`, 'x y'],
    ['a control character', `bell${CONTROL}`, 'bell '],
    [
      'a run of symbols becomes one space',
      `a${BLACK_SQUARE}${BULLET}${CHECK}b`,
      'a b',
    ],
  ])('removes %s', (_, input, expected) => {
    expect(stripSymbols(input)).toBe(expected);
  });

  it.each([
    [
      'punctuation, quotes and dashes',
      'Ce-ți place? „Da” — spuse el; (bine): «nu»!',
    ],
    ['readable signs', '50% & 3+2=5 / $10 € © ®'],
    ['Romanian and English letters', 'Ăă Ââ Îî Șș Țț café naïve'],
    ['dots and ellipsis', 'Wait... and… go.'],
    ['newlines and tabs', 'a\tb\nc'],
    ['empty text', ''],
  ])('keeps %s', (_, input) => {
    expect(stripSymbols(input)).toBe(input);
  });
});

describe('cleanText', () => {
  it('removes the symbols and collapses the spaces they leave', () => {
    expect(
      cleanText(
        `  ${BLACK_SQUARE}  Clean  ${charFromCode(0xfb01)}nal code ${CHECK}`,
      ),
    ).toBe('Clean final code');
  });

  it('leaves nothing from a line made only of symbols', () => {
    expect(cleanText(`${BULLET} ${BLACK_SQUARE} ${PUA_GLYPH}`)).toBe('');
  });
});

describe('isReadable', () => {
  it.each([
    ['a word', 'Code', true],
    ['a number', '42', true],
    ['one letter', 'a.', true],
    ['asterisks', '* * *', false],
    ['a dash', '—', false],
    ['dots', '. . .', false],
    ['empty text', '', false],
  ])('%s', (_, text, expected) => {
    expect(isReadable(text)).toBe(expected);
  });
});
