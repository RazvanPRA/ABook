import * as RNFS from '@dr.pogodin/react-native-fs';
import type { BookId } from '@/shared/domain';
import {
  BOOKS_DIR_NAME,
  PDF_EXTENSION,
  assertByteRange,
  type FileStore,
} from './FileStore';
import { createReactNativeFsText } from './reactNativeFsText';
import { TEXT_CHUNK } from './textChunks';

/** The part of `@dr.pogodin/react-native-fs` the adapter uses; injectable for tests. */
export type FsApi = Pick<
  typeof RNFS,
  | 'CachesDirectoryPath'
  | 'appendFile'
  | 'DocumentDirectoryPath'
  | 'copyFile'
  | 'exists'
  | 'mkdir'
  | 'read'
  | 'readdir'
  | 'stat'
  | 'unlink'
  | 'writeFile'
>;

/**
 * `FileStore` over `@dr.pogodin/react-native-fs`, rooted in the app's document directory. Text
 * moves in pieces of `textChunk` (`createReactNativeFsText`).
 */
export const createReactNativeFsFileStore = (
  fs: FsApi = RNFS,
  textChunk: number = TEXT_CHUNK,
): FileStore => {
  const booksDir = `${fs.DocumentDirectoryPath}/${BOOKS_DIR_NAME}`;
  return {
    booksDir: () => booksDir,
    bookPdfPath: (id: BookId) => `${booksDir}/${id}${PDF_EXTENSION}`,
    ensureDir: path => fs.mkdir(path),
    copy: (from, to) => fs.copyFile(from, to),
    exists: path => fs.exists(path),
    async size(path) {
      return (await fs.exists(path)) ? (await fs.stat(path)).size : null;
    },
    async list(dir) {
      return (await fs.exists(dir)) ? fs.readdir(dir) : [];
    },
    async remove(path) {
      // unlink rejects on a missing path; removal is idempotent by contract
      if (await fs.exists(path)) {
        await fs.unlink(path);
      }
    },
    async readBase64(path, offset, length) {
      assertByteRange(offset, length);
      // stat rejects on a missing file; the size cuts the range at the end of the file
      const { size } = await fs.stat(path);
      const available = Math.min(length, size - offset);
      return available > 0 ? fs.read(path, available, offset, 'base64') : '';
    },
    cacheDir: () => fs.CachesDirectoryPath,
    ...createReactNativeFsText(fs, textChunk),
  };
};
