import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { selectSettings, SettingsScreen } from '@/features/settings';
import type { Voice } from '@/services/tts';
import { EN_VOICE, RO_VOICE } from '@/services/tts/testing';
import { fakeApp } from '../__fixtures__/fakeApp';
import { I18nProvider } from '../providers/I18nProvider';
import { StoreProvider } from '../providers/StoreProvider';

const neural = (id: string, name: string, quality: number): Voice => ({
  id,
  name,
  language: 'en-US',
  quality,
  kind: 'neural',
});
const PIPER = neural('neural:piper:lessac', 'Piper · Lessac', 1000);
const HEART = neural('neural:kokoro:af_heart', 'Kokoro · Heart', 900);
const BELLA = neural('neural:kokoro:af_bella', 'Kokoro · Bella', 899);
const EN_2: Voice = { ...EN_VOICE, id: 'en-us-x-iob-local', name: 'iob' };

const SAMPLE =
  'This is how your books will sound with this voice and these settings.';

async function show(voices = [RO_VOICE, EN_VOICE]) {
  const app = fakeApp();
  app.tts.voices = voices;
  await render(
    <StoreProvider store={app.store}>
      <I18nProvider>
        <SettingsScreen />
      </I18nProvider>
    </StoreProvider>,
  );
  const settings = () => selectSettings(app.store.getState());
  return { ...app, settings };
}

const step = (label: string, actionName: 'increment' | 'decrement') =>
  fireEvent(screen.getByLabelText(label), 'accessibilityAction', {
    nativeEvent: { actionName },
  });

describe('SettingsScreen', () => {
  it('shows the voice and reading sections of the mockup', async () => {
    await show();
    for (const name of ['Setări', 'Voce', 'Citire']) {
      expect(screen.getByRole('header', { name })).toBeOnTheScreen();
    }
    expect(
      await screen.findByRole('combobox', { name: 'Motor' }),
    ).toBeOnTheScreen();
    expect(screen.getByText('1.0×')).toBeOnTheScreen();
    expect(screen.getByText('Normal')).toBeOnTheScreen();
  });

  it('chooses the engine, then a voice of it, and loads its model', async () => {
    const { settings, tts } = await show([
      RO_VOICE,
      PIPER,
      HEART,
      BELLA,
      EN_VOICE,
      EN_2,
    ]);
    const engine = await screen.findByRole('combobox', { name: 'Motor' });
    // Nothing saved: the best voice (Piper, alone in its engine) reads
    expect(screen.getByText('Piper · citește pe loc')).toBeOnTheScreen();
    expect(screen.queryByRole('combobox', { name: 'Voce' })).toBeNull();

    await fireEvent.press(engine);
    await fireEvent.press(
      screen.getByRole('radio', { name: 'Kokoro · pregătit dinainte' }),
    );
    expect(settings().voiceId).toBe(HEART.id);
    expect(tts.warmed).toEqual([HEART.id]);
    expect(screen.getByText(/capitolul se pregătește/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('combobox', { name: 'Voce' }));
    await fireEvent.press(
      screen.getByRole('radio', { name: 'Kokoro · Bella' }),
    );
    expect(settings().voiceId).toBe(BELLA.id);

    await fireEvent.press(screen.getByRole('combobox', { name: 'Motor' }));
    await fireEvent.press(
      screen.getByRole('radio', { name: 'Vocea telefonului' }),
    );
    expect(settings().voiceId).toBe(EN_VOICE.id);
    await fireEvent.press(screen.getByRole('combobox', { name: 'Voce' }));
    expect(screen.queryByText(/ro-1/)).toBeNull();
    expect(
      screen.getByRole('radio', { name: 'Engleză (SUA) · iob' }),
    ).toBeOnTheScreen();
  });

  it('moves speed over the player steps and pitch by 0.05', async () => {
    const { settings } = await show();
    await step('Viteză implicită', 'increment');
    expect(settings().defaultRate).toBe(1.25);
    expect(screen.getByText('1.25×')).toBeOnTheScreen();
    await step('Ton', 'decrement');
    expect(settings().pitch).toBe(0.95);
    expect(screen.getByText('Mai grav')).toBeOnTheScreen();
  });

  it('turns the reading switches on and off', async () => {
    const { settings } = await show();
    await fireEvent(
      screen.getByRole('switch', { name: 'Evidențiază fraza citită' }),
      'valueChange',
      false,
    );
    await fireEvent(
      screen.getByRole('switch', {
        name: 'Sari peste antete și nr. de pagină',
      }),
      'valueChange',
      false,
    );
    await fireEvent(
      screen.getByRole('switch', { name: 'Redare în fundal' }),
      'valueChange',
      false,
    );
    expect(settings()).toMatchObject({
      highlightSentence: false,
      skipHeadersFooters: false,
      backgroundPlayback: false,
    });
  });

  it('says the headers switch applies to new imports', async () => {
    await show();
    expect(
      screen.getByText(/Se aplică la importurile noi\.$/),
    ).toBeOnTheScreen();
  });

  it('picks the text size with the chips the player menu names', async () => {
    const { settings } = await show();
    expect(screen.getByRole('radio', { name: 'Medie' })).toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: 'Mare' }));
    expect(settings().fontScale).toBe(2);
    expect(screen.getByRole('radio', { name: 'Mare' })).toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: 'Mică' }));
    expect(settings().fontScale).toBe(0);
  });

  it('stores the reading changes once, 500 ms after the last one', async () => {
    jest.useFakeTimers();
    try {
      const { services } = await show();
      const save = jest.spyOn(services.settingsRepository, 'saveSettings');
      await fireEvent.press(screen.getByRole('radio', { name: 'Mare' }));
      await fireEvent(
        screen.getByRole('switch', { name: 'Redare în fundal' }),
        'valueChange',
        false,
      );
      await act(() => jest.advanceTimersByTime(499));
      expect(save).not.toHaveBeenCalled();
      await act(() => jest.advanceTimersByTime(1));
      expect(save).toHaveBeenCalledTimes(1);
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({ fontScale: 2, backgroundPlayback: false }),
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it('has the player speak a sample with the chosen voice, speed and pitch', async () => {
    const { tts } = await show();
    await step('Viteză implicită', 'increment');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Ascultă o mostră' }));
    });
    expect(tts.last?.text).toBe(SAMPLE);
    expect(tts.last?.options).toMatchObject({
      voiceId: 'en-1',
      language: 'en-US',
      rate: 1.25,
      pitch: 1,
    });
  });

  it('explains how to get a voice when the phone has no English one', async () => {
    const { tts } = await show([RO_VOICE]);
    expect(
      await screen.findByText(/Nicio voce engleză pe telefon/),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Ascultă o mostră' }),
    ).toBeDisabled();
    expect(tts.spoken).toEqual([]);
  });
});
