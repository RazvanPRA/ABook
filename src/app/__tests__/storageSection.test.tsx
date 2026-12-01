import React from 'react';
import { render, screen, within } from '@testing-library/react-native';
import { SettingsScreen } from '@/features/settings';
import { SOURCE_SIZE } from '@/repositories/__fixtures__/books';
import type { TtsStorageInfo } from '@/services/tts';
import { logger } from '@/shared/utils';
import { fakeApp } from '../__fixtures__/fakeApp';
import { A, B, playerApp, settle } from '../__fixtures__/playerApp';
import { I18nProvider } from '../providers/I18nProvider';
import { StoreProvider } from '../providers/StoreProvider';

const MB = 1024 * 1024;
const VOICES: TtsStorageInfo = {
  audioBytes: 300 * MB,
  audioCapBytes: 1024 * MB,
  modelBytes: 204 * MB,
};

type App = ReturnType<typeof fakeApp>;

const tree = (app: App, visit: number) => (
  <StoreProvider store={app.store}>
    <I18nProvider>
      <SettingsScreen visit={visit} />
    </I18nProvider>
  </StoreProvider>
);

async function show(app: App) {
  const view = await render(tree(app, 0));
  await settle();
  return {
    revisit: async (visit: number) => {
      await view.rerender(tree(app, visit));
      await settle();
    },
  };
}

/** The value shown on a legend row, found by its label. */
const valueOf = (label: string) => {
  const row = screen.getByText(label).parent?.parent;
  return row ? within(row).getAllByText(/\d/).at(-1)?.props.children : null;
};

let warn: jest.SpyInstance;
beforeEach(() => {
  warn = jest.spyOn(logger, 'warn').mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

describe('Settings › Stocare pe dispozitiv', () => {
  it('shows a placeholder while the sizes are read', async () => {
    const app = fakeApp();
    jest.spyOn(app.tts, 'storageInfo').mockReturnValue(new Promise(() => {}));
    await show(app);
    expect(screen.getByLabelText('Se calculează spațiul folosit')).toBeTruthy();
    expect(screen.queryByText('Fișiere PDF')).toBeNull();
  });

  it('shows the four parts for an empty library, models included', async () => {
    const app = fakeApp();
    app.tts.storage = { ...VOICES, audioBytes: 0 };
    await show(app);
    expect(
      screen.getByRole('header', { name: 'Stocare pe dispozitiv' }),
    ).toBeOnTheScreen();
    expect(valueOf('Fișiere PDF')).toBe('0 B');
    expect(valueOf('Audio generat')).toBe('0 B');
    expect(valueOf('Modele de voce')).toBe('204 MB');
    expect(screen.getByText('Incluse în aplicație')).toBeOnTheScreen();
  });

  it('adds the PDFs and texts of the library to the generated audio and the models', async () => {
    const app = await playerApp({ id: A }, { id: B });
    app.tts.storage = VOICES;
    await show(app);
    const pdf = valueOf('Fișiere PDF');
    expect(pdf).toBe(
      `${((2 * SOURCE_SIZE) / MB).toFixed(1).replace('.', ',')} MB`,
    );
    expect(valueOf('Text, progres, semne (AsyncStorage)')).toMatch(
      /^\d+(,\d)? KB$/,
    );
    expect(valueOf('Audio generat')).toBe('300 MB');
    const bar = screen.getByRole('image');
    expect(bar.props.accessibilityLabel).toMatch(
      new RegExp(
        `^Stocare: fișiere PDF ${pdf}, text .+, audio generat 300 MB, modele de voce 204 MB$`,
      ),
    );
  });

  it('reads the sizes again each time the tab is focused', async () => {
    const app = fakeApp();
    app.tts.storage = VOICES;
    const { revisit } = await show(app);
    expect(valueOf('Audio generat')).toBe('300 MB');
    app.tts.storage = { ...VOICES, audioBytes: 512 * MB };
    await revisit(1);
    expect(valueOf('Audio generat')).toBe('512 MB');
  });

  it('still shows the PDFs and text when the voices cannot tell their sizes', async () => {
    const app = await playerApp({ id: A });
    jest.spyOn(app.tts, 'storageInfo').mockRejectedValue(new Error('native'));
    await show(app);
    expect(valueOf('Fișiere PDF')).not.toBe('0 B');
    expect(valueOf('Modele de voce')).toBe('0 B');
    expect(warn).toHaveBeenCalled();
  });
});
