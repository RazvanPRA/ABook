import { preparedAhead, type PrepareProgress } from '@/services/tts';
import type { ChapterChunk } from '@/shared/domain';
import { nextChapter } from '../position';
import { leadNeededMs, mayPlay, type PreparedState } from '../preparationLead';
import { update } from './core';
import type { PreparationJob, SessionCore } from './types';

const charsOf = (texts: readonly string[]) =>
  texts.reduce((sum, text) => sum + text.length, 0);

/** The voice of this play is prepared ahead (Kokoro), not read live. */
export const preparesAhead = (core: SessionCore): boolean =>
  preparedAhead(core.voiceId ?? null);

/**
 * The last progress, moved to a job that starts `d` sentences later in the same texts (the next
 * sentence): the fresh progress of the new job follows within a moment. `null` elsewhere.
 */
function shifted(
  old: PreparationJob | null,
  texts: readonly string[],
): PrepareProgress | null {
  const progress = old?.progress ?? null;
  if (old === null || progress === null) {
    return null;
  }
  const d = old.texts.indexOf(texts[0] ?? '');
  if (d < 0 || d > progress.ready) {
    return null;
  }
  const readyChars = charsOf(old.texts.slice(0, progress.ready));
  const skippedMs =
    readyChars > 0
      ? (charsOf(old.texts.slice(0, d)) * progress.readyMs) / readyChars
      : 0;
  return {
    ...progress,
    ready: progress.ready - d,
    readyMs: Math.max(0, progress.readyMs - skippedMs),
  };
}

/** Prepares from the current sentence to the chapter's end, then the next chapter if in memory. */
export function requestPreparation(
  core: SessionCore,
  chunk: ChapterChunk,
): void {
  const { book, cache } = core;
  const { position } = core.snapshot;
  if (book === null || position === null) {
    return;
  }
  const rest = chunk.sentences.slice(position.sentence);
  const next = nextChapter(book.toc, position.chapter);
  const following = next ? (cache?.peek(next.index)?.sentences ?? []) : [];
  const texts = [...rest, ...following];
  core.preparation = {
    texts,
    inChapter: rest.length,
    progress: shifted(core.preparation, texts),
  };
  core.ports.engine.prepare({
    bookId: book.id,
    voiceId: core.voiceId ?? null,
    texts,
  });
}

/** Stops preparing, if this play did. */
export function stopPreparation(core: SessionCore): void {
  const { book, preparation } = core;
  core.preparation = null;
  core.awaitingPreparation = false;
  if (book !== null && preparation !== null) {
    core.ports.engine.prepare({ bookId: book.id, voiceId: null, texts: [] });
  }
}

function stateOf({
  texts,
  inChapter,
  progress,
}: PreparationJob): PreparedState {
  const ready = progress?.ready ?? 0;
  return {
    ready,
    readyMs: progress?.readyMs ?? 0,
    readyChars: charsOf(texts.slice(0, ready)),
    missingChars: charsOf(texts.slice(ready, inChapter)),
    rtf: progress?.rtf ?? 0,
  };
}

/**
 * Whether the current sentence may be spoken now. If not, the session waits in `loading` and
 * tells how much is prepared of what is needed, in minutes of listening at the current speed.
 * A sentence that can't be prepared is let through: speaking it tells what is wrong.
 */
export function readyToSpeak(core: SessionCore, chained: boolean): boolean {
  const job = core.preparation;
  if (job === null || job.progress?.error) {
    return true;
  }
  const state = stateOf(job);
  const { rate } = core.ports.settings();
  if (mayPlay(state, { rate, chained })) {
    core.awaitingPreparation = false;
    return true;
  }
  core.awaitingPreparation = true;
  update(core, {
    status: 'loading',
    preparing: {
      readyMs: state.readyMs / rate,
      neededMs: Math.max(leadNeededMs(state, rate), 1) / rate,
    },
  });
  return false;
}

/** A progress of this play's preparation; `true` when a waiting play may go on. */
export function noteProgress(
  core: SessionCore,
  progress: PrepareProgress,
): boolean {
  const job = core.preparation;
  if (
    job === null ||
    progress.whole ||
    progress.bookId !== core.book?.id ||
    progress.voiceId !== core.voiceId
  ) {
    return false;
  }
  job.progress = progress;
  return (
    core.awaitingPreparation && core.wantsPlay && readyToSpeak(core, false)
  );
}

/**
 * Before each sentence: a voice prepared ahead asks for what follows and may have to wait
 * (`false`); any other voice stops a preparation this play started.
 */
export function preparedToSpeak(
  core: SessionCore,
  chunk: ChapterChunk,
  chained: boolean,
): boolean {
  if (!preparesAhead(core)) {
    if (core.preparation !== null) {
      stopPreparation(core);
    }
    return true;
  }
  requestPreparation(core, chunk);
  return readyToSpeak(core, chained);
}
