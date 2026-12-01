import { A, B, playerApp } from '../__fixtures__/playerApp';
import { restoreLibrary } from '../restore/restoreLibrary';

describe('restoreLibrary', () => {
  it('lets go of every book before writing, then keeps only the backup books audio', async () => {
    const app = await playerApp({ id: A }, { id: B });
    const order: string[] = [];
    const { bookRelease, backupRepository } = app.services;
    jest
      .spyOn(bookRelease, 'release')
      .mockImplementation(async (id, reason) => {
        order.push(`release ${id} ${reason}`);
      });
    jest.spyOn(backupRepository, 'restore').mockImplementation(async () => {
      order.push('restore');
    });
    await restoreLibrary(app.store, app.services, {
      ok: true,
      entries: {},
      summary: { bookIds: [A], exportedAt: '2026-12-01T18:30:00.000Z' },
    });
    expect(order).toEqual([
      expect.stringMatching(/^release .+ restarted$/),
      expect.stringMatching(/^release .+ restarted$/),
      'restore',
    ]);
    expect(app.tts.kept).toEqual([[A]]);
  });
});
