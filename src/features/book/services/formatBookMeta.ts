import type { BookMeta } from '@/shared/domain';
import { formatBytes, type ByteUnits } from '@/shared/utils';

/** The translated words the metadata chips are made of. */
export interface BookMetaWords {
  readonly pages: (count: number) => string;
  readonly bytes: ByteUnits;
  /** Of the voice: the same for every book. */
  readonly language: string;
  readonly offline: string;
  /** In place of the size, once the PDF was deleted (or for a restored book). */
  readonly noPdf: string;
}

export type BookMetaFacts = Pick<BookMeta, 'pageCount' | 'fileSizeBytes'> & {
  /** The app's copy of the PDF is on the device (`BookContent.hasPdf`). */
  readonly hasPdf: boolean;
};

/** The chips under the title: pages (once known), size or "Fără PDF", voice language, "Offline". */
export function formatBookMeta(
  book: BookMetaFacts,
  words: BookMetaWords,
): string[] {
  return [
    ...(book.pageCount > 0 ? [words.pages(book.pageCount)] : []),
    book.hasPdf ? formatBytes(book.fileSizeBytes, words.bytes) : words.noPdf,
    words.language,
    words.offline,
  ];
}
