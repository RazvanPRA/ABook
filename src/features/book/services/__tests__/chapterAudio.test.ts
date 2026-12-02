import { chapterAudio } from '../chapterAudio';
import type { WholeBookState } from '../wholeBookState';

const toc = [{ sentenceCount: 4 }, { sentenceCount: 10 }, { sentenceCount: 3 }];

const working = (
  overrides: Partial<{ working: boolean; lowBattery: boolean }> = {},
): WholeBookState => ({
  type: 'working',
  percent: 0,
  working: true,
  lowBattery: false,
  ...overrides,
});

describe('chapterAudio', () => {
  it('marks the chapters on disk ready, the next one preparing, the rest waiting', () => {
    expect(chapterAudio(9, toc, working())).toEqual([
      { type: 'ready' },
      { type: 'preparing', percent: 50 },
      { type: 'waiting' },
    ]);
  });

  it('shows 0% on the first chapter as soon as the work starts', () => {
    expect(chapterAudio(0, toc, working())[0]).toEqual({
      type: 'preparing',
      percent: 0,
    });
  });

  it.each<[string, WholeBookState]>([
    ['low battery', working({ lowBattery: true })],
    ['waiting for the charger', working({ working: false })],
    ['no space left', { type: 'full' }],
    ['queued behind another book', { type: 'idle' }],
  ])(
    'a chapter part way through is paused at its percent: %s',
    (_name, state) => {
      expect(chapterAudio(9, toc, state)[1]).toEqual({
        type: 'paused',
        percent: 50,
      });
    },
  );

  it('a chapter not started waits when nothing moves', () => {
    expect(chapterAudio(4, toc, { type: 'idle' })).toEqual([
      { type: 'ready' },
      { type: 'waiting' },
      { type: 'waiting' },
    ]);
  });

  it('rounds the percent down, so 100% means ready', () => {
    expect(chapterAudio(13, toc, working())[1]).toEqual({
      type: 'preparing',
      percent: 90,
    });
  });

  it('every chapter is ready once the book is on disk; an empty toc gives nothing', () => {
    expect(chapterAudio(17, toc, { type: 'done' })).toEqual([
      { type: 'ready' },
      { type: 'ready' },
      { type: 'ready' },
    ]);
    expect(chapterAudio(0, [], working())).toEqual([]);
  });

  it('an empty chapter after the partial one waits', () => {
    const withEmpty = [{ sentenceCount: 4 }, { sentenceCount: 0 }];
    expect(chapterAudio(2, withEmpty, working())).toEqual([
      { type: 'preparing', percent: 50 },
      { type: 'waiting' },
    ]);
  });
});
