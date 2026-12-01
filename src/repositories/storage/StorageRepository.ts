import type { BookId } from '@/shared/domain';

/** What one book keeps on the device, in bytes. */
export interface BookUsage {
  readonly id: BookId;
  /** Its PDF; `null` when there is none (deleted from Settings, or a restored book). */
  readonly pdfBytes: number | null;
  /** UTF-8 length of its `abk:book:{id}:*` keys and values (text, toc, progress, bookmarks). */
  readonly textBytes: number;
}

/** The app's data on the device, as Settings shows it (PROMPT §4). */
export interface StorageUsage {
  /** In the order asked for. */
  readonly books: readonly BookUsage[];
  /** Every other `abk:*` key with its value: settings, the order, keys of books not asked for. */
  readonly otherBytes: number;
}

/** The storage section's reads and clean-ups (M7 decision 13). */
export interface StorageRepository {
  /** Reads one book's keys at a time, never every value at once. */
  readUsage(order: readonly BookId[]): Promise<StorageUsage>;
  /**
   * Removes the book's PDF only: its keys (text, progress, bookmarks) stay, so it still plays
   * (M7 decision 5). A missing PDF is not an error.
   */
  removePdf(id: BookId): Promise<void>;
}
