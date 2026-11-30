import { RATES } from '@/shared/domain';
import {
  pitchWord,
  rateAt,
  rateIndex,
  RATE_SLIDER,
  snapPitch,
} from '../speechSliders';

describe('speed slider', () => {
  it('moves over the player speed steps', () => {
    expect(RATE_SLIDER).toEqual({ min: 0, max: RATES.length - 1, step: 1 });
    expect(RATES.map((_, index) => rateAt(index))).toEqual([...RATES]);
  });

  it('finds the step of a stored speed, or the nearest one', () => {
    expect(rateIndex(1)).toBe(2);
    expect(rateIndex(2)).toBe(5);
    expect(rateIndex(1.1)).toBe(2);
    expect(rateIndex(1.4)).toBe(4);
  });

  it('rounds a dragged position and falls back to 1.0 outside the steps', () => {
    expect(rateAt(3.4)).toBe(1.25);
    expect(rateAt(42)).toBe(1);
  });
});

describe('pitch slider', () => {
  it('names the pitch around 1.0', () => {
    expect(pitchWord(1)).toBe('normal');
    expect(pitchWord(1.02)).toBe('normal');
    expect(pitchWord(0.9)).toBe('lower');
    expect(pitchWord(1.1)).toBe('higher');
  });

  it('snaps to 0.05 steps, so 1.0 is reachable exactly', () => {
    expect(snapPitch(1.012)).toBe(1);
    expect(snapPitch(0.93)).toBe(0.95);
    expect(snapPitch(1.4999)).toBe(1.5);
  });
});
