import type { BackupPicker, PickedDocument } from '../types';

/** A `BackupPicker` for tests: `next(file)` sets what the next pick returns (`null`: closed). */
export class FakeBackupPicker implements BackupPicker {
  picks = 0;
  private result: PickedDocument | null = null;

  next(file: PickedDocument | null): void {
    this.result = file;
  }

  async pickBackup(): Promise<PickedDocument | null> {
    this.picks += 1;
    return this.result;
  }
}
