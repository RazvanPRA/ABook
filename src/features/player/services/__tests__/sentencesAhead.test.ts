import type { ChapterIndex } from '@/shared/domain';
import {
  makeText,
  makeToc,
  position,
  sentenceText as s,
  type ChapterPages,
} from '../../__fixtures__/chapters';
import { SENTENCES_AHEAD, sentencesAhead } from '../sentencesAhead';

const CHAPTERS: readonly ChapterPages[] = [[1, 1, 2], [], [3, 3], [4]];

function ahead(
  from: [number, number],
  inMemory: readonly number[],
  count?: number,
) {
  const peek = (chapter: ChapterIndex) => {
    const pages = CHAPTERS[chapter];
    return pages && inMemory.includes(chapter)
      ? makeText(chapter, pages)
      : null;
  };
  return sentencesAhead(
    { toc: makeToc(CHAPTERS), from: position(...from), peek },
    count,
  );
}

describe('sentencesAhead', () => {
  it('takes three sentences after the current one', () => {
    expect(SENTENCES_AHEAD).toBe(3);
    expect(ahead([0, 0], [0, 2, 3])).toEqual([s(0, 1), s(0, 2), s(2, 0)]);
  });

  it('crosses chapters, skipping those without sentences', () => {
    expect(ahead([0, 2], [0, 2, 3])).toEqual([s(2, 0), s(2, 1), s(3, 0)]);
  });

  it('stops at a chapter that is not in memory', () => {
    expect(ahead([0, 1], [0, 3])).toEqual([s(0, 2)]);
  });

  it('is empty at the end of the book', () => {
    expect(ahead([3, 0], [0, 2, 3])).toEqual([]);
  });

  it('takes as many as asked', () => {
    expect(ahead([0, 0], [0, 2], 1)).toEqual([s(0, 1)]);
    expect(ahead([0, 0], [0, 2], 0)).toEqual([]);
  });

  it('is empty when the current chapter itself is gone', () => {
    expect(ahead([0, 0], [])).toEqual([]);
  });
});
