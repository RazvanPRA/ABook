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
