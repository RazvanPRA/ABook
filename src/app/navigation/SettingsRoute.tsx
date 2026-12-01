import React, { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { SettingsScreen } from '@/features/settings';

/** Counts the times the tab is focused, so Settings reads the storage sizes again (M7 step 4). */
export function SettingsRoute() {
  const [visit, setVisit] = useState(0);
  useFocusEffect(
    useCallback(() => {
      setVisit(count => count + 1);
    }, []),
  );
  return <SettingsScreen visit={visit} />;
}
