import { preparedAhead, type Voice } from '@/services/tts';

/**
 * The voices prepared ahead (Kokoro) for kept books (M9 step 6c): the saved one first when it is
 * one of them, then the others in the engine's order (quality, highest first). The saved voice
 * counts even when the list doesn't hold it.
 */
export function kokoroVoiceIds(
  voices: readonly Voice[],
  saved: string | null,
): string[] {
  const listed = voices
    .filter(voice => preparedAhead(voice.id))
    .sort((a, b) => b.quality - a.quality)
    .map(voice => voice.id);
  if (saved === null || !preparedAhead(saved)) {
    return listed;
  }
  return [saved, ...listed.filter(id => id !== saved)];
}
