import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { noSlice, type TimeSlice } from './timeSlicer';

/** How much of the file the fingerprint hashes (PROMPT §5: the first 64 KB). */
export const FINGERPRINT_HEAD_BYTES = 64 * 1024;

/** The hash takes the head in pieces this big, so it can let the UI in between (M8 step 6). */
const HASH_PIECE_BYTES = 8 * 1024;

/**
 * Identifies a PDF for the duplicate check without reading it whole: its size and the SHA-256 of
 * its first 64 KB (`head`), as `<size>:<hex>`. The SHA-256 runs in JS, ~150 ms in one block with
 * the copy on a Pixel 8 Pro: `slice` splits it, and the fingerprint stays the same.
 */
export async function pdfFingerprint(
  sizeBytes: number,
  head: Uint8Array,
  slice: TimeSlice = noSlice,
): Promise<string> {
  const hash = sha256.create();
  for (let offset = 0; offset < head.length; offset += HASH_PIECE_BYTES) {
    hash.update(head.subarray(offset, offset + HASH_PIECE_BYTES));
    await slice();
  }
  return `${sizeBytes}:${bytesToHex(hash.digest())}`;
}
