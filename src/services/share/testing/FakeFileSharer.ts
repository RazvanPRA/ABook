import type { FileSharer, SharedFile } from '../types';

/** Records what was shared; `fail` makes the next sheet fail to open. */
export class FakeFileSharer implements FileSharer {
  readonly shared: SharedFile[] = [];
  fail = false;

  async share(file: SharedFile): Promise<void> {
    if (this.fail) {
      this.fail = false;
      throw new Error('The share sheet did not open');
    }
    this.shared.push(file);
  }
}
