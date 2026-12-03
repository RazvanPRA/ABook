import type { ChapterChunk, ChapterIndex } from '@/shared/domain';
import type { Position, Toc } from '../model/types';
import { nextPosition } from './position';

/** How many sentences after the current one a neural voice prepares (M6; k = 3, from the spike). */
export const SENTENCES_AHEAD = 3;

export interface AheadOf {
  readonly toc: Toc;
  /** The sentence being spoken. */
  readonly from: Position;
  /** A chapter's text if it is in memory; nothing is read for this. */
  peek(chapter: ChapterIndex): ChapterChunk | null;
}

/** The texts of the sentences after `from`, across chapters, as far as the chapters in memory go. */
export function sentencesAhead(
  { toc, from, peek }: AheadOf,
  count = SENTENCES_AHEAD,
): string[] {
  const texts: string[] = [];
  let at = nextPosition(toc, from);
  while (at !== null && texts.length < count) {
    const text = peek(at.chapter)?.sentences[at.sentence];
    if (text === undefined) {
      break;
    }
    texts.push(text);
    at = nextPosition(toc, at);
  }
  return texts;
}
