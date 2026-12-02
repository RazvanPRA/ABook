import type { Voice } from '../types';

/** A system voice of each language, for tests. */
export const RO_VOICE: Voice = {
  id: 'ro-1',
  name: 'ro-1',
  language: 'ro-RO',
  quality: 400,
  kind: 'system',
};
export const EN_VOICE: Voice = {
  id: 'en-1',
  name: 'en-1',
  language: 'en-US',
  quality: 400,
  kind: 'system',
};

const kokoro = (key: string, name: string, rank: number): Voice => ({
  id: `neural:kokoro:${key}`,
  name: `Kokoro · ${name}`,
  language: 'en-US',
  quality: 900 - rank,
  kind: 'neural',
});

/** The four Kokoro voices, in the engine's order (M9 step 6c). */
export const KOKORO_VOICES: readonly Voice[] = [
  kokoro('af_heart', 'Heart', 0),
  kokoro('af_bella', 'Bella', 1),
  kokoro('am_michael', 'Michael', 2),
  kokoro('am_fenrir', 'Fenrir', 3),
];
