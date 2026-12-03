// Starts i18next with ro.json
import '@/shared/i18n';
import React from 'react';
import {
  fireEvent,
  render,
  renderHook,
  screen,
} from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useLicenseSections } from '../../hooks/useLicenseSections';
import { LIBRARIES, NOTICES } from '../../model/generated/licenses';
import { LicensesScreen } from '../LicensesScreen';

describe('the "Licențe" page (M8 step 11)', () => {
  it('shows the voices and the fonts first, with a way back', async () => {
    const onBack = jest.fn();
    await render(
      <SafeAreaProvider>
        <LicensesScreen onBack={onBack} />
      </SafeAreaProvider>,
    );
    expect(screen.getByRole('header', { name: 'Licențe' })).toBeOnTheScreen();
    for (const name of ['Voci', 'Fonturi', 'Biblioteci']) {
      expect(screen.getByRole('header', { name })).toBeOnTheScreen();
    }
    for (const title of ['Vocile de pe telefon', 'Inter', 'Space Grotesk']) {
      expect(screen.getByText(title)).toBeOnTheScreen();
    }
    expect(screen.getByText(/research use only/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Înapoi' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('has a card for every notice and every library', async () => {
    const { result } = await renderHook(() => useLicenseSections());
    const entries = result.current.flatMap(section => section.data);
    expect(entries).toHaveLength(NOTICES.length + LIBRARIES.length);
    expect(entries.map(entry => entry.title)).toContain(
      `pdfjs-dist ${LIBRARIES.find(l => l.name === 'pdfjs-dist')?.version} · Apache-2.0`,
    );
  });

  it('says so when a library ships no licence text', async () => {
    const { result } = await renderHook(() => useLicenseSections());
    const storage = result.current
      .flatMap(section => section.data)
      .find(entry => entry.key === '@react-native-async-storage/async-storage');
    expect(storage?.text).toBeNull();
  });
});
