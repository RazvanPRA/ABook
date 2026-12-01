import { useEffect } from 'react';
import { useRoute } from '@react-navigation/native';
import { stringParam } from '../routeParams';
import type { ProbeSpeech, SampleLanguage } from './useTtsProbe';

const numberParam = (params: object | undefined, key: string) => {
  const value = Number(stringParam(params, key) ?? Number.NaN);
  return Number.isFinite(value) ? value : undefined;
};

/**
 * `abook://dev/tts?run=<any>[&voice=<id>&rate=<r>&pitch=<p>&prepared=1]` speaks the sample without
 * tapping (phone scripts); `prepared` prepares it to disk first. A new `run` value speaks it again.
 */
export function useTtsLink({
  speak,
  prepare,
}: {
  speak: (language: SampleLanguage, speech?: ProbeSpeech) => void;
  prepare: (speech: ProbeSpeech) => void;
}) {
  const { params } = useRoute();
  const run = stringParam(params, 'run');
  const voiceId = stringParam(params, 'voice');
  const rate = numberParam(params, 'rate');
  const pitch = numberParam(params, 'pitch');
  const prepared = stringParam(params, 'prepared') !== null;
  useEffect(() => {
    if (run === null) {
      return;
    }
    if (prepared) {
      prepare({ voiceId, rate, pitch });
    } else {
      speak('en-US', { voiceId, rate, pitch });
    }
  }, [run, voiceId, rate, pitch, prepared, speak, prepare]);
}
