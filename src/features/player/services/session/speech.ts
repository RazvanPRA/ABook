import {
  bridgeVoiceOf,
  pickVoice,
  type TtsError,
  type Voice,
} from '@/services/tts';
import type { ChapterChunk } from '@/shared/domain';
import { nextChapter } from '../position';
import { sentencesAhead } from '../sentencesAhead';
import { currentChunk, newToken, report, silence, update } from './core';
import { fallBack, noteWait, systemVoices } from './fallback';
import { preparedToSpeak } from './bridge';
import { preparesAhead } from './preparation';
import type { SessionCore, SessionError } from './types';

/** How far into a chapter the next one is read ahead. */
const PREFETCH_AT = 0.8;

type OnSentenceDone = (core: SessionCore) => void;

interface Attempt {
  readonly token: number;
  /** A failed first attempt is tried once more. */
  readonly first: boolean;
  /** Its wait counts towards falling behind (`noteWait`). */
  readonly counted: boolean;
  readonly onDone: OnSentenceDone;
}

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
async function ensureVoice(core: SessionCore, token: number): Promise<boolean> {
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

function prefetchNext(core: SessionCore, chunk: ChapterChunk): void {
  const { position } = core.snapshot;
  if (
    position === null ||
    core.book === null ||
    // A voice prepared ahead needs the next chapter from the start
    ((position.sentence + 1) / chunk.sentences.length < PREFETCH_AT &&
      !preparesAhead(core))
  ) {
    return;
  }
  const next = nextChapter(core.book.toc, position.chapter);
  if (next !== null) {
    core.cache?.prefetch(next.index);
  }
}

/** The voice of the current sentence: the play's, or the one reading while it is prepared. */
const speakingVoice = (core: SessionCore): string | null =>
  (core.bridgedChapter !== null ? core.bridgeVoiceId : core.voiceId) ?? null;

/** Lets a neural voice prepare the next sentences while this one plays; replaces the last window. */
function prepareAhead(core: SessionCore): void {
  const { position } = core.snapshot;
  const { book, cache } = core;
  if (position === null || book === null || cache === null) {
    return;
  }
  core.ports.engine.prefetch({
    voiceId: speakingVoice(core),
    texts: sentencesAhead({
      toc: book.toc,
      from: position,
      peek: chapter => cache.peek(chapter),
    }),
  });
}

/**
 * A broken model gives way: the bridge voice's to waiting, the play's to the system voice. Anything
 * else is tried once more, then told.
 */
function failed(
  core: SessionCore,
  { text, attempt, error }: { text: string; attempt: Attempt; error: TtsError },
): void {
  if (error.code === 'model' && core.bridgedChapter !== null) {
    core.bridgeVoiceId = null;
    core.bridgedChapter = null;
    startSpeaking(core, attempt.onDone).catch(() => fail(core, 'speech'));
  } else if (error.code === 'model' && fallBack(core, 'model')) {
    startSpeaking(core, attempt.onDone).catch(() => fail(core, 'speech'));
  } else if (attempt.first) {
    speakSentence(core, text, { ...attempt, first: false });
  } else {
    fail(core, error.code === 'language' ? 'voice' : 'speech');
  }
}

/** Speaks one sentence; a failure is tried once more before it is reported. */
function speakSentence(
  core: SessionCore,
  text: string,
  attempt: Attempt,
): void {
  const { token, counted, onDone } = attempt;
  const { rate, pitch } = core.ports.settings();
  let startedAt = core.ports.now();
  const guarded =
    <Args extends unknown[]>(run: (...args: Args) => void) =>
    (...args: Args) => {
      if (token === core.token) {
        run(...args);
      }
    };
  core.ports.engine.speak(text, {
    voiceId: speakingVoice(core),
    language: core.book?.language ?? '',
    bookId: core.book?.id ?? null,
    rate,
    pitch,
    onStart: guarded(({ waitedMs }: { waitedMs: number }) => {
      startedAt = core.ports.now();
      noteWait(core, { waitedMs, counted });
    }),
    onDone: guarded(() => {
      const milliseconds = core.ports.now() - startedAt;
      core.meter.record({ characters: text.length, milliseconds, rate });
      core.chained = true;
      onDone(core);
    }),
    onError: guarded((error: TtsError) => {
      failed(core, { text, attempt, error });
    }),
  });
}

/** Reads the current sentence aloud; its chapter must be loaded. */
export async function startSpeaking(
  core: SessionCore,
  onDone: OnSentenceDone,
): Promise<void> {
  const token = newToken(core);
  const counted = core.chained;
  core.chained = false;
  core.restoring = false;
  update(core, {
    status: 'playing',
    error: null,
    waiting: false,
    incomplete: false,
    preparing: null,
  });
  // Synchronous once the voice is known, so quick taps don't interleave
  if (core.voiceId === undefined && !(await ensureVoice(core, token))) {
    return;
  }
  if (token !== core.token) {
    return;
  }
  const chunk = currentChunk(core);
  const text = chunk?.sentences[core.snapshot.position?.sentence ?? -1];
  if (chunk === null || text === undefined) {
    fail(core, 'text');
    return;
  }
  if (!preparedToSpeak(core, chunk, counted)) {
    prefetchNext(core, chunk);
    return;
  }
  report(core, 'soon');
  prefetchNext(core, chunk);
  speakSentence(core, text, { token, first: true, counted, onDone });
  prepareAhead(core);
}
