import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Snackbar } from '@/shared/ui';
import type { BookmarkNotice } from '../../hooks/usePlayerBookmarks';
import { preparingMinutes } from '../../services/preparingMinutes';
import type { Preparing } from '../../services/session';
import type { VoiceNotice } from '../../state/selectors';

/** Long enough to read it. */
export const VOICE_NOTICE_MS = 6000;

const VOICE_MESSAGES = {
  replaced: 'player.voiceReplaced',
  model: 'player.voiceFallback.model',
  slow: 'player.voiceFallback.slow',
} as const satisfies Record<VoiceNotice, string>;

interface PlayerNoticesProps {
  bookmark: BookmarkNotice | null;
  voice: VoiceNotice | null;
  /** Stays while a voice prepared ahead waits for its lead, or the bridge voice reads meanwhile. */
  preparing: Preparing | null;
  onVoiceShown: () => void;
}

/** Short messages over the bottom of the text: the bookmark's first, then the preparation's, then the voice's. */
export function PlayerNotices({
  bookmark,
  voice,
  preparing,
  onVoiceShown,
}: PlayerNoticesProps) {
  const { t } = useTranslation();
  useEffect(() => {
    if (voice === null) {
      return undefined;
    }
    const timer = setTimeout(onVoiceShown, VOICE_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [voice, onVoiceShown]);
  if (bookmark !== null) {
    return <Snackbar message={t(`player.bookmark.${bookmark}`)} />;
  }
  if (preparing !== null) {
    return (
      <Snackbar
        message={t(
          preparing.bridged ? 'player.bridging' : 'player.preparing',
          preparingMinutes(preparing),
        )}
      />
    );
  }
  return voice === null ? null : (
    <Snackbar message={t(VOICE_MESSAGES[voice])} />
  );
}
