import { cancelImportOf } from '@/features/import';
import { selectBooksInOrder } from '@/features/library';
import { flushSettings } from '@/features/settings';
import type { CheckedBackup } from '@/repositories';
import type { AppServices } from '../dependencies';
import type { AppStore } from '../store';

/**
 * Writes a checked backup over the library (M7 decisions 8–9). Before writing, nothing of the old
 * session may write again: pending settings are stored, the player lets go of every book (its last
 * position drained; prepared audio kept) and every import is cancelled. After writing, the audio
 * of books that are gone is removed. The caller then builds a new session, whose boot sweeps
 * orphans and fails `processing` books that have no PDF.
 */
export async function restoreLibrary(
  store: AppStore,
  services: Pick<AppServices, 'bookRelease' | 'backupRepository' | 'ttsEngine'>,
  backup: CheckedBackup,
): Promise<void> {
  await store.dispatch(flushSettings());
  for (const { id } of selectBooksInOrder(store.getState())) {
    await services.bookRelease.release(id, 'restarted');
    await store.dispatch(cancelImportOf(id));
  }
  await services.backupRepository.restore(backup.entries);
  services.ttsEngine.keepPrepared(backup.summary.bookIds);
}
