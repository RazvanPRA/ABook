export interface SpikeSpeaker {
  readonly sid: number;
  readonly name: string;
}

/**
 * The American speakers worth hearing per model, by speaker id (sherpa-onnx's order of
 * `voices.bin`). Unknown models (Piper) have one speaker.
 */
const SPEAKERS: Record<string, readonly SpikeSpeaker[]> = {
  'kokoro-v1_0-int8': [
    { sid: 3, name: 'af_heart' },
    { sid: 2, name: 'af_bella' },
    { sid: 6, name: 'af_nicole' },
    { sid: 9, name: 'af_sarah' },
    { sid: 16, name: 'am_michael' },
    { sid: 11, name: 'am_adam' },
    { sid: 14, name: 'am_fenrir' },
    { sid: 18, name: 'am_puck' },
  ],
};

const SINGLE: readonly SpikeSpeaker[] = [{ sid: 0, name: 'default' }];

export const speakersOf = (modelId: string): readonly SpikeSpeaker[] =>
  SPEAKERS[modelId] ?? SINGLE;
