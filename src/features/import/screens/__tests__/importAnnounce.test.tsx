import { AccessibilityInfo } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { logger } from '@/shared/utils';
import { PICKED, book } from '../../__fixtures__/importSetup';
import {
  createScreenStore,
  renderImportScreen,
} from '../../__fixtures__/renderImportScreen';
import { importFailed } from '../../state/importSlice';

let announce: jest.SpyInstance;
let warn: jest.SpyInstance;
beforeEach(() => {
  announce = jest
    .spyOn(AccessibilityInfo, 'announceForAccessibility')
    .mockImplementation(() => {});
  warn = jest.spyOn(logger, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  announce.mockRestore();
  warn.mockRestore();
});

describe('the end of an import, for a screen reader (M8 step 9)', () => {
  it('is announced once, when the import becomes ready', async () => {
    const setup = createScreenStore({ pages: book(12) });
    setup.picker.next(PICKED);
    await renderImportScreen(setup);
    await fireEvent.press(screen.getByRole('button', { name: 'Alege PDF' }));
    await waitFor(() =>
      expect(setup.store.getState().import.phase).toEqual({ type: 'ready' }),
    );
    expect(announce.mock.calls).toEqual([
      ['Importul s-a terminat. Cartea e gata de ascultat.'],
    ]);
  });

  it('is not announced for a failure, which shows its notice', async () => {
    const setup = createScreenStore();
    await renderImportScreen(setup);
    await act(async () => {
      setup.store.dispatch(importFailed('corrupt'));
    });
    expect(announce).not.toHaveBeenCalled();
  });
});
