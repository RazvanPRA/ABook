import {
  DEFAULT_SETTINGS,
  tocSchema,
  toChapterIndex,
  toPageNumber,
  toSentenceIndex,
  type BookId,
} from '@/shared/domain';
import { makeProgress } from '@/shared/domain/__fixtures__/progress';
import { NOW, rawChapter } from '@/shared/domain/__fixtures__/rawValues';
import { logger } from '@/shared/utils';
import {
  CURRENT_SCHEMA_VERSION,
  bookKey,
  chapterKey,
  rootKey,
  type Entries,
} from '@/storage';
import {
  BOOK_IDS,
  SOURCE_URI,
  makeChunk,
  makeMeta,
  setupRepository,
} from '../../__fixtures__/books';
import { createLocalProgressRepository } from '../../progress';
import { createLocalSettingsRepository } from '../../settings';
import { checkBackup, migrateBackup } from '../checkBackup';
import { createLocalBackupRepository } from '../LocalBackupRepository';
import { pruneEntries } from '../pruneEntries';

const [A, B, C] = BOOK_IDS as [BookId, BookId, BookId];
const EXPORTED_AT = new Date('2026-12-01T18:30:00.000Z');
const TOC = tocSchema.parse([rawChapter()]);
const BOOKMARK = {
  id: 'm1',
  chapter: toChapterIndex(0),
  sentence: toSentenceIndex(3),
  page: toPageNumber(1),
  excerpt: 'Nică fugea desculț',
  createdAt: NOW,
};

/** Two ready books (A's chapter 0 split in parts), progress, a bookmark and settings. */
async function library() {
  const stores = setupRepository();
  const { repo } = stores;
  for (const id of [A, B]) {
    await repo.storePdf(id, SOURCE_URI);
    await repo.createBook(makeMeta(id));
    await repo.updateMeta(id, {
      status: 'ready',
      pageCount: 30,
      processedPages: 30,
    });
    await repo.saveToc(id, TOC);
  }
  await repo.saveChapter(A, toChapterIndex(0), makeChunk(5000));
  await repo.saveChapter(B, toChapterIndex(0), makeChunk(10));
  const progress = createLocalProgressRepository(stores);
  await progress.saveProgress(
    A,
    makeProgress({ sentence: toSentenceIndex(12) }),
  );
  await progress.saveBookmarks(A, [BOOKMARK]);
  await createLocalSettingsRepository(stores).saveSettings({
    ...DEFAULT_SETTINGS,
    voiceId: 'neural:kokoro:af_heart',
  });
  const backups = createLocalBackupRepository(stores);
  return { ...stores, backups };
}

/** `entries` without `key`. */
const without = (entries: Entries, key: string): Entries =>
  Object.fromEntries(Object.entries(entries).filter(([k]) => k !== key));

/** The stored entries, without the version, as a backup holds them. */
const storedEntries = (snapshot: Entries): Entries =>
  without(snapshot, rootKey('schemaVersion'));

const envelope = (entries: Entries, schemaVersion = CURRENT_SCHEMA_VERSION) =>
  JSON.stringify({ schemaVersion, exportedAt: NOW, entries });

let warn: jest.SpyInstance;
beforeEach(() => {
  warn = jest.spyOn(logger, 'warn').mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

describe('LocalBackupRepository.exportTo', () => {
  it('writes every entry, chapter parts included, to a dated file in the cache', async () => {
    const { kv, files, backups } = await library();
    const exported = await backups.exportTo(EXPORTED_AT);
    expect(exported).toEqual({
      path: '/cache/abook-backup-2026-12-01.json',
      books: 2,
    });
    const backup = JSON.parse(files.textOf(exported.path) ?? 'null');
    expect(backup).toEqual({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      exportedAt: EXPORTED_AT.toISOString(),
      entries: storedEntries(kv.snapshot()),
    });
    expect(Object.keys(backup.entries).some(key => key.includes(':p:'))).toBe(
      true,
    );
  });

  it('leaves out what would not restore, and says so', async () => {
    const { kv, files, backups } = await library();
    await kv.setMany({
      [bookKey(C, 'progress')]: JSON.stringify(makeProgress()), // an orphan
      [bookKey(B, 'bookmarks')]: 'not json',
    });
    const { path } = await backups.exportTo(EXPORTED_AT);
    const { entries } = JSON.parse(files.textOf(path) ?? '{}');
    expect(entries).not.toHaveProperty([bookKey(C, 'progress')]);
    expect(entries).not.toHaveProperty([bookKey(B, 'bookmarks')]);
    expect(entries).toHaveProperty([bookKey(B, 'meta')]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('left out'), {
      dropped: expect.arrayContaining([
        bookKey(C, 'progress'),
        bookKey(B, 'bookmarks'),
      ]),
    });
  });
});

describe('LocalBackupRepository.read', () => {
  it('reads an export back to the same entries, with a summary, writing nothing', async () => {
    const { kv, files, backups } = await library();
    const { path } = await backups.exportTo(EXPORTED_AT);
    kv.calls.length = 0;
    files.calls.length = 0;
    await expect(backups.read(path)).resolves.toEqual({
      ok: true,
      entries: storedEntries(kv.snapshot()),
      summary: { bookIds: [B, A], exportedAt: EXPORTED_AT.toISOString() },
    });
    expect(kv.calls).toEqual([]);
    // Only a copy in the cache, removed again: the library's files are untouched
    expect(files.calls.map(call => call.path)).toEqual([
      '/cache/abook-restore.json',
      '/cache/abook-restore.json',
    ]);
    expect(await files.exists('/cache/abook-restore.json')).toBe(false);
  });

  it('reports a file it cannot read', async () => {
    const { backups } = await library();
    await expect(backups.read('/cache/lipsa.json')).resolves.toEqual({
      ok: false,
      reason: 'file',
    });
  });
});

describe('checkBackup', () => {
  /** A valid backup's entries, to break one at a time. */
  async function validEntries(): Promise<Entries> {
    const { kv } = await library();
    return storedEntries(kv.snapshot());
  }

  it.each([
    ['not JSON', 'nu e json', 'json'],
    ['JSON that is not a backup', '{"entries":{}}', 'envelope'],
    [
      'a version without its date',
      '{"schemaVersion":1,"entries":{}}',
      'envelope',
    ],
    ['a newer app', envelope({}, CURRENT_SCHEMA_VERSION + 1), 'newer'],
  ])('rejects %s', (_name, text, reason) => {
    expect(checkBackup(text)).toEqual({ ok: false, reason });
  });

  it.each([
    ['an unknown key', (e: Entries) => ({ ...e, 'abk:cache': '1' })],
    ['a key outside the namespace', (e: Entries) => ({ ...e, other: '1' })],
    [
      'the schema version among the entries',
      (e: Entries) => ({ ...e, [rootKey('schemaVersion')]: '4' }),
    ],
    [
      'an invalid meta',
      (e: Entries) => ({ ...e, [bookKey(A, 'meta')]: '{"id":1}' }),
    ],
    [
      'an invalid chunk',
      (e: Entries) => ({
        ...e,
        [chapterKey(B, toChapterIndex(0))]: '{"sentences":3}',
      }),
    ],
    [
      'invalid settings',
      (e: Entries) => ({ ...e, [rootKey('settings')]: '{"fontScale":7}' }),
    ],
    [
      'an invalid order',
      (e: Entries) => ({ ...e, [rootKey('books')]: `["${A}","${A}"]` }),
    ],
    [
      'a listed book without its meta',
      (e: Entries) => without(e, bookKey(B, 'meta')),
    ],
    [
      'a book key of an unlisted book',
      (e: Entries) => ({ ...e, [bookKey(C, 'toc')]: '[]' }),
    ],
    [
      'a missing chapter part',
      (e: Entries) => without(e, chapterKey(A, toChapterIndex(0), 1)),
    ],
    [
      'a part past its manifest',
      (e: Entries) => ({
        ...e,
        [chapterKey(B, toChapterIndex(0), 0)]: JSON.stringify(makeChunk(1)),
      }),
    ],
  ])('rejects %s, naming the entry', async (_name, breakIt) => {
    const check = checkBackup(envelope(breakIt(await validEntries())));
    expect(check).toMatchObject({ ok: false, reason: 'entry' });
    expect(check.ok === false && check.key).toEqual(expect.any(String));
  });

  it('accepts an empty install', () => {
    expect(checkBackup(envelope({}))).toEqual({
      ok: true,
      entries: {},
      summary: { bookIds: [], exportedAt: NOW },
    });
  });

  it('migrates an older backup before checking it', async () => {
    const entries = await validEntries();
    const settings = JSON.parse(entries[rootKey('settings')] ?? '{}');
    delete settings.audioCapMb;
    const check = checkBackup(
      envelope(
        { ...entries, [rootKey('settings')]: JSON.stringify(settings) },
        3,
      ),
    );
    expect(check.ok).toBe(true);
    expect(
      check.ok && JSON.parse(check.entries[rootKey('settings')] ?? '{}'),
    ).toMatchObject({ audioCapMb: 1024 });
  });
});

describe('migrateBackup', () => {
  it('runs only the migrations after the backup version, without changing its input', () => {
    const entries = { [rootKey('settings')]: '{}' };
    const migrated = migrateBackup(entries, 3);
    expect(migrated).toEqual({ [rootKey('settings')]: '{"audioCapMb":1024}' });
    expect(entries).toEqual({ [rootKey('settings')]: '{}' });
    expect(migrateBackup(entries, CURRENT_SCHEMA_VERSION)).toEqual(entries);
  });
});

describe('pruneEntries', () => {
  it('keeps a valid library whole', async () => {
    const { kv } = await library();
    const stored = storedEntries(kv.snapshot());
    expect(pruneEntries(stored)).toEqual({ entries: stored, dropped: [] });
  });

  it('drops a chapter with a missing part, with its other parts', async () => {
    const { kv } = await library();
    const stored = storedEntries(kv.snapshot());
    delete stored[chapterKey(A, toChapterIndex(0), 1)];
    const { entries, dropped } = pruneEntries(stored);
    expect(
      Object.keys(entries).some(key =>
        key.startsWith(chapterKey(A, toChapterIndex(0))),
      ),
    ).toBe(false);
    expect(dropped).toContain(chapterKey(A, toChapterIndex(0), 1));
    expect(entries).toHaveProperty([bookKey(A, 'meta')]);
  });

  it('unlists a book whose meta is unreadable, then drops its keys', async () => {
    const { kv } = await library();
    const stored = storedEntries(kv.snapshot());
    stored[bookKey(B, 'meta')] = 'not json';
    const { entries } = pruneEntries(stored);
    expect(JSON.parse(entries[rootKey('books')] ?? '[]')).toEqual([A]);
    expect(Object.keys(entries).some(key => key.includes(B))).toBe(false);
  });
});
