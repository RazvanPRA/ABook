import React, { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { SettingsScreen } from '@/features/settings';
import { useBackupRestore } from '../providers/BackupRestoreProvider';

/**
 * Counts the times the tab is focused, so Settings reads the storage sizes again (M7 step 4), and
 * hands the screen the session's restore (step 8).
 */
export function SettingsRoute() {
  const [visit, setVisit] = useState(0);
  const restore = useBackupRestore();
  useFocusEffect(
    useCallback(() => {
      setVisit(count => count + 1);
    }, []),
  );
  return (
    <SettingsScreen visit={visit} onRestoreBackup={restore ?? undefined} />
  );
}
