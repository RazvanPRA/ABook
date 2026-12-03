import { preparedAhead, type PrepareProgress } from '@/services/tts';
import type { ChapterChunk } from '@/shared/domain';
import { nextChapter } from '../position';
import { leadNeededMs, mayPlay, type PreparedState } from '../preparationLead';
import { currentChunk, update } from './core';
import type { PreparationJob, Preparing, SessionCore } from './types';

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

/** The sentences of the chapter after the current one, if it is in memory. */
function nextChapterText(core: SessionCore): readonly string[] {
  const { book, cache } = core;
  const { position } = core.snapshot;
  const next =
    book && position ? nextChapter(book.toc, position.chapter) : null;
  return next ? (cache?.peek(next.index)?.sentences ?? []) : [];
}

/**
 * Prepares from the current sentence to the chapter's end, then the next chapter if in memory;
 * with `nextOnly`, the next chapter alone, while the bridge voice reads this one.
 */
export function requestPreparation(
  core: SessionCore,
  chunk: ChapterChunk,
  nextOnly = false,
): void {
  const { book } = core;
  const { position } = core.snapshot;
  if (book === null || position === null) {
    return;
  }
  const rest = nextOnly ? [] : chunk.sentences.slice(position.sentence);
  const following = nextChapterText(core);
  const texts = [...rest, ...following];
  core.preparation = {
    texts,
    inChapter: nextOnly ? following.length : rest.length,
    progress: shifted(core.preparation, texts),
  };
  core.ports.engine.prepare({
    bookId: book.id,
    voiceId: core.voiceId ?? null,
    texts,
  });
}

/**
 * Every prepared sentence was removed (Settings, M7 step 5): what this play counted as ready is
 * gone. The progress is forgotten and the same sentences are asked for again, so the engine
 * reports from zero; the next sentence waits for enough lead, or the bridge voice reads.
 */
export function restartPreparation(core: SessionCore): void {
  const job = core.preparation;
  const chunk = currentChunk(core);
  if (job === null || chunk === null) {
    return;
  }
  job.progress = null;
  requestPreparation(core, chunk, core.bridgedChapter !== null);
}

/** Stops preparing, if this play did. */
export function stopPreparation(core: SessionCore): void {
  const { book, preparation } = core;
  core.preparation = null;
  core.awaitingPreparation = false;
  core.bridgedChapter = null;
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
 * The current sentence may be spoken by the play's voice. A sentence that can't be prepared is let
 * through: speaking it tells what is wrong.
 */
export function mayGoOn(core: SessionCore, chained: boolean): boolean {
  const job = core.preparation;
  if (job === null || job.progress?.error) {
    return true;
  }
  return mayPlay(stateOf(job), { rate: core.ports.settings().rate, chained });
}

/** How much is prepared of what is needed, in listening minutes at the current speed. */
export function preparingOf(core: SessionCore): Preparing | null {
  const job = core.preparation;
  if (job === null || job.texts.length === 0) {
    return null;
  }
  const state = stateOf(job);
  const { rate } = core.ports.settings();
  return {
    readyMs: state.readyMs / rate,
    neededMs: Math.max(leadNeededMs(state, rate), 1) / rate,
    bridged: core.bridgedChapter !== null,
  };
}

/** The session waits in `loading` and tells how much is prepared; always `false`. */
export function waitForPreparation(core: SessionCore): false {
  core.awaitingPreparation = true;
  update(core, { status: 'loading', preparing: preparingOf(core) });
  return false;
}

const isOfThisPlay = (core: SessionCore, progress: PrepareProgress) =>
  !progress.whole &&
  progress.bookId === core.book?.id &&
  progress.voiceId === core.voiceId;

/** A progress of this play's preparation; `true` when a waiting play may go on. */
export function noteProgress(
  core: SessionCore,
  progress: PrepareProgress,
): boolean {
  const job = core.preparation;
  if (job === null || !isOfThisPlay(core, progress)) {
    return false;
  }
  job.progress = progress;
  if (core.bridgedChapter !== null) {
    // Paused, the preparation goes on but isn't shown: `preparing` would turn the button to pause
    // (`isPlayOn`), and pressing it would pause a paused play (M7 step 9)
    if (core.wantsPlay) {
      update(core, { preparing: preparingOf(core) });
    }
    return false;
  }
  if (!core.awaitingPreparation || !core.wantsPlay) {
    return false;
  }
  // With a bridge voice the play only waited for this first progress
  if (mayGoOn(core, false) || core.bridgeVoiceId !== null) {
    core.awaitingPreparation = false;
    return true;
  }
  return waitForPreparation(core);
}
