import { formatSpikeReport, runSpike } from '../runSpike';
import type { SpikeRow, SpikeSynth } from '../spikeSynth';
import { summarizeSpike } from '../summarizeSpike';

const row = (
  synthMs: number,
  audioMs: number,
  firstMs = synthMs,
): SpikeRow => ({
  chars: 40,
  synthMs,
  firstMs,
  audioMs,
});

describe('summarizeSpike', () => {
  it('leaves the cold first sentence out of the RTF and the first-audio stats', () => {
    const summary = summarizeSpike([
      row(4000, 1000),
      row(500, 2000),
      row(300, 1000),
      row(1200, 2000),
    ]);
    expect(summary.sentences).toBe(4);
    expect(summary.coldFirstMs).toBe(4000);
    expect(summary.rtf).toBeCloseTo(2000 / 5000);
    expect(summary.worstRtf).toBeCloseTo(0.6);
    expect(summary.firstMedianMs).toBe(500);
    expect(summary.firstP90Ms).toBe(1200);
    expect(summary.firstMaxMs).toBe(1200);
  });

  it('counts a gap when a sentence takes longer to make than the previous one plays', () => {
    const summary = summarizeSpike([
      row(100, 1000),
      row(1500, 3000), // longer than the 1000 ms before it
      row(2900, 1000), // shorter than the 3000 ms before it
      row(1001, 1000), // longer than the 1000 ms before it
    ]);
    expect(summary.gaps).toBe(2);
  });

  it('reports zeros for an empty run and for silent audio', () => {
    expect(summarizeSpike([])).toEqual({
      sentences: 0,
      rtf: 0,
      coldFirstMs: 0,
      firstMedianMs: 0,
      firstP90Ms: 0,
      firstMaxMs: 0,
      gaps: 0,
      worstRtf: 0,
    });
    const silent = summarizeSpike([row(10, 0), row(10, 0)]);
    expect(silent.rtf).toBe(0);
    expect(silent.worstRtf).toBe(0);
  });
});

describe('runSpike', () => {
  const synth: SpikeSynth = {
    listModels: jest.fn(),
    load: jest.fn(async () => ({
      loadMs: 812.4,
      sampleRate: 24000,
      numSpeakers: 53,
      pssKb: 300 * 1024,
      peakRssKb: 420 * 1024,
    })),
    synthesize: jest.fn(async () => ({
      rows: [row(900, 1000), row(500, 2000)],
      pssKb: 310 * 1024,
      peakRssKb: 450 * 1024,
    })),
    play: jest.fn(),
    stop: jest.fn(),
    unload: jest.fn(),
  };

  it('loads with the thread count, synthesizes the sentences and formats the report', async () => {
    const report = await runSpike(synth, {
      modelId: 'kokoro-v1_0-int8',
      numThreads: 2,
      speakerId: 3,
      sentences: ['One two three.', 'Four five six.'],
    });
    expect(synth.load).toHaveBeenCalledWith('kokoro-v1_0-int8', 2);
    expect(synth.synthesize).toHaveBeenCalledWith(
      ['One two three.', 'Four five six.'],
      3,
    );
    expect(report.summary.rtf).toBeCloseTo(0.25);
    expect(formatSpikeReport(report)).toEqual([
      'kokoro-v1_0-int8 · 2 fire · vorbitor 3',
      'încărcare 812 ms · 24000 Hz · 53 vorbitori',
      'RTF 0.25 (cel mai rău 0.25) · 2 fraze',
      'primul audio: rece 900 ms · median 500 ms · p90 500 ms · max 500 ms',
      'goluri (sinteză > fraza anterioară): 0',
      'memorie: PSS 310 MB · vârf RSS 450 MB',
    ]);
  });
});
