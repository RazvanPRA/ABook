import type { Entries } from '../KeyValueStore';
import { isMetaKey } from '../keys';
import { parseObject } from './parseObject';

/**
 * Gives every stored meta that lacks `field` a `null` one. Values that aren't JSON objects are left
 * for the meta schema to reject. Pure and idempotent, as migrations must be.
 */
export function addNullMetaField(
  entries: Readonly<Entries>,
  field: string,
): Entries {
  const next: Entries = { ...entries };
  for (const [key, raw] of Object.entries(entries)) {
    const meta = isMetaKey(key) ? parseObject(raw) : null;
    if (meta && !(field in meta)) {
      next[key] = JSON.stringify({ ...meta, [field]: null });
    }
  }
  return next;
}
