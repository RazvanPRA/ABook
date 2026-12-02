import { createTimeSlicer, noSlice } from '../timeSlicer';

/** A clock moved by hand and a pause that only counts. */
function setup(budgetMs = 50) {
  let time = 0;
  const pause = jest.fn(() => Promise.resolve());
  const slice = createTimeSlicer({ budgetMs, now: () => time, pause });
  return {
    slice,
    pause,
    work: (ms: number) => {
      time += ms;
    },
  };
}

describe('createTimeSlicer', () => {
  it('does not pause while the work stays within the budget', async () => {
    const { slice, pause, work } = setup();
    for (let i = 0; i < 4; i += 1) {
      work(10);
      await slice();
    }
    expect(pause).not.toHaveBeenCalled();
  });

  it('pauses once the budget is used, then counts again from the pause', async () => {
    const { slice, pause, work } = setup();
    for (let i = 0; i < 10; i += 1) {
      work(20);
      await slice();
    }
    // 20, 40, 60 → pause; 20, 40, 60 → pause; 20, 40, 60 → pause; 20
    expect(pause).toHaveBeenCalledTimes(3);
  });

  it('pauses after every unit longer than the budget', async () => {
    const { slice, pause, work } = setup();
    work(120);
    await slice();
    work(120);
    await slice();
    expect(pause).toHaveBeenCalledTimes(2);
  });

  it('yields to the event loop by default', async () => {
    jest.useFakeTimers();
    let time = 0;
    const slice = createTimeSlicer({ budgetMs: 1, now: () => time });
    time = 5;
    let done = false;
    const pending = slice().then(() => {
      done = true;
    });
    await Promise.resolve();
    expect(done).toBe(false);
    jest.runOnlyPendingTimers();
    await pending;
    expect(done).toBe(true);
    jest.useRealTimers();
  });
});

it('noSlice never waits', async () => {
  await expect(noSlice()).resolves.toBeUndefined();
});
