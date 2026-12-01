import { isPlayOn, playerView } from '../playerView';
import { IDLE, type SessionSnapshot } from '../session';

it.each<[Partial<SessionSnapshot>, boolean, string]>([
  [{}, false, 'empty'],
  [{}, true, 'loading'],
  [{ status: 'loading' }, false, 'loading'],
  [{ status: 'loading', loaded: true }, false, 'text'],
  [{ status: 'loading', waiting: true, loaded: true }, false, 'waiting'],
  [{ status: 'playing', loaded: true }, false, 'text'],
  [{ status: 'paused', loaded: true }, false, 'text'],
  [{ status: 'paused', loaded: false }, false, 'loading'],
  [{ status: 'ended' }, false, 'ended'],
  [{ status: 'ended', incomplete: true }, false, 'incomplete'],
  [{ status: 'error', error: 'speech' }, false, 'speech'],
  [{ status: 'error', error: 'voice' }, false, 'voice'],
  [{ status: 'error', error: 'text' }, false, 'missingText'],
])('%j, opening %s: %s', (session, opening, view) => {
  expect(playerView({ ...IDLE, ...session }, opening)).toBe(view);
});

describe('isPlayOn', () => {
  const off = { status: 'paused', waiting: false, preparing: null } as const;

  it('is on while playing, or waiting to go on by itself', () => {
    expect(isPlayOn(off)).toBe(false);
    expect(isPlayOn({ ...off, status: 'playing' })).toBe(true);
    expect(isPlayOn({ ...off, status: 'loading', waiting: true })).toBe(true);
    expect(
      isPlayOn({
        ...off,
        status: 'loading',
        preparing: { readyMs: 0, neededMs: 1, bridged: false },
      }),
    ).toBe(true);
  });

  it('is off while a chapter loads', () => {
    expect(isPlayOn({ ...off, status: 'loading' })).toBe(false);
  });
});
