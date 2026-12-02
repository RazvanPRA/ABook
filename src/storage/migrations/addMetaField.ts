import type { Entries } from '../KeyValueStore';
import { isMetaKey } from '../keys';
import { parseObject } from './parseObject';

/**
 * Gives every stored meta that lacks `field` the given `value`. Values that aren't JSON objects are
 * left for the meta schema to reject. Pure and idempotent, as migrations must be.
 */
export function addMetaField(
  entries: Readonly<Entries>,
  field: string,
  value: unknown,
): Entries {
  const next: Entries = { ...entries };
  for (const [key, raw] of Object.entries(entries)) {
    const meta = isMetaKey(key) ? parseObject(raw) : null;
    if (meta && !(field in meta)) {
      next[key] = JSON.stringify({ ...meta, [field]: value });
    }
  }
  return next;
}

/** `addMetaField` with `null`. */
export const addNullMetaField = (entries: Readonly<Entries>, field: string) =>
  addMetaField(entries, field, null);
