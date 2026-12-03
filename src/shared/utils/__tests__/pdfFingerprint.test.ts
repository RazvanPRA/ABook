import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { createTimeSlicer } from '../timeSlicer';
import { FINGERPRINT_HEAD_BYTES, pdfFingerprint } from '../pdfFingerprint';

const ascii = (text: string) =>
  Uint8Array.from(text, char => char.charCodeAt(0));

describe('pdfFingerprint', () => {
  it('is the size and the SHA-256 of the head (FIPS 180-2 "abc" vector)', async () => {
    expect(await pdfFingerprint(3, ascii('abc'))).toBe(
      '3:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('differs when only the size differs', async () => {
    const head = ascii('%PDF-1.4');
    expect(await pdfFingerprint(100, head)).not.toBe(
      await pdfFingerprint(101, head),
    );
  });

  it('hashes 64 KB heads', async () => {
    expect(FINGERPRINT_HEAD_BYTES).toBe(65536);
    expect(await pdfFingerprint(1, new Uint8Array(0))).toMatch(
      /^1:[0-9a-f]{64}$/,
    );
  });
});

it('gives the same fingerprint when hashed in slices (books imported before M8 still match)', async () => {
  const head = Uint8Array.from({ length: 65536 }, (_, i) => (i * 31) % 256);
  const oneShot = `65536:${bytesToHex(sha256(head))}`;
  const pause = jest.fn(() => Promise.resolve());
  let time = 0;
  const slice = createTimeSlicer({
    budgetMs: 1,
    now: () => (time += 5),
    pause,
  });
  expect(await pdfFingerprint(65536, head, slice)).toBe(oneShot);
  expect(await pdfFingerprint(65536, head)).toBe(oneShot);
  expect(pause).toHaveBeenCalledTimes(8);
});
