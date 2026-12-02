import { bookMetaSchema, type BookId } from '@/shared/domain';
import { BOOK_IDS } from '@/shared/domain/__fixtures__/books';
import { rawMeta } from '@/shared/domain/__fixtures__/rawValues';
import { bookKey, rootKey } from '../../keys';
import { InMemoryKeyValueStore } from '../../testing';
import { autoAudioMigration } from '../006-auto-audio';
import { CURRENT_SCHEMA_VERSION, MIGRATIONS, runMigrations } from '..';

const ID = BOOK_IDS[0] as BookId;
const OTHER = BOOK_IDS[1] as BookId;
const META = bookKey(ID, 'meta');

/** A meta as schema 5 stored it, with the per-book option. */
const v5Meta = (keepAudio: boolean, id: BookId = ID) =>
  JSON.stringify(rawMeta({ id, title: 'Carte', keepAudio }));

const parsed = (raw: string | undefined): Record<string, unknown> =>
  JSON.parse(raw ?? 'null') as Record<string, unknown>;

describe('006-auto-audio', () => {
  it('is version 6, registered after 005', () => {
    expect(autoAudioMigration.version).toBe(6);
    expect(MIGRATIONS[5]).toBe(autoAudioMigration);
    expect(CURRENT_SCHEMA_VERSION).toBeGreaterThanOrEqual(6);
  });

  it('drops the option from every book, on or off, keeping the rest valid', () => {
    const otherMeta = bookKey(OTHER, 'meta');
    const next = autoAudioMigration.migrate({
      [META]: v5Meta(true),
      [otherMeta]: v5Meta(false, OTHER),
    });
    for (const key of [META, otherMeta]) {
      const meta = parsed(next[key]);
      expect('keepAudio' in meta).toBe(false);
      expect(meta).toMatchObject({ title: 'Carte' });
      expect(bookMetaSchema.safeParse(meta).success).toBe(true);
    }
  });

  it.each([
    ['an unreadable meta', 'not json'],
    ['a meta that is not an object', '[1]'],
  ])('leaves %s for the schema to reject', (_name, raw) => {
    expect(autoAudioMigration.migrate({ [META]: raw })).toEqual({
      [META]: raw,
    });
  });

  it('leaves other keys alone and is idempotent', () => {
    const toc = { [bookKey(ID, 'toc')]: '[]' };
    expect(autoAudioMigration.migrate(toc)).toEqual(toc);
    const once = autoAudioMigration.migrate({ [META]: v5Meta(true) });
    expect(autoAudioMigration.migrate(once)).toEqual(once);
  });

  it('migrates stored schema-5 metas through the runner', async () => {
    const kv = new InMemoryKeyValueStore({
      [META]: v5Meta(true),
      [rootKey('schemaVersion')]: '5',
    });
    await runMigrations(kv, MIGRATIONS);
    const stored = kv.snapshot();
    expect(stored[rootKey('schemaVersion')]).toBe(
      String(CURRENT_SCHEMA_VERSION),
    );
    expect('keepAudio' in parsed(stored[META])).toBe(false);
  });
});
