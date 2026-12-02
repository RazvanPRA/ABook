import React from 'react';
import {
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import {
  selectSettings,
  SettingsScreen,
  settingsHydrated,
} from '@/features/settings';
import { SOURCE_SIZE } from '@/repositories/__fixtures__/books';
import type { TtsStorageInfo } from '@/services/tts';
import {
  DEFAULT_SETTINGS,
  playbackRequested,
  type BookId,
} from '@/shared/domain';
import { BOOK_IDS } from '@/shared/domain/__fixtures__/books';
import { logger } from '@/shared/utils';
import { fakeApp } from '../__fixtures__/fakeApp';
import { A, B, playerApp, sentence, settle } from '../__fixtures__/playerApp';
import { I18nProvider } from '../providers/I18nProvider';
import { StoreProvider } from '../providers/StoreProvider';

const MB = 1024 * 1024;
const C = BOOK_IDS[2] as BookId;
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

  it('sends the limit to the voices at boot and whenever it changes', async () => {
    const app = fakeApp();
    app.store.dispatch(
      settingsHydrated({ ...DEFAULT_SETTINGS, audioCapMb: 512 }),
    );
    expect(app.tts.caps).toEqual([512 * MB]);
    await show(app);

    expect(
      screen.getByRole('combobox', { name: 'Limită audio generat' }),
    ).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole('combobox', { name: 'Limită audio generat' }),
    );
    await fireEvent.press(screen.getByRole('radio', { name: '2 GB' }));
    expect(selectSettings(app.store.getState()).audioCapMb).toBe(2048);
    expect(app.tts.caps.at(-1)).toBe(2048 * MB);
  });

  it('chooses the chapters a kept book needs before it is ready', async () => {
    const app = fakeApp();
    await show(app);
    await fireEvent.press(
      screen.getByRole('combobox', {
        name: 'Capitole gata înainte de ascultare',
      }),
    );
    await fireEvent.press(screen.getByRole('radio', { name: '3' }));
    expect(selectSettings(app.store.getState()).readyChapters).toBe(3);
  });

  it('offers no clean-up while there is no generated audio', async () => {
    const app = fakeApp();
    app.tts.storage = { ...VOICES, audioBytes: 0 };
    await show(app);
    expect(
      screen.getByRole('button', { name: 'Șterge audio generat' }),
    ).toBeDisabled();
  });

  it('clears the generated audio after a confirmation, then reads the sizes again', async () => {
    const app = fakeApp();
    app.tts.storage = VOICES;
    await show(app);
    await fireEvent.press(
      screen.getByRole('button', { name: 'Șterge audio generat' }),
    );
    expect(
      screen.getByText('Se eliberează 300 MB, pentru toate cărțile.'),
    ).toBeOnTheScreen();
    // The backdrop has the cancel's name too: either one closes the dialog
    const [cancel] = screen.getAllByRole('button', { name: 'Renunță' });
    if (cancel) {
      await fireEvent.press(cancel);
    }
    expect(app.tts.allRemoved).toBe(0);

    await fireEvent.press(
      screen.getByRole('button', { name: 'Șterge audio generat' }),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Șterge' }));
    await settle();
    expect(app.tts.allRemoved).toBe(1);
    expect(valueOf('Audio generat')).toBe('0 B');
  });

  it('lists the PDF of each ready book only', async () => {
    const app = await playerApp(
      { id: A, meta: { title: 'Gata' } },
      {
        id: B,
        meta: { title: 'Eșuată', status: 'failed', failure: 'corrupt' },
      },
      { id: C, meta: { title: 'În import', status: 'processing' } },
    );
    await show(app);
    expect(screen.getByText('PDF-urile cărților')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Șterge PDF-ul cărții „Gata”' }),
    ).toBeOnTheScreen();
    for (const title of ['Eșuată', 'În import']) {
      expect(
        screen.queryByRole('button', {
          name: `Șterge PDF-ul cărții „${title}”`,
        }),
      ).toBeNull();
    }
  });

  it('deletes a PDF after a confirmation, keeps every key, and the book still plays', async () => {
    const app = await playerApp({ id: A, meta: { title: 'Gata' } });
    const keys = app.kv.snapshot();
    await show(app);
    await fireEvent.press(
      screen.getByRole('button', { name: 'Șterge PDF-ul cărții „Gata”' }),
    );
    expect(
      screen.getByText(
        'Textul, progresul și semnele rămân: cartea se ascultă în continuare.',
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Șterge PDF-ul' }),
    );
    await settle();

    expect(await app.files.exists(app.files.bookPdfPath(A))).toBe(false);
    expect(app.kv.snapshot()).toEqual(keys);
    expect(valueOf('Fișiere PDF')).toBe('0 B');
    expect(screen.queryByText('PDF-urile cărților')).toBeNull();

    app.store.dispatch(playbackRequested({ bookId: A }));
    await settle();
    expect(app.tts.spoken[0]).toBe(sentence(0, 0));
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
