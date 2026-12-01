import type { Entries } from '../KeyValueStore';
import { rootKey } from '../keys';
import { parseObject } from './parseObject';

/**
 * Gives the stored settings `field` = `value` when it lacks it. Missing settings, and a value that
 * isn't a JSON object, are left for the settings reader (defaults). Pure and idempotent.
 */
export function addSettingsField(
  entries: Readonly<Entries>,
  field: string,
  value: unknown,
): Entries {
  const key = rootKey('settings');
  const raw = entries[key];
  const settings = raw === undefined ? null : parseObject(raw);
  if (settings === null || field in settings) {
    return { ...entries };
  }
  return { ...entries, [key]: JSON.stringify({ ...settings, [field]: value }) };
}
