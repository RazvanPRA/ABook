import type { ThunkAction, UnknownAction } from '@reduxjs/toolkit';
import type { BackupRepository } from '@/repositories';
import type { FileSharer } from '@/services/share';
import { logger } from '@/shared/utils';

/** What the backup section uses of `extra`. */
export interface BackupDependencies {
  backupRepository: Pick<BackupRepository, 'exportTo'>;
  fileSharer: FileSharer;
}

type BackupThunk<Result> = ThunkAction<
  Promise<Result>,
  unknown,
  BackupDependencies,
  UnknownAction
>;

const BACKUP_MIME_TYPE = 'application/json';

/**
 * "Exportă backup": writes the backup to the app's cache, then opens the share sheet on it (M7
 * decision 1). `false` when it couldn't be written or shared.
 */
export const exportBackup =
  (title: string, now: () => Date = () => new Date()): BackupThunk<boolean> =>
  async (_dispatch, _getState, extra) => {
    try {
      const { path } = await extra.backupRepository.exportTo(now());
      await extra.fileSharer.share({ path, mimeType: BACKUP_MIME_TYPE, title });
      return true;
    } catch (error) {
      logger.warn('settings: the backup could not be exported', error);
      return false;
    }
  };
