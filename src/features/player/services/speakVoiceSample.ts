import { pickVoice, type TtsEngine } from '@/services/tts';

/** Books are read only in English (M5 decision 5), so the sample is English too. */
export const SAMPLE_LANGUAGE = 'en-US';
export const VOICE_SAMPLE =
  'This is how your books will sound with this voice and these settings.';

export interface SampleSettings {
  readonly voiceId: string | null;
  readonly rate: number;
  readonly pitch: number;
}

const ignore = () => {};

/**
 * Speaks the sample with the voice a book would get (the saved one, or the best English one).
 * `false` when there is no English voice, or no engine at all.
 */
export async function speakVoiceSample(
  engine: TtsEngine,
  { voiceId, rate, pitch }: SampleSettings,
): Promise<boolean> {
  const voices = await engine.listVoices().catch(() => []);
  const { voice } = pickVoice(voices, {
    savedId: voiceId,
    language: SAMPLE_LANGUAGE,
  });
  if (voice === null) {
    return false;
  }
  engine.speak(VOICE_SAMPLE, {
    voiceId: voice.id,
    language: SAMPLE_LANGUAGE,
    rate,
    pitch,
    onStart: ignore,
    onDone: ignore,
    onError: ignore,
  });
  return true;
}
