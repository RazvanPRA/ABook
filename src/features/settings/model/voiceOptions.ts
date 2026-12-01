import { neuralModelOf, type Voice } from '@/services/tts';

/** Already translated pieces of a voice's label. */
export interface VoiceLabels {
  /** `null`: no name for the region, use `otherLanguage`. */
  language(region: string): string | null;
  otherLanguage(region: string): string;
  named(language: string, code: string): string;
  /** For a voice without a short code (`en-US-language`). */
  readonly standard: string;
}

export interface VoiceOption {
  readonly value: string;
  readonly label: string;
}

/** The engine of the system voices; a neural engine is its model's id (`piper`, `kokoro`). */
export const SYSTEM_ENGINE = 'system';

const isEnglish = ({ language }: Voice) =>
  language.toLowerCase().startsWith('en');

/** Android voice ids carry a short code: `en-us-x-iol-local` → `iol`. */
const codeOf = (id: string) => /-x-([a-z0-9]+)-/i.exec(id)?.[1];

const regionOf = ({ language }: Voice) =>
  language.split('-')[1]?.toUpperCase() ?? '';

/** Piper, Kokoro, or the system's engine. */
export const engineOf = (voice: Voice): string =>
  (voice.kind === 'neural' && neuralModelOf(voice.id)) || SYSTEM_ENGINE;

/** "Engleză (SUA) · iol"; a neural voice by its own name ("Piper · Lessac"). */
export function voiceLabel(voice: Voice, labels: VoiceLabels): string {
  if (voice.kind === 'neural') {
    return voice.name;
  }
  const region = regionOf(voice);
  const language =
    labels.language(region) ?? labels.otherLanguage(region || '?');
  return labels.named(language, codeOf(voice.id) ?? labels.standard);
}

/** The English voices: the neural ones as listed (best first), then the system ones, US first. */
export function englishVoices(voices: readonly Voice[]): Voice[] {
  return voices
    .filter(isEnglish)
    .map((voice, index) => ({ voice, index }))
    .sort((a, b) => {
      const neural =
        Number(b.voice.kind === 'neural') - Number(a.voice.kind === 'neural');
      const us =
        Number(regionOf(b.voice) === 'US') - Number(regionOf(a.voice) === 'US');
      return (
        neural || (a.voice.kind === 'neural' ? 0 : us) || a.index - b.index
      );
    })
    .map(({ voice }) => voice);
}

/** The voices of one engine, as options. */
export function voiceOptions(
  voices: readonly Voice[],
  engine: string,
  labels: VoiceLabels,
): VoiceOption[] {
  return englishVoices(voices)
    .filter(voice => engineOf(voice) === engine)
    .map(voice => ({ value: voice.id, label: voiceLabel(voice, labels) }));
}

/** The engines that have an English voice, in the order of their best voice. */
export function engines(voices: readonly Voice[]): string[] {
  return [...new Set(englishVoices(voices).map(engineOf))];
}

/**
 * The voice that reads: the saved one if it is an English voice on the device, otherwise the best
 * English voice (what the player picks, M5); `null` without any.
 */
export function effectiveVoice(
  voices: readonly Voice[],
  voiceId: string | null,
): Voice | null {
  const english = englishVoices(voices);
  return english.find(({ id }) => id === voiceId) ?? english[0] ?? null;
}

/** The voice to save when another engine is chosen: its best one. */
export function firstVoiceOf(
  voices: readonly Voice[],
  engine: string,
): string | null {
  return (
    englishVoices(voices).find(voice => engineOf(voice) === engine)?.id ?? null
  );
}
