import { useEffect } from 'react';
import { useRoute } from '@react-navigation/native';
import { stringParam } from '../routeParams';
import type { ProbeSpeech, SampleLanguage } from './useTtsProbe';

const numberParam = (params: object | undefined, key: string) => {
  const value = Number(stringParam(params, key) ?? Number.NaN);
  return Number.isFinite(value) ? value : undefined;
};

/**
 * `abook://dev/tts?run=<any>[&voice=<id>&rate=<r>&pitch=<p>]` speaks the sample without tapping
 * (phone scripts); a new `run` value speaks it again.
 */
export function useTtsLink(
  speak: (language: SampleLanguage, speech?: ProbeSpeech) => void,
) {
  const { params } = useRoute();
  const run = stringParam(params, 'run');
  const voiceId = stringParam(params, 'voice');
  const rate = numberParam(params, 'rate');
  const pitch = numberParam(params, 'pitch');
  useEffect(() => {
    if (run !== null) {
      speak('en-US', { voiceId, rate, pitch });
    }
  }, [run, voiceId, rate, pitch, speak]);
}
