import type { Voice } from '@/services/tts';
import {
  SYSTEM_ENGINE,
  effectiveVoice,
  engineOf,
  engines,
  englishVoices,
  firstVoiceOf,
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

const PIPER = neural('neural:piper:lessac', 'Piper · Lessac');
const HEART = neural('neural:kokoro:af_heart', 'Kokoro · Heart');
const BELLA = neural('neural:kokoro:af_bella', 'Kokoro · Bella');
const DEVICE = [
  voice('en-gb-x-gba-local', 'en-GB'),
  voice('ro-ro-x-vfv-local', 'ro-RO'),
  PIPER,
  voice('en-us-x-tpf-local', 'en-US'),
  HEART,
  BELLA,
  voice('en-us-x-iob-local', 'en-US'),
];

describe('engineOf', () => {
  it('is the model of a neural voice, the system otherwise', () => {
    expect(engineOf(PIPER)).toBe('piper');
    expect(engineOf(HEART)).toBe('kokoro');
    expect(engineOf(voice('en-us-x-iob-local', 'en-US'))).toBe(SYSTEM_ENGINE);
    expect(engineOf({ ...PIPER, id: 'odd' })).toBe(SYSTEM_ENGINE);
  });
});

describe('englishVoices', () => {
  it('keeps English voices: the neural ones as listed, then the system ones, US first', () => {
    expect(englishVoices(DEVICE).map(({ id }) => id)).toEqual([
      PIPER.id,
      HEART.id,
      BELLA.id,
      'en-us-x-tpf-local',
      'en-us-x-iob-local',
      'en-gb-x-gba-local',
    ]);
  });
});

describe('engines', () => {
  it('lists the engines with an English voice, in the order of their best voice', () => {
    expect(engines(DEVICE)).toEqual(['piper', 'kokoro', SYSTEM_ENGINE]);
    expect(engines([voice('en-us-x-iob-local', 'en-US')])).toEqual([
      SYSTEM_ENGINE,
    ]);
    expect(engines([])).toEqual([]);
  });
});

describe('voiceOptions', () => {
  it('lists the voices of one engine, by name or by region and code', () => {
    expect(voiceOptions(DEVICE, 'kokoro', LABELS)).toEqual([
      { value: HEART.id, label: 'Kokoro · Heart' },
      { value: BELLA.id, label: 'Kokoro · Bella' },
    ]);
    expect(voiceOptions(DEVICE, SYSTEM_ENGINE, LABELS)).toEqual([
      { value: 'en-us-x-tpf-local', label: 'SUA · tpf' },
      { value: 'en-us-x-iob-local', label: 'SUA · iob' },
      { value: 'en-gb-x-gba-local', label: 'UK · gba' },
    ]);
  });
});

describe('effectiveVoice', () => {
  it('is the saved voice when it is on the device', () => {
    expect(effectiveVoice(DEVICE, BELLA.id)).toBe(BELLA);
  });

  it('is the best English voice with none saved, one gone or one not English', () => {
    expect(effectiveVoice(DEVICE, null)).toBe(PIPER);
    expect(effectiveVoice(DEVICE, 'gone')).toBe(PIPER);
    expect(effectiveVoice(DEVICE, 'ro-ro-x-vfv-local')).toBe(PIPER);
  });

  it('is null without an English voice', () => {
    expect(effectiveVoice([voice('ro-1', 'ro-RO')], null)).toBeNull();
  });
});

describe('firstVoiceOf', () => {
  it('is the best voice of an engine', () => {
    expect(firstVoiceOf(DEVICE, 'kokoro')).toBe(HEART.id);
    expect(firstVoiceOf(DEVICE, SYSTEM_ENGINE)).toBe('en-us-x-tpf-local');
    expect(firstVoiceOf(DEVICE, 'missing')).toBeNull();
  });
});
