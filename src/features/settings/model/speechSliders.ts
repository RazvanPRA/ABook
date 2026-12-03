import { RATES } from '@/shared/domain';

/** The speed slider moves over the player's speed steps, not a continuous range. */
export const RATE_SLIDER = { min: 0, max: RATES.length - 1, step: 1 } as const;

/** Pitch around 1.0, which sits in the middle of the track as in the mockup. */
export const PITCH_SLIDER = { min: 0.5, max: 1.5, step: 0.05 } as const;

/** The step of a stored speed; an unknown one shows as the nearest step. */
export function rateIndex(rate: number): number {
  let best = 0;
  RATES.forEach((step, index) => {
    if (Math.abs(step - rate) < Math.abs((RATES[best] ?? 1) - rate)) {
      best = index;
    }
  });
  return best;
}

export const rateAt = (index: number): number => RATES[Math.round(index)] ?? 1;

export type PitchWord = 'lower' | 'normal' | 'higher';

/** "Mai grav" / "Normal" / "Mai înalt"; within half a step of 1.0 is normal. */
export function pitchWord(pitch: number): PitchWord {
  if (pitch < 1 - PITCH_SLIDER.step / 2) {
    return 'lower';
  }
  return pitch > 1 + PITCH_SLIDER.step / 2 ? 'higher' : 'normal';
}

/** Snaps a dragged pitch to its step, so 1.0 can be hit exactly. */
export const snapPitch = (pitch: number): number =>
  Number(
    (Math.round(pitch / PITCH_SLIDER.step) * PITCH_SLIDER.step).toFixed(2),
  );
