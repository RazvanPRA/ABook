import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SettingsScreen, type RestoreBackup } from '@/features/settings';
import { NOW } from '@/shared/domain/__fixtures__/rawValues';
import { CURRENT_SCHEMA_VERSION } from '@/storage';
import { logger } from '@/shared/utils';
import { A, playerApp, settle } from '../__fixtures__/playerApp';
import { I18nProvider } from '../providers/I18nProvider';
import { StoreProvider } from '../providers/StoreProvider';

type App = Awaited<ReturnType<typeof playerApp>>;

async function show(app: App, restore?: RestoreBackup) {
  await render(
    <StoreProvider store={app.store}>
      <I18nProvider>
        <SettingsScreen onRestoreBackup={restore} />
      </I18nProvider>
    </StoreProvider>,
  );
  await settle();
}

const exportButton = () =>
  screen.getByRole('button', { name: 'Exportă backup' });

let warn: jest.SpyInstance;
beforeEach(() => {
  warn = jest.spyOn(logger, 'warn').mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

describe('Settings › Backup', () => {
  it('writes the library to a JSON file in the cache and shares it', async () => {
    const app = await playerApp({ id: A });
    await show(app);
    expect(screen.getByRole('header', { name: 'Backup' })).toBeOnTheScreen();
    await fireEvent.press(exportButton());
    await settle();

    const [shared] = app.sharer.shared;
    expect(shared).toMatchObject({
      mimeType: 'application/json',
      title: 'Backup ABook',
      path: expect.stringMatching(
        /^\/cache\/abook-backup-\d{4}-\d{2}-\d{2}\.json$/,
      ),
    });
    const backup = JSON.parse(app.files.textOf(shared?.path ?? '') ?? '{}');
    expect(backup.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(Object.keys(backup.entries)).toContain(`abk:book:${A}:meta`);
    expect(screen.queryByText(/nu a putut fi creat/)).toBeNull();
  });

  it.each([
    ['a file that is not JSON', 'nu e json', 'Fișierul nu e un backup ABook.'],
    [
      'a backup from a newer app',
      JSON.stringify({ schemaVersion: 99, exportedAt: NOW, entries: {} }),
      'Backup-ul e dintr-o versiune mai nouă a aplicației. Actualizează aplicația și încearcă din nou.',
    ],
    [
      'a damaged backup',
      JSON.stringify({
        schemaVersion: CURRENT_SCHEMA_VERSION,
        exportedAt: NOW,
        entries: { 'abk:altceva': '1' },
      }),
      'Backup-ul e deteriorat, așa că nu s-a schimbat nimic.',
    ],
  ])(
    'refuses %s with its message, changing nothing',
    async (_name, text, message) => {
      const app = await playerApp({ id: A });
      const restore = jest.fn(async () => {});
      app.files.addText('/picked/backup.json', text);
      app.backupPicker.next({
        name: 'b.json',
        uri: '/picked/backup.json',
        sizeBytes: 1,
      });
      const stored = app.kv.snapshot();
      await show(app, restore);
      await fireEvent.press(
        screen.getByRole('button', { name: 'Importă backup' }),
      );
      await settle();
      expect(screen.getByText(message)).toBeOnTheScreen();
      expect(restore).not.toHaveBeenCalled();
      expect(app.kv.snapshot()).toEqual(stored);
    },
  );

  it('does nothing when the picker is closed', async () => {
    const app = await playerApp({ id: A });
    const restore = jest.fn(async () => {});
    app.backupPicker.next(null);
    await show(app, restore);
    await fireEvent.press(
      screen.getByRole('button', { name: 'Importă backup' }),
    );
    await settle();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText('Restaurezi backup-ul?')).toBeNull();
    expect(app.backupPicker.picks).toBe(1);
  });

  it('hands a checked backup to the app once confirmed', async () => {
    const app = await playerApp({ id: A });
    const restore = jest.fn(async () => {});
    const { path } = await app.services.backupRepository.exportTo(new Date());
    app.backupPicker.next({ name: 'b.json', uri: path, sizeBytes: 1 });
    await show(app, restore);
    await fireEvent.press(
      screen.getByRole('button', { name: 'Importă backup' }),
    );
    await settle();
    await fireEvent.press(screen.getByRole('button', { name: 'Restaurează' }));
    expect(restore).toHaveBeenCalledWith(
      expect.objectContaining({
        ok: true,
        summary: expect.objectContaining({ bookIds: [A] }),
      }),
    );
  });

  it('says what it is doing while it works, and stops saying it after', async () => {
    const app = await playerApp({ id: A });
    let shared: () => void = () => {};
    jest.spyOn(app.sharer, 'share').mockImplementation(
      () =>
        new Promise<void>(resolve => {
          shared = resolve;
        }),
    );
    await show(app);
    await fireEvent.press(exportButton());
    await settle();
    const status = screen.getByTestId('backup-status');
    expect(status).toHaveTextContent('Se pregătește backup-ul…');
    expect(status.props.accessibilityLiveRegion).toBe('polite');
    await act(async () => shared());
    await settle();
    expect(screen.queryByTestId('backup-status')).toBeNull();
  });

  it('says it checks the picked backup, then that it restores', async () => {
    const app = await playerApp({ id: A });
    const { path } = await app.services.backupRepository.exportTo(new Date());
    let picked: (uri: string) => void = () => {};
    jest.spyOn(app.backupPicker, 'pickBackup').mockImplementation(
      () =>
        new Promise(resolve => {
          picked = uri => resolve({ name: 'b.json', uri, sizeBytes: 1 });
        }),
    );
    await show(app, () => new Promise<void>(() => {}));
    await fireEvent.press(
      screen.getByRole('button', { name: 'Importă backup' }),
    );
    await settle();
    expect(screen.getByTestId('backup-status')).toHaveTextContent(
      'Se verifică backup-ul…',
    );
    await act(async () => picked(path));
    await settle();
    expect(screen.queryByTestId('backup-status')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Restaurează' }));
    expect(screen.getByTestId('backup-status')).toHaveTextContent(
      'Se restaurează biblioteca…',
    );
  });

  it('says so when the share sheet cannot open', async () => {
    const app = await playerApp({ id: A });
    app.sharer.fail = true;
    await show(app);
    await fireEvent.press(exportButton());
    await settle();
    expect(
      screen.getByText('Backup-ul nu a putut fi creat. Încearcă din nou.'),
    ).toBeOnTheScreen();
    expect(app.sharer.shared).toEqual([]);
  });
});
