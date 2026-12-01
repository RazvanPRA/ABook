import { createNativeFileSharer } from '../createNativeFileSharer';

describe('createNativeFileSharer', () => {
  it('opens the share sheet with the file as a file:// URL, its name and type', async () => {
    const open = jest.fn(async () => ({ success: true, message: '' }));
    await createNativeFileSharer({ open }).share({
      path: '/data/user/0/com.abook/cache/abook-backup-2026-12-01.json',
      mimeType: 'application/json',
      title: 'Backup ABook',
    });
    expect(open).toHaveBeenCalledWith({
      url: 'file:///data/user/0/com.abook/cache/abook-backup-2026-12-01.json',
      type: 'application/json',
      filename: 'abook-backup-2026-12-01.json',
      title: 'Backup ABook',
      failOnCancel: false,
    });
  });

  it('rejects when the sheet cannot open', async () => {
    const open = jest.fn(async () => {
      throw new Error('no activity');
    });
    await expect(
      createNativeFileSharer({ open }).share({
        path: '/cache/x.json',
        mimeType: 'application/json',
        title: 'Backup ABook',
      }),
    ).rejects.toThrow('no activity');
  });
});
