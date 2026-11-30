import { NativeModules } from 'react-native';

/** One synthesized sentence: whole synthesis, first audio chunk and the audio's length, in ms. */
export interface SpikeRow {
  readonly chars: number;
  readonly synthMs: number;
  readonly firstMs: number;
  readonly audioMs: number;
}

/** The app's PSS now and its peak resident memory (`VmHWM`), in kB. */
export interface SpikeMemory {
  readonly pssKb: number;
  readonly peakRssKb: number;
}

export interface SpikeLoad extends SpikeMemory {
  readonly loadMs: number;
  readonly sampleRate: number;
  readonly numSpeakers: number;
}

export interface SpikeRun extends SpikeMemory {
  readonly rows: readonly SpikeRow[];
}

/**
 * M6 step 2, debug builds only: the throwaway `AbookTtsSpike` module (android/app/src/debug).
 * Models come from the app's `files/tts/<id>`, pushed by `npm run tts:model -- --push`.
 */
export interface SpikeSynth {
  listModels(): Promise<string[]>;
  load(modelId: string, numThreads: number): Promise<SpikeLoad>;
  synthesize(texts: readonly string[], speakerId: number): Promise<SpikeRun>;
  play(text: string, speakerId: number): Promise<{ audioMs: number }>;
  stop(): Promise<unknown>;
  unload(): Promise<SpikeMemory>;
}

const modules: Record<string, SpikeSynth | undefined> = NativeModules;

/** `null` in release builds and on iOS, where the module doesn't exist. */
export const spikeSynth: SpikeSynth | null = modules.AbookTtsSpike ?? null;
