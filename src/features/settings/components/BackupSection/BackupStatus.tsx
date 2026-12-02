import React from 'react';
import { AppText } from '@/shared/ui';

export interface BackupStatusProps {
  /** What the backup is doing; nothing is shown without it. */
  text: string | null;
}

/**
 * The line under a backup button while it works (M8 step 5): checking a big backup takes seconds,
 * and TalkBack hears it once, politely.
 */
export function BackupStatus({ text }: BackupStatusProps) {
  if (text === null) {
    return null;
  }
  return (
    <AppText
      variant="caption"
      color="textMuted"
      accessibilityLiveRegion="polite"
      testID="backup-status"
    >
      {text}
    </AppText>
  );
}
