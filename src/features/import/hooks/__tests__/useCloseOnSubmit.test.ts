import { renderHook } from '@testing-library/react-native';
import { useCloseOnSubmit } from '../useCloseOnSubmit';

describe('useCloseOnSubmit', () => {
  it('closes once, when the form gets submitted while open', async () => {
    const onClose = jest.fn();
    const { rerender } = await renderHook(
      ({ submitted }: { submitted: boolean }) =>
        useCloseOnSubmit(submitted, onClose),
      { initialProps: { submitted: false } },
    );
    expect(onClose).not.toHaveBeenCalled();
    await rerender({ submitted: true });
    await rerender({ submitted: true });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("doesn't close a screen that opened on a submitted form", async () => {
    const onClose = jest.fn();
    await renderHook(() => useCloseOnSubmit(true, onClose));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes again after a reset and a new submit', async () => {
    const onClose = jest.fn();
    const { rerender } = await renderHook(
      ({ submitted }: { submitted: boolean }) =>
        useCloseOnSubmit(submitted, onClose),
      { initialProps: { submitted: true } },
    );
    await rerender({ submitted: false });
    await rerender({ submitted: true });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
