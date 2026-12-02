import type { PrepareProgress } from '@/services/tts';
import { voiceInProgress } from '../voiceInProgress';

const progress = (extra: Partial<PrepareProgress> = {}): PrepareProgress => ({
  bookId: 'a',
  voiceId: 'neural:kokoro:af_heart',
  ready: 3,
  readyMs: 3000,
  total: 8,
  rtf: 1.2,
  error: null,
  whole: true,
  working: true,
  lowBattery: false,
  inRow: 3,
  inRowMs: 3000,
  finished: false,
  ...extra,
});

describe('voiceInProgress', () => {
  it('names the voice and how far it is, rounded down', () => {
    expect(voiceInProgress(progress())).toEqual({
      voiceId: 'neural:kokoro:af_heart',
      percent: 37,
      working: true,
    });
  });

  it.each<[string, Partial<PrepareProgress>]>([
    ['low battery', { lowBattery: true }],
    ['not allowed now', { working: false }],
  ])('a waiting job is not working: %s', (_name, extra) => {
    expect(voiceInProgress(progress(extra))?.working).toBe(false);
  });

  it.each<[string, Partial<PrepareProgress>]>([
    ['finished', { finished: true }],
    ['out of space', { error: 'storage' }],
    ['the play, not the whole book', { whole: false }],
  ])('gives nothing once there is nothing to show: %s', (_name, extra) => {
    expect(voiceInProgress(progress(extra))).toBeNull();
  });

  it('an empty book is at 0%', () => {
    expect(voiceInProgress(progress({ ready: 0, total: 0 }))?.percent).toBe(0);
  });
});
