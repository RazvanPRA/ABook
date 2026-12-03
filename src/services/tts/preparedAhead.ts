import type { Voice } from './types';

/** Neural models whose sentences are prepared ahead instead of live (`neural:<model>:<speaker>`). */
const PREPARED_MODELS: readonly string[] = ['kokoro'];

/** The model of a neural voice id (`neural:kokoro:af_heart` → `kokoro`); `null` for any other. */
export function neuralModelOf(voiceId: string | null): string | null {
  const [kind, model] = voiceId?.split(':') ?? [];
  return kind === 'neural' && model ? model : null;
}

/**
 * Kokoro can't keep up live (M6 decision 15): its sentences are prepared ahead, so waiting for one
 * is not falling behind. Piper and the system voices speak live.
 */
export function preparedAhead(voiceId: string | null): boolean {
  return PREPARED_MODELS.includes(neuralModelOf(voiceId) ?? '');
}

/**
 * The voice that reads while one prepared ahead isn't far enough (M6 step 10): the best neural
 * voice read live (Piper); `null` when there is none.
 */
export function bridgeVoiceOf(voices: readonly Voice[]): string | null {
  const live = voices.filter(
    ({ id, kind }) => kind === 'neural' && !preparedAhead(id),
  );
  live.sort((a, b) => b.quality - a.quality);
  return live[0]?.id ?? null;
}
