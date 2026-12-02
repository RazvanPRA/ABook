import type { Entries } from '../KeyValueStore';
import { isMetaKey } from '../keys';
import { parseObject } from './parseObject';

/**
 * Drops `field` from every stored meta that has it. Values that aren't JSON objects are left for
 * the meta schema to reject. Pure and idempotent, as migrations must be.
 */
export function removeMetaField(
  entries: Readonly<Entries>,
  field: string,
): Entries {
  const next: Entries = { ...entries };
  for (const [key, raw] of Object.entries(entries)) {
    const meta = isMetaKey(key) ? parseObject(raw) : null;
    if (meta && field in meta) {
      const rest = { ...meta };
      delete rest[field];
      next[key] = JSON.stringify(rest);
    }
  }
  return next;
}
