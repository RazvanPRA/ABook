import { AppState, type AppStateStatus } from 'react-native';
import { renderHook } from '@testing-library/react-native';
import { perfLog } from '@/shared/utils';
import { usePerfLaunch } from '../usePerfLaunch';
import { STALL_TICK_MS, useStallTicker } from '../useStallTicker';

let appState: AppStateStatus = 'active';
let enabled = false;
let mark: jest.SpyInstance;
let markOnce: jest.SpyInstance;

beforeEach(() => {
  jest.useFakeTimers();
  enabled = false;
  // The app-wide log stays off for the rest of the suite: only its switch is faked
  jest.spyOn(perfLog, 'enable').mockImplementation(() => {
    enabled = true;
  });
  jest.spyOn(perfLog, 'isEnabled').mockImplementation(() => enabled);
  mark = jest.spyOn(perfLog, 'mark').mockImplementation(() => {});
  markOnce = jest.spyOn(perfLog, 'markOnce').mockImplementation(() => {});
  appState = 'active';
  Object.defineProperty(AppState, 'currentState', {
    configurable: true,
    get: () => appState,
  });
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

/** The JS thread is busy for `ms`: the clock moves on, the next tick comes late. */
const busy = (ms: number) => {
  jest.setSystemTime(Date.now() + ms);
  jest.advanceTimersByTime(STALL_TICK_MS);
};

describe('usePerfLaunch', () => {
  it('a normal launch turns nothing on and ticks nothing', async () => {
    await renderHook(() => usePerfLaunch(false));
    busy(500);
    expect(perfLog.enable).not.toHaveBeenCalled();
    expect(markOnce).not.toHaveBeenCalled();
    expect(mark).not.toHaveBeenCalled();
  });

  it('a perf launch turns the log on, marks jsStart once and starts the stall ticker', async () => {
    const { rerender } = await renderHook(() => usePerfLaunch(true));
    await rerender({});
    expect(perfLog.enable).toHaveBeenCalledTimes(1);
    expect(markOnce.mock.calls).toEqual([['jsStart']]);
    busy(300);
    expect(mark).toHaveBeenCalledWith('stall', {
      ms: 300 + STALL_TICK_MS,
    });
  });
});

describe('useStallTicker', () => {
  it('logs nothing for ticks on time or short delays', async () => {
    await renderHook(() => useStallTicker(true));
    jest.advanceTimersByTime(STALL_TICK_MS * 20);
    busy(80);
    expect(mark).not.toHaveBeenCalled();
  });

  it('logs nothing while the app is not in the foreground', async () => {
    await renderHook(() => useStallTicker(true));
    appState = 'background';
    busy(5_000);
    expect(mark).not.toHaveBeenCalled();
  });

  it('starts measuring again when the app comes back, so the time away is no stall', async () => {
    const listen = jest.spyOn(AppState, 'addEventListener');
    await renderHook(() => useStallTicker(true));
    const onChange = listen.mock.lastCall?.[1] as (s: AppStateStatus) => void;
    jest.setSystemTime(Date.now() + 60_000);
    onChange('active');
    jest.advanceTimersByTime(STALL_TICK_MS);
    expect(mark).not.toHaveBeenCalled();
  });

  it('stops ticking when unmounted', async () => {
    const { unmount } = await renderHook(() => useStallTicker(true));
    await unmount();
    busy(500);
    expect(mark).not.toHaveBeenCalled();
  });
});
