import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { selectSettings, SettingsScreen } from '@/features/settings';
import { EN_VOICE, RO_VOICE } from '@/services/tts/testing';
import { fakeApp } from '../__fixtures__/fakeApp';
import { I18nProvider } from '../providers/I18nProvider';
import { StoreProvider } from '../providers/StoreProvider';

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
      await screen.findByRole('combobox', { name: 'Voce sistem' }),
    ).toBeOnTheScreen();
    expect(screen.getByText('1.0×')).toBeOnTheScreen();
    expect(screen.getByText('Normal')).toBeOnTheScreen();
  });

  it('lists Automată and the English voices only, and stores the chosen one', async () => {
    const { settings } = await show();
    await fireEvent.press(
      await screen.findByRole('combobox', { name: 'Voce sistem' }),
    );
    expect(screen.getByRole('radio', { name: 'Automată' })).toBeOnTheScreen();
    expect(screen.queryByText(/ro-1/)).toBeNull();
    await fireEvent.press(
      screen.getByRole('radio', { name: 'Engleză (SUA) · standard' }),
    );
    expect(settings().voiceId).toBe('en-1');

    await fireEvent.press(
      screen.getByRole('combobox', { name: 'Voce sistem' }),
    );
    await fireEvent.press(screen.getByRole('radio', { name: 'Automată' }));
    expect(settings().voiceId).toBeNull();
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
      screen.getByRole('switch', { name: 'Redare în fundal' }),
      'valueChange',
      false,
    );
    expect(settings()).toMatchObject({
      highlightSentence: false,
      backgroundPlayback: false,
    });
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
