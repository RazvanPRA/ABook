import type { StorageUsage } from '@/repositories';
import type { TtsStorageInfo } from '@/services/tts';
import type { SegmentTone } from '@/shared/ui';

/** The storage section's four parts, in the order of the bar and the legend. */
export const STORAGE_PARTS = ['pdf', 'text', 'audio', 'models'] as const;
export type StoragePart = (typeof STORAGE_PARTS)[number];

export const PART_TONES: Readonly<Record<StoragePart, SegmentTone>> = {
  pdf: 'info',
  text: 'accent',
  audio: 'success',
  models: 'muted',
};

/** Bytes per part, plus what the later steps need (the cap, per-book usage). */
export interface StorageSummary {
  readonly bytes: Readonly<Record<StoragePart, number>>;
  readonly audioCapBytes: number;
  readonly books: StorageUsage['books'];
}

/** Adds the books' PDFs and texts with the rest; `voices` is `null` when native couldn't tell. */
export function summarizeStorage(
  usage: StorageUsage,
  voices: TtsStorageInfo | null,
): StorageSummary {
  const sum = (pick: (book: StorageUsage['books'][number]) => number) =>
    usage.books.reduce((total, book) => total + pick(book), 0);
  return {
    bytes: {
      pdf: sum(book => book.pdfBytes ?? 0),
      text: sum(book => book.textBytes) + usage.otherBytes,
      audio: voices?.audioBytes ?? 0,
      models: voices?.modelBytes ?? 0,
    },
    audioCapBytes: voices?.audioCapBytes ?? 0,
    books: usage.books,
  };
}
