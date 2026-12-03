import { bridgeVoiceOf, pickVoice, type Voice } from '@/services/tts';
import { silence, update } from './core';
import { systemVoices } from './fallback';
import type { SessionCore, SessionError } from './types';

export function fail(core: SessionCore, error: SessionError): void {
  silence(core);
  core.wantsPlay = false;
  core.pausedAt = null;
  update(core, { status: 'error', error, waiting: false });
}

/** The play's voice, and the bridge voice; only system voices after a fallback. */
function pickVoices(
  core: SessionCore,
  voices: readonly Voice[],
  language: string,
): void {
  const savedId = core.ports.settings().voiceId;
  const fallen = core.fallback !== null;
  const { voice, replaced } = fallen
    ? pickVoice(systemVoices(voices), { savedId: null, language })
    : pickVoice(voices, { savedId, language });
  core.voiceId = voice?.id;
  core.bridgeVoiceId = fallen ? null : bridgeVoiceOf(voices);
  core.pickedFor = savedId;
  update(core, { voiceReplaced: replaced && voice !== null });
}

/** Picks the voice of this play; `false` when there is none, which is told in the snapshot. */
export async function ensureVoice(
  core: SessionCore,
  token: number,
): Promise<boolean> {
  if (core.voiceId !== undefined || core.book === null) {
    return core.voiceId !== undefined;
  }
  const { language } = core.book;
  try {
    const voices = await core.ports.engine.listVoices();
    if (token !== core.token) {
      return false;
    }
    pickVoices(core, voices, language);
  } catch {
    if (token === core.token) {
      fail(core, 'speech');
    }
    return false;
  }
  if (core.voiceId === undefined) {
    fail(core, 'voice');
  }
  return core.voiceId !== undefined;
}
