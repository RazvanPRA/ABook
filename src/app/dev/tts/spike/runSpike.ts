import type { SpikeLoad, SpikeRun, SpikeSynth } from './spikeSynth';
import { summarizeSpike, type SpikeSummary } from './summarizeSpike';

export interface SpikeRequest {
  readonly modelId: string;
  readonly numThreads: number;
  readonly speakerId: number;
  readonly sentences: readonly string[];
}

export interface SpikeReport {
  readonly request: Omit<SpikeRequest, 'sentences'>;
  readonly load: SpikeLoad;
  readonly run: SpikeRun;
  readonly summary: SpikeSummary;
}

/** Loads the model with `numThreads`, synthesizes every sentence once and summarizes. */
export async function runSpike(
  synth: SpikeSynth,
  { sentences, ...request }: SpikeRequest,
): Promise<SpikeReport> {
  const load = await synth.load(request.modelId, request.numThreads);
  const run = await synth.synthesize(sentences, request.speakerId);
  return { request, load, run, summary: summarizeSpike(run.rows) };
}

const ms = (value: number) => `${Math.round(value)} ms`;
const mb = (kb: number) => `${Math.round(kb / 1024)} MB`;

/** The report as text lines for the dev screen (Romanian labels, numbers as measured). */
export function formatSpikeReport({
  request,
  load,
  run,
  summary,
}: SpikeReport) {
  return [
    `${request.modelId} · ${request.numThreads} fire · vorbitor ${request.speakerId}`,
    `încărcare ${ms(load.loadMs)} · ${load.sampleRate} Hz · ${load.numSpeakers} vorbitori`,
    `RTF ${summary.rtf.toFixed(2)} (cel mai rău ${summary.worstRtf.toFixed(2)}) · ${summary.sentences} fraze`,
    `primul audio: rece ${ms(summary.coldFirstMs)} · median ${ms(summary.firstMedianMs)} · p90 ${ms(summary.firstP90Ms)} · max ${ms(summary.firstMaxMs)}`,
    `goluri (sinteză > fraza anterioară): ${summary.gaps}`,
    `memorie: PSS ${mb(run.pssKb)} · vârf RSS ${mb(run.peakRssKb)}`,
  ];
}
