import { EN_VOICE, KOKORO_VOICES } from '@/services/tts/testing';
import { kokoroVoiceIds } from '../kokoroVoices';

const ids = KOKORO_VOICES.map(voice => voice.id);
const [HEART, BELLA, MICHAEL, FENRIR] = ids;
const PIPER = {
  ...EN_VOICE,
  id: 'neural:piper:lessac',
  kind: 'neural' as const,
  quality: 1000,
};

describe('kokoroVoiceIds', () => {
  it('lists only Kokoro voices, in the engine order, for a voice that is not Kokoro', () => {
    const voices = [EN_VOICE, PIPER, ...[...KOKORO_VOICES].reverse()];
    expect(kokoroVoiceIds(voices, PIPER.id)).toEqual(ids);
    expect(kokoroVoiceIds(voices, null)).toEqual(ids);
  });

  it('puts the saved Kokoro voice first', () => {
    expect(kokoroVoiceIds(KOKORO_VOICES, MICHAEL ?? null)).toEqual([
      MICHAEL,
      HEART,
      BELLA,
      FENRIR,
    ]);
  });

  it('keeps the saved Kokoro voice even when the list lacks it', () => {
    expect(kokoroVoiceIds([EN_VOICE], 'neural:kokoro:af_heart')).toEqual([
      'neural:kokoro:af_heart',
    ]);
  });
});
