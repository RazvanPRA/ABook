import type { BookId } from '@/shared/domain';
import { utf8ByteLength } from '@/shared/utils';
import { bookIdFromKey, type FileStore, type KeyValueStore } from '@/storage';
import type { BookUsage, StorageRepository } from './StorageRepository';

/** UTF-8 bytes of the keys and their values; a missing value counts nothing. */
async function entryBytes(
  kv: KeyValueStore,
  keys: readonly string[],
): Promise<number> {
  if (keys.length === 0) {
    return 0;
  }
  const values = await kv.getMany(keys);
  return Object.entries(values).reduce(
    (sum, [key, value]) =>
      value === null ? sum : sum + utf8ByteLength(key) + utf8ByteLength(value),
    0,
  );
}

/** Keys grouped by the book they belong to; root keys and foreign ids go under `null`. */
function keysByBook(keys: readonly string[]): Map<BookId | null, string[]> {
  const groups = new Map<BookId | null, string[]>();
  for (const key of keys) {
    const id = bookIdFromKey(key);
    groups.set(id, [...(groups.get(id) ?? []), key]);
  }
  return groups;
}

/** `StorageRepository` over the key-value store and the PDF files. */
export const createLocalStorageRepository = ({
  kv,
  files,
}: {
  kv: KeyValueStore;
  files: FileStore;
}): StorageRepository => ({
  async readUsage(order) {
    const groups = keysByBook(await kv.getAllKeys());
    const books: BookUsage[] = [];
    for (const id of order) {
      books.push({
        id,
        pdfBytes: await files.size(files.bookPdfPath(id)),
        textBytes: await entryBytes(kv, groups.get(id) ?? []),
      });
      groups.delete(id);
    }
    let otherBytes = 0;
    for (const keys of groups.values()) {
      otherBytes += await entryBytes(kv, keys);
    }
    return { books, otherBytes };
  },

  removePdf: id => files.remove(files.bookPdfPath(id)),
});
