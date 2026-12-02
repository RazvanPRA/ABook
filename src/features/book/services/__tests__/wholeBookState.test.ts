import type { PrepareProgress } from '@/services/tts';
import { wholeBookState, wholeBookView } from '../wholeBookState';

const PROGRESS: PrepareProgress = {
  bookId: 'b',
  voiceId: 'neural:kokoro:af_heart',
  ready: 1,
  readyMs: 1000,
  total: 3,
  rtf: 1.2,
  error: null,
  whole: true,
  working: true,
  lowBattery: false,
  inRow: 1,
  inRowMs: 1000,
  finished: false,
};

describe('wholeBookState', () => {
  it('is idle before anything was asked', () => {
    expect(wholeBookState(null)).toEqual({ type: 'idle' });
  });

  it('is working, with the percentage rounded down and whether it runs now', () => {
    expect(wholeBookState(PROGRESS)).toEqual({
      type: 'working',
      percent: 33,
      working: true,
      lowBattery: false,
    });
    expect(wholeBookState({ ...PROGRESS, working: false })).toMatchObject({
      working: false,
    });
  });

  it('is done once every sentence is on disk', () => {
    expect(wholeBookState({ ...PROGRESS, ready: 3 })).toEqual({ type: 'done' });
  });

  it('is full when the size cap stopped it', () => {
    expect(wholeBookState({ ...PROGRESS, error: 'storage' })).toEqual({
      type: 'full',
    });
  });

  it('a book without sentences is at 0%', () => {
    expect(wholeBookState({ ...PROGRESS, ready: 0, total: 0 })).toMatchObject({
      type: 'working',
      percent: 0,
    });
  });
});

describe('wholeBookView', () => {
  const disk = { ...PROGRESS, working: false, inRow: 2, inRowMs: 2000 };

  it('shows the disk until a job reports, never as working', () => {
    expect(wholeBookView(null, null)).toEqual({
      state: { type: 'idle' },
      inRow: 0,
      inRowMs: 0,
    });
    expect(wholeBookView(null, disk)).toMatchObject({
      state: { type: 'idle' },
      inRow: 2,
    });
    expect(wholeBookView(null, { ...disk, finished: true })).toMatchObject({
      state: { type: 'done' },
    });
  });

  it('lets the job decide the state, with the audio ahead of the two', () => {
    expect(wholeBookView(PROGRESS, disk)).toMatchObject({
      state: { type: 'working' },
      inRow: 2,
      inRowMs: 2000,
    });
    const further = { ...PROGRESS, inRow: 3, inRowMs: 3000 };
    expect(wholeBookView(further, disk)).toMatchObject({ inRow: 3 });
  });
});
