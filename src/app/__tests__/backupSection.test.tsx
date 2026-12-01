import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SettingsScreen } from '@/features/settings';
import { CURRENT_SCHEMA_VERSION } from '@/storage';
import { logger } from '@/shared/utils';
import { A, playerApp, settle } from '../__fixtures__/playerApp';
import { I18nProvider } from '../providers/I18nProvider';
import { StoreProvider } from '../providers/StoreProvider';

type App = Awaited<ReturnType<typeof playerApp>>;

async function show(app: App) {
  await render(
    <StoreProvider store={app.store}>
      <I18nProvider>
        <SettingsScreen />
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
