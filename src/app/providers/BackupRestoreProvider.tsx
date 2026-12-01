import React, {
  createContext,
  useContext,
  type PropsWithChildren,
} from 'react';
import type { CheckedBackup } from '@/repositories';

export type RestoreBackup = (backup: CheckedBackup) => Promise<void>;

const BackupRestoreContext = createContext<RestoreBackup | null>(null);

/** The session's restore (M7 step 8), for the Settings route to hand to the screen. */
export function BackupRestoreProvider({
  restore,
  children,
}: PropsWithChildren<{ restore: RestoreBackup }>) {
  return (
    <BackupRestoreContext.Provider value={restore}>
      {children}
    </BackupRestoreContext.Provider>
  );
}

/** `null` outside a session (screens rendered alone in tests). */
export const useBackupRestore = (): RestoreBackup | null =>
  useContext(BackupRestoreContext);
