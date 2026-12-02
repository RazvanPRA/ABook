import { AccessibilityInfo } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';
import { makeMeta } from '@/shared/domain/__fixtures__/books';
import {
  playbackRequested,
  toChapterIndex,
  toSentenceIndex,
} from '@/shared/domain';
import { A, playerApp, sentence } from '../__fixtures__/playerApp';
import { renderPlayerApp } from '../__fixtures__/renderPlayer';

const TITLE = makeMeta(A).title;

async function openAt(index: number) {
  const app = await renderPlayerApp(await playerApp({}));
  await app.run(() =>
    app.store.dispatch(
      playbackRequested({
        bookId: A,
        chapter: toChapterIndex(0),
        sentence: toSentenceIndex(index),
      }),
    ),
  );
  await app.openPlayer();
  return app;
}

let announce: jest.SpyInstance;
let warn: jest.SpyInstance;
beforeEach(() => {
  jest.useFakeTimers();
  announce = jest
    .spyOn(AccessibilityInfo, 'announceForAccessibility')
    .mockImplementation(() => {});
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  announce.mockRestore();
  warn.mockRestore();
  jest.useRealTimers();
});

describe('the current sentence for a screen reader (PROMPT §8, M8 step 9)', () => {
  it('is announced only when asked, through the title’s action', async () => {
    const app = await openAt(2);
    expect(announce).not.toHaveBeenCalled();
    const header = screen.getByRole('header', { name: TITLE });
    expect(header.props.accessibilityActions).toEqual([
      { name: 'titleAction', label: 'Citește fraza curentă' },
    ]);
    await app.run(() =>
      fireEvent(header, 'accessibilityAction', {
        nativeEvent: { actionName: 'titleAction' },
      }),
    );
    expect(announce).toHaveBeenCalledWith(sentence(0, 2));
  });
});
