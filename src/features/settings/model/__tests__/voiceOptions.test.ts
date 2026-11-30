import type { Voice } from '@/services/tts';
import {
  AUTO_VOICE,
  selectedVoice,
  voiceLabel,
  voiceOptions,
  type VoiceLabels,
} from '../voiceOptions';

const voice = (id: string, language: string): Voice => ({
  id,
  name: id,
  language,
  quality: 400,
  kind: 'system',
});

const neural = (id: string, name: string): Voice => ({
  id,
  name,
  language: 'en-US',
  quality: 1000,
  kind: 'neural',
});

const LABELS: VoiceLabels = {
  auto: 'Automată',
  language: region => ({ US: 'SUA', GB: 'UK' })[region] ?? null,
  otherLanguage: region => `Engleză (${region})`,
  named: (language, code) => `${language} · ${code}`,
  standard: 'standard',
};

describe('voiceLabel', () => {
  it('names the region and the short code of an Android voice id', () => {
    expect(voiceLabel(voice('en-us-x-iol-local', 'en-US'), LABELS)).toBe(
      'SUA · iol',
    );
  });

  it('says standard for an id without a code, and spells an unknown region', () => {
    expect(voiceLabel(voice('en-US-language', 'en-US'), LABELS)).toBe(
      'SUA · standard',
    );
    expect(voiceLabel(voice('en-ng-x-tfn-local', 'en-NG'), LABELS)).toBe(
      'Engleză (NG) · tfn',
    );
    expect(voiceLabel(voice('en', 'en'), LABELS)).toBe(
      'Engleză (?) · standard',
    );
  });
});

describe('voiceOptions', () => {
  it('starts with Automată and lists only English voices, US first, then by label', () => {
    const options = voiceOptions(
      [
        voice('en-gb-x-gba-local', 'en-GB'),
        voice('ro-ro-x-vfv-local', 'ro-RO'),
        voice('en-us-x-tpf-local', 'en-US'),
        voice('en-us-x-iob-local', 'en-US'),
      ],
      LABELS,
    );
    expect(options).toEqual([
      { value: AUTO_VOICE, label: 'Automată' },
      { value: 'en-us-x-iob-local', label: 'SUA · iob' },
      { value: 'en-us-x-tpf-local', label: 'SUA · tpf' },
      { value: 'en-gb-x-gba-local', label: 'UK · gba' },
    ]);
  });
});

describe('neural voices', () => {
  it('come first, by their own name, in the order listed', () => {
    const options = voiceOptions(
      [
        voice('en-us-x-iob-local', 'en-US'),
        neural('neural:piper:lessac', 'Piper · Lessac'),
        neural('neural:kokoro:af_heart', 'Kokoro · Heart'),
      ],
      LABELS,
    );
    expect(options.map(({ label }) => label)).toEqual([
      'Automată',
      'Piper · Lessac',
      'Kokoro · Heart',
      'SUA · iob',
    ]);
  });
});

describe('selectedVoice', () => {
  const options = voiceOptions([voice('en-1', 'en-US')], LABELS);

  it('shows the saved voice when it is listed', () => {
    expect(selectedVoice(options, 'en-1')).toBe('en-1');
  });

  it('shows Automată with no saved voice, or one that is gone', () => {
    expect(selectedVoice(options, null)).toBe(AUTO_VOICE);
    expect(selectedVoice(options, 'en-gone')).toBe(AUTO_VOICE);
  });
});
