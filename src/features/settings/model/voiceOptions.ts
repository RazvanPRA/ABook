import type { Voice } from '@/services/tts';

/** The `Select` value for "no saved voice": the player picks the best English one (M5). */
export const AUTO_VOICE = 'auto';

/** Already translated pieces of a voice's label. */
export interface VoiceLabels {
  readonly auto: string;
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

const isEnglish = ({ language }: Voice) =>
  language.toLowerCase().startsWith('en');

/** Android voice ids carry a short code: `en-us-x-iol-local` → `iol`. */
const codeOf = (id: string) => /-x-([a-z0-9]+)-/i.exec(id)?.[1];

const regionOf = ({ language }: Voice) =>
  language.split('-')[1]?.toUpperCase() ?? '';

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

/** "Automată" first, then the neural voices as listed (best first), then the system ones: US first, then by label. */
export function voiceOptions(
  voices: readonly Voice[],
  labels: VoiceLabels,
): VoiceOption[] {
  const english = voices
    .filter(isEnglish)
    .map(voice => ({
      value: voice.id,
      label: voiceLabel(voice, labels),
      us: regionOf(voice) === 'US',
      neural: voice.kind === 'neural',
    }))
    .sort((a, b) =>
      a.neural || b.neural
        ? Number(b.neural) - Number(a.neural)
        : Number(b.us) - Number(a.us) || a.label.localeCompare(b.label),
    );
  return [
    { value: AUTO_VOICE, label: labels.auto },
    ...english.map(({ value, label }) => ({ value, label })),
  ];
}

/** The option shown for the saved voice: "Automată" when none is saved or it is gone. */
export function selectedVoice(
  options: readonly VoiceOption[],
  voiceId: string | null,
): string {
  return options.some(option => option.value === voiceId) && voiceId !== null
    ? voiceId
    : AUTO_VOICE;
}
