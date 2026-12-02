/** Text moves to and from files in pieces of this size (characters / bytes), M8 step 5. */
export const TEXT_CHUNK = 256 * 1024;

const isHighSurrogate = (code: number) => code >= 0xd800 && code <= 0xdbff;

/**
 * Where the piece of `text` starting at `from` ends: `from + size`, one earlier when that would
 * split a surrogate pair (an emoji written as two halves would become two invalid characters).
 */
export function textCut(text: string, from: number, size: number): number {
  const to = Math.min(from + size, text.length);
  return to < text.length &&
    to - 1 > from &&
    isHighSurrogate(text.charCodeAt(to - 1))
    ? to - 1
    : to;
}

/** How many bytes a UTF-8 sequence starting with `lead` has; 0 for a continuation byte. */
function sequenceLength(lead: number): number {
  if (lead < 0x80) {
    return 1;
  }
  if (lead < 0xc0) {
    return 0; // 10xxxxxx
  }
  if (lead < 0xe0) {
    return 2; // 110xxxxx
  }
  return lead < 0xf0 ? 3 : 4; // 1110xxxx, 11110xxx
}

/**
 * The bytes at the end of `tail` (the last bytes before a cut) that start a UTF-8 character the cut
 * would split; 0 when the cut falls between characters. Three bytes are enough to tell.
 */
export function incompleteTail(tail: Uint8Array): number {
  for (let back = 1; back <= Math.min(3, tail.length); back += 1) {
    const length = sequenceLength(tail[tail.length - back] ?? 0);
    if (length > 0) {
      return length > back ? back : 0;
    }
  }
  return 0;
}
