import {
  bookMetaSchema,
  DEFAULT_SETTINGS,
  settingsSchema,
  type BookId,
} from '@/shared/domain';
import { BOOK_IDS } from '@/shared/domain/__fixtures__/books';
import { rawMeta } from '@/shared/domain/__fixtures__/rawValues';
import { bookKey, rootKey } from '../../keys';
import { InMemoryKeyValueStore } from '../../testing';
import { keepAudioMigration } from '../005-keep-audio';
import { CURRENT_SCHEMA_VERSION, MIGRATIONS, runMigrations } from '..';

const SETTINGS = rootKey('settings');
const ID = BOOK_IDS[0] as BookId;
const META = bookKey(ID, 'meta');

/** A meta as schema 4 stored it: no `keepAudio`. */
const v4Meta = () => {
  const meta: Record<string, unknown> = rawMeta({ id: ID, title: 'Carte' });
  delete meta.keepAudio;
  return JSON.stringify(meta);
};

/** Settings as schema 4 stored them: no `readyChapters`. */
const v4Settings = () => {
  const settings: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  delete settings.readyChapters;
  return JSON.stringify({ ...settings, audioCapMb: 2048 });
};

const parsed = (raw: string | undefined): unknown => JSON.parse(raw ?? 'null');

describe('005-keep-audio', () => {
  it('is version 5, registered after 004', () => {
    expect(keepAudioMigration.version).toBe(5);
    expect(MIGRATIONS[4]).toBe(keepAudioMigration);
    expect(CURRENT_SCHEMA_VERSION).toBeGreaterThanOrEqual(5);
  });

  it('turns the option off for every book and sets 2 chapters, valid for the new schemas', () => {
    const next = keepAudioMigration.migrate({
      [META]: v4Meta(),
      [SETTINGS]: v4Settings(),
    });
    const meta = parsed(next[META]);
    const settings = parsed(next[SETTINGS]);
    expect(meta).toMatchObject({ keepAudio: false, title: 'Carte' });
    expect(settings).toMatchObject({ readyChapters: 2, audioCapMb: 2048 });
    expect(bookMetaSchema.safeParse(meta).success).toBe(true);
    expect(settingsSchema.safeParse(settings).success).toBe(true);
  });

  it('leaves a book that keeps its audio, and chosen chapters, as they are', () => {
    const entries = {
      [META]: JSON.stringify(rawMeta({ id: ID, keepAudio: true })),
      [SETTINGS]: JSON.stringify({ ...DEFAULT_SETTINGS, readyChapters: 5 }),
    };
    expect(keepAudioMigration.migrate(entries)).toEqual(entries);
  });

  it('is idempotent', () => {
    const once = keepAudioMigration.migrate({
      [META]: v4Meta(),
      [SETTINGS]: v4Settings(),
    });
    expect(keepAudioMigration.migrate(once)).toEqual(once);
  });

  it('migrates stored schema-4 values through the runner, up to 5', async () => {
    const kv = new InMemoryKeyValueStore({
      [META]: v4Meta(),
      [SETTINGS]: v4Settings(),
      [rootKey('schemaVersion')]: '4',
    });
    await runMigrations(kv, MIGRATIONS.slice(0, 5));
    const stored = kv.snapshot();
    expect(stored[rootKey('schemaVersion')]).toBe('5');
    expect(parsed(stored[META])).toMatchObject({ keepAudio: false });
    expect(parsed(stored[SETTINGS])).toMatchObject({ readyChapters: 2 });
  });
});
