import type { Chapter } from '@/shared/domain';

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
  let ready = 0;
  let sentences = 0;
  for (const chapter of toc) {
    sentences += chapter.sentenceCount;
    if (sentences > inRow) {
      break;
    }
    ready += 1;
  }
  const total = toc.length;
  const needed = Math.min(threshold, total);
  return { ready, total, needed, listenable: total > 0 && ready >= needed };
}
