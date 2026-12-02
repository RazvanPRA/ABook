import type { Chapter } from '@/shared/domain';
import { chapterAudio } from './chapterAudio';

/** How much of a kept book plays from disk (M9 decision 10). */
export interface ReadyChapters {
  /** Chapters fully on disk, in a row from the first. */
  readonly ready: number;
  readonly total: number;
  /** Chapters needed before it is "Gata de ascultat": the setting, or every chapter of a short book. */
  readonly needed: number;
  readonly listenable: boolean;
}

/** From the sentences on disk in a row (`PrepareProgress.inRow`) and the chapters' sentence counts. */
export function readyChapters(
  inRow: number,
  toc: readonly Pick<Chapter, 'sentenceCount'>[],
  threshold: number,
): ReadyChapters {
  const chapters = chapterAudio(inRow, toc, { type: 'idle' });
  const notReady = chapters.findIndex(chapter => chapter.type !== 'ready');
  const total = toc.length;
  const ready = notReady < 0 ? total : notReady;
  const needed = Math.min(threshold, total);
  return { ready, total, needed, listenable: total > 0 && ready >= needed };
}
