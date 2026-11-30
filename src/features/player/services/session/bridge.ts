import type { ChapterChunk } from '@/shared/domain';
import { update } from './core';
import {
  mayGoOn,
  preparesAhead,
  preparingOf,
  requestPreparation,
  stopPreparation,
  waitForPreparation,
} from './preparation';
import type { SessionCore } from './types';

/**
 * Where the bridge voice isn't reading: the chosen voice may speak, the play waits (for enough to
 * be prepared, or for the first progress: the chapter may be prepared already), or the bridge
 * voice reads.
 */
function choose(
  core: SessionCore,
  chunk: ChapterChunk,
  chained: boolean,
): 'speak' | 'wait' | 'bridge' {
  // Coming from the bridge voice needs the whole lead, like a fresh start
  const fromBridge = core.bridgedChapter !== null;
  core.bridgedChapter = null;
  requestPreparation(core, chunk);
  if (mayGoOn(core, chained && !fromBridge)) {
    return 'speak';
  }
  return core.bridgeVoiceId === null || core.preparation?.progress === null
    ? 'wait'
    : 'bridge';
}

/**
 * Before each sentence. A voice prepared ahead (Kokoro) asks for what follows, then speaks if
 * enough is prepared. Otherwise the bridge voice (Piper, read live) reads to the chapter's end
 * while the next chapter is prepared, and the chosen voice takes over there if it can (M6 step
 * 10); without a bridge voice the play waits (`false`). Any other voice stops a preparation this
 * play started.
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
  const chapter = core.snapshot.position?.chapter ?? null;
  if (core.bridgedChapter !== chapter) {
    const choice = choose(core, chunk, chained);
    if (choice === 'wait') {
      return waitForPreparation(core);
    }
    if (choice === 'speak') {
      core.awaitingPreparation = false;
      return true;
    }
    core.bridgedChapter = chapter;
  }
  requestPreparation(core, chunk, true);
  core.awaitingPreparation = false;
  update(core, { preparing: preparingOf(core) });
  return true;
}
