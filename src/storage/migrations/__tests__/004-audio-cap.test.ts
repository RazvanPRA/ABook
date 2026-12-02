import { DEFAULT_SETTINGS, settingsSchema, type BookId } from '@/shared/domain';
import { BOOK_IDS } from '@/shared/domain/__fixtures__/books';
import { bookKey, rootKey } from '../../keys';
import { InMemoryKeyValueStore } from '../../testing';
import { audioCapMigration } from '../004-audio-cap';
import { CURRENT_SCHEMA_VERSION, MIGRATIONS, runMigrations } from '..';

const SETTINGS = rootKey('settings');

/** Settings as schema 3 stored them: no `audioCapMb`. */
const v3Settings = () => {
  const settings: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  delete settings.audioCapMb;
  return JSON.stringify({ ...settings, fontScale: 2 });
};

describe('004-audio-cap', () => {
  it('is version 4, registered after 003', () => {
    expect(audioCapMigration.version).toBe(4);
    expect(MIGRATIONS[3]).toBe(audioCapMigration);
    expect(CURRENT_SCHEMA_VERSION).toBeGreaterThanOrEqual(4);
  });

  it('gives schema-3 settings the 1 GB limit, valid for the new schema, keeping the rest', () => {
    const next = audioCapMigration.migrate({ [SETTINGS]: v3Settings() });
    const settings: unknown = JSON.parse(next[SETTINGS] ?? 'null');
    expect(settings).toMatchObject({ audioCapMb: 1024, fontScale: 2 });
    expect(settingsSchema.safeParse(settings).success).toBe(true);
  });

  it.each([
    [
      'a chosen limit',
      JSON.stringify({ ...DEFAULT_SETTINGS, audioCapMb: 4096 }),
    ],
    ['unreadable settings', 'not json'],
    ['settings that are not an object', '[1]'],
  ])('leaves %s untouched', (_name, raw) => {
    expect(audioCapMigration.migrate({ [SETTINGS]: raw })).toEqual({
      [SETTINGS]: raw,
    });
  });

  it('adds nothing when there are no settings, and leaves other keys alone', () => {
    const entries = { [bookKey(BOOK_IDS[0] as BookId, 'toc')]: '[]' };
    expect(audioCapMigration.migrate(entries)).toEqual(entries);
  });

  it('is idempotent', () => {
    const once = audioCapMigration.migrate({ [SETTINGS]: v3Settings() });
    expect(audioCapMigration.migrate(once)).toEqual(once);
  });

  it('migrates stored schema-3 settings through the runner', async () => {
    const kv = new InMemoryKeyValueStore({
      [SETTINGS]: v3Settings(),
      [rootKey('schemaVersion')]: '3',
    });
    await runMigrations(kv, MIGRATIONS);
    const stored = kv.snapshot();
    expect(stored[rootKey('schemaVersion')]).toBe(
      String(CURRENT_SCHEMA_VERSION),
    );
    expect(JSON.parse(stored[SETTINGS] ?? '{}')).toMatchObject({
      audioCapMb: 1024,
    });
  });
});
