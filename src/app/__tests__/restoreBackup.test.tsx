import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SOURCE_SIZE, SOURCE_URI } from '@/repositories/__fixtures__/books';
import type { Voice } from '@/services/tts';
import { EN_VOICE } from '@/services/tts/testing';
import {
  DEFAULT_SETTINGS,
  toChapterIndex,
  toSentenceIndex,
  type BookId,
  type BookMeta,
} from '@/shared/domain';
import { makeMeta } from '@/shared/domain/__fixtures__/books';
import { makeProgress } from '@/shared/domain/__fixtures__/progress';
import { logger } from '@/shared/utils';
import { App } from '../App';
import { bootstrap } from '../bootstrap';
import { fakeServices } from '../__fixtures__/fakeServices';
import {
  A,
  B,
  PAGES,
  chapterText,
  makeToc,
  sentence,
  settle,
} from '../__fixtures__/playerApp';

type Fakes = ReturnType<typeof fakeServices>;

const KOKORO: Voice = {
  id: 'neural:kokoro:af_heart',
  name: 'Kokoro · Heart',
  language: 'en-US',
  quality: 900,
  kind: 'neural',
};
const PICKED = '/picked/abook-backup.json';

/** A book stored as an import leaves it: PDF, meta, chapters, toc. */
async function seed(fakes: Fakes, id: BookId, meta: Partial<BookMeta> = {}) {
  const { bookRepository } = fakes.services;
  fakes.files.addFile(SOURCE_URI, SOURCE_SIZE);
  const { path } = await bookRepository.storePdf(id, SOURCE_URI);
  const book = makeMeta(id, {
    status: 'ready',
    pageCount: PAGES,
    processedPages: PAGES,
    fileUri: path,
    ...meta,
  });
  await bookRepository.createBook({ ...book, status: 'processing' });
  await bookRepository.updateMeta(id, book);
  for (let chapter = 0; chapter < 3; chapter += 1) {
    await bookRepository.saveChapter(
      id,
      toChapterIndex(chapter),
      chapterText(chapter),
    );
  }
  await bookRepository.saveToc(id, makeToc());
}

/** Another phone's backup: book A ("Din backup"), listened to, with Kokoro chosen. */
async function backupFromAnotherPhone(meta: Partial<BookMeta> = {}) {
  const other = fakeServices();
  await seed(other, A, { title: 'Din backup', ...meta });
  await other.services.progressRepository.saveProgress(
    A,
    makeProgress({ chapter: toChapterIndex(1), sentence: toSentenceIndex(2) }),
  );
  await other.services.settingsRepository.saveSettings({
    ...DEFAULT_SETTINGS,
    voiceId: KOKORO.id,
  });
  const { path } = await other.services.backupRepository.exportTo(
    new Date('2026-12-01T18:30:00.000Z'),
  );
  return other.files.textOf(path) ?? '';
}

/** This phone: book B ("De pe telefon") and the backup ready to be picked. */
async function thisPhone(backup: string) {
  const fakes = fakeServices();
  await seed(fakes, B, { title: 'De pe telefon' });
  fakes.files.addText(PICKED, backup);
  fakes.backupPicker.next({
    name: 'abook-backup.json',
    uri: PICKED,
    sizeBytes: 1,
  });
  return fakes;
}

const press = (name: string) =>
  fireEvent.press(screen.getByRole('button', { name }));

async function restoreThroughSettings(fakes: Fakes) {
  await render(<App services={fakes.services} />);
  expect(
    await screen.findByRole('button', { name: /^De pe telefon/ }),
  ).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('tab', { name: 'Setări' }));
  await press('Importă backup');
  await act(settle);
}

let warn: jest.SpyInstance;
beforeEach(() => {
  warn = jest.spyOn(logger, 'warn').mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

describe('restoring a backup', () => {
  it('asks first, showing both libraries and the export date', async () => {
    const fakes = await thisPhone(await backupFromAnotherPhone());
    await restoreThroughSettings(fakes);
    expect(
      screen.getByRole('header', { name: 'Restaurezi backup-ul?' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        /^Pe telefon: o carte → din backup: o carte, exportat la 01\.12\.2026, \d\d:30\.$/,
      ),
    ).toBeOnTheScreen();
    const [cancel] = screen.getAllByRole('button', { name: 'Renunță' });
    if (cancel) {
      await fireEvent.press(cancel);
    }
    expect(await fakes.services.bookRepository.getMeta(B)).not.toBeNull();
  });

  it('replaces the library, removes the old books and their PDFs, and starts again in it', async () => {
    const fakes = await thisPhone(await backupFromAnotherPhone());
    await restoreThroughSettings(fakes);
    await press('Restaurează');
    await act(settle);

    expect(
      await screen.findByRole('button', { name: /^Din backup/ }),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^De pe telefon/ })).toBeNull();
    expect(Object.keys(fakes.kv.snapshot()).some(key => key.includes(B))).toBe(
      false,
    );
    expect(fakes.files.filePaths().some(path => path.includes(B))).toBe(false);
    expect(
      await fakes.services.progressRepository.getProgress(A),
    ).toMatchObject({
      chapter: 1,
      sentence: 2,
    });
    expect(fakes.tts.kept).toEqual([[A]]);
  });

  it('keeps a restored voice the phone has, and the book plays without its PDF', async () => {
    const fakes = await thisPhone(await backupFromAnotherPhone());
    fakes.tts.voices = [KOKORO, EN_VOICE];
    await restoreThroughSettings(fakes);
    await press('Restaurează');
    await act(settle);
    expect(
      (await fakes.services.settingsRepository.getSettings()).voiceId,
    ).toBe(KOKORO.id);
    expect(
      await fakes.services.bookRepository.hasPdf(
        makeMeta(A, { fileUri: fakes.files.bookPdfPath(A) }),
      ),
    ).toBe(false);
  });
});

describe('restore and the next boot', () => {
  it('a crash between the write and the removal still boots into the backup library', async () => {
    const backup = await backupFromAnotherPhone();
    const fakes = await thisPhone(backup);
    const check = await fakes.services.backupRepository.read(PICKED);
    expect(check.ok).toBe(true);
    fakes.kv.failNext('removeMany');
    await expect(
      check.ok
        ? fakes.services.backupRepository.restore(check.entries)
        : Promise.resolve(),
    ).rejects.toThrow();

    const booted = await bootstrap(fakes.services.bootRepository);
    expect(booted.books.map(book => book.id)).toEqual([A]);
    expect(Object.keys(fakes.kv.snapshot()).some(key => key.includes(B))).toBe(
      false,
    );
    expect(fakes.files.filePaths().some(path => path.includes(B))).toBe(false);
  });

  it('a book still importing in the backup boots as failed: its PDF is not there', async () => {
    const backup = await backupFromAnotherPhone({
      status: 'processing',
      processedPages: 2,
    });
    const fakes = await thisPhone(backup);
    const check = await fakes.services.backupRepository.read(PICKED);
    if (!check.ok) {
      throw new Error('the backup should be valid');
    }
    await fakes.services.backupRepository.restore(check.entries);
    const booted = await bootstrap(fakes.services.bootRepository);
    expect(booted.books).toMatchObject([
      { id: A, status: 'failed', failure: 'missing-file' },
    ]);
  });
});

describe('the restored voice at play', () => {
  it('falls back when the phone lacks the restored neural voice (M5/M6), and speaks', async () => {
    const fakes = await thisPhone(await backupFromAnotherPhone());
    fakes.tts.voices = [EN_VOICE];
    await restoreThroughSettings(fakes);
    await press('Restaurează');
    await act(settle);
    await fireEvent.press(
      await screen.findByRole('button', { name: /^Din backup/ }),
    );
    await fireEvent.press(
      await screen.findByRole('button', { name: /^Continuă de la pagina/ }),
    );
    await act(settle);
    expect(fakes.tts.spoken.at(-1)).toBe(sentence(1, 2));
    expect(fakes.tts.utterances.at(-1)?.options.voiceId).toBe(EN_VOICE.id);
  });
});
