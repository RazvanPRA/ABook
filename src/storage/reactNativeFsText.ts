import type * as RNFS from '@dr.pogodin/react-native-fs';
import { base64ToBytes } from '@/shared/utils';
import type { FileStore } from './FileStore';
import { incompleteTail, textCut } from './textChunks';

/** The part of `@dr.pogodin/react-native-fs` that text needs. */
export type TextFsApi = Pick<
  typeof RNFS,
  'appendFile' | 'read' | 'stat' | 'writeFile'
>;

/**
 * UTF-8 text over RNFS in pieces of `chunk`: RNFS converts text in JS, and one 9 MB backup in a
 * single call blocked the JS thread for ~2 s on a Pixel 8 Pro (M8 step 5). Each piece is its own
 * native call, so the UI runs between them.
 */
export function createReactNativeFsText(
  fs: TextFsApi,
  chunk: number,
): Pick<FileStore, 'readText' | 'writeText'> {
  /** The end of the byte window from `from`, moved back so it doesn't split a character. */
  const windowEnd = async (path: string, from: number, size: number) => {
    const end = Math.min(from + chunk, size);
    if (end === size) {
      return end;
    }
    const tail = base64ToBytes(await fs.read(path, 3, end - 3, 'base64'));
    return end - incompleteTail(tail);
  };
  return {
    async writeText(path, text) {
      let from = 0;
      do {
        const to = textCut(text, from, chunk);
        const piece = text.slice(from, to);
        await (from === 0
          ? fs.writeFile(path, piece, 'utf8')
          : fs.appendFile(path, piece, 'utf8'));
        from = to;
      } while (from < text.length);
    },
    async readText(path) {
      // stat rejects on a missing file
      const { size } = await fs.stat(path);
      const pieces: string[] = [];
      for (let from = 0; from < size;) {
        const end = await windowEnd(path, from, size);
        pieces.push(await fs.read(path, end - from, from, 'utf8'));
        from = end;
      }
      return pieces.join('');
    },
  };
}
