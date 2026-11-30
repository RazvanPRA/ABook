/** Neural models whose sentences are prepared ahead instead of live (`neural:<model>:<speaker>`). */
const PREPARED_MODELS: readonly string[] = ['kokoro'];

/**
 * Kokoro can't keep up live (M6 decision 15): its sentences are prepared ahead, so waiting for one
 * is not falling behind. Piper and the system voices speak live.
 */
export function preparedAhead(voiceId: string | null): boolean {
  const [kind, model] = voiceId?.split(':') ?? [];
  return kind === 'neural' && PREPARED_MODELS.includes(model ?? '');
}
