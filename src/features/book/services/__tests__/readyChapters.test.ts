import { readyChapters } from '../readyChapters';

const toc = [{ sentenceCount: 4 }, { sentenceCount: 0 }, { sentenceCount: 3 }];

describe('readyChapters', () => {
  it('counts the chapters fully on disk from the first', () => {
    expect(readyChapters(0, toc, 2)).toEqual({
      ready: 0,
      total: 3,
      needed: 2,
      listenable: false,
    });
    expect(readyChapters(3, toc, 2).ready).toBe(0);
    // An empty chapter after a ready one is ready too
    expect(readyChapters(4, toc, 2)).toMatchObject({
      ready: 2,
      listenable: true,
    });
    expect(readyChapters(7, toc, 5)).toEqual({
      ready: 3,
      total: 3,
      needed: 3,
      listenable: true,
    });
  });

  it('is never listenable without chapters', () => {
    expect(readyChapters(10, [], 1)).toMatchObject({ listenable: false });
  });
});
