import type { ZodType } from 'zod';
import { backupKey } from './backupKey';

/** The value as its schema reads it; `undefined` when it isn't JSON or doesn't pass. */
export function parsed<T>(
  raw: string | undefined,
  schema: ZodType<T>,
): T | undefined {
  if (raw === undefined) {
    return undefined;
  }
  try {
    const result = schema.safeParse(JSON.parse(raw));
    return result.success ? result.data : undefined;
  } catch {
    return undefined;
  }
}

/**
 * A key the app writes, with a value its schema reads. The costly part of checking a backup (every
 * chapter chunk is parsed), so callers slice it (M8 step 5).
 */
export function isValidEntry(key: string, raw: string): boolean {
  const kind = backupKey(key);
  return kind !== null && parsed(raw, kind.schema) !== undefined;
}
