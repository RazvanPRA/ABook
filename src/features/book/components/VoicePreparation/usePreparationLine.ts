import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { formatDuration } from '@/shared/utils';
import type { WholeBook } from '../../hooks/useWholeBook';

/** How far the book's audio is for the saved Kokoro voice (M9, step 6d). */
function autoLine(t: TFunction, audio: WholeBook): string {
  const { state, chapters } = audio;
  const { ready, total, needed } = chapters;
  if (state.type !== 'working') {
    return t(`book.auto.${state.type === 'idle' ? 'queued' : state.type}`);
  }
  if (state.lowBattery) {
    return t('book.auto.lowBattery', { ready, total });
  }
  if (!chapters.listenable) {
    return t('book.auto.preparing', { ready, needed });
  }
  const time = formatDuration(audio.aheadMs / 1000, {
    hour: t('format.duration.hour'),
    minute: t('format.duration.minute'),
    lessThanMinute: t('format.duration.lessThanMinute'),
  });
  return t('book.auto.ready', { ready, total, time });
}

/** The Kokoro voices holding the book, and the other one being prepared now (M9 step 6d). */
function voicesLines(t: TFunction, audio: WholeBook): string[] {
  const { voicesDone, otherVoice } = audio;
  if (voicesDone === null || voicesDone.total === 0) {
    return [];
  }
  const lines = [t('book.auto.voices', { ...voicesDone })];
  if (otherVoice !== null) {
    const name =
      voicesDone.names[otherVoice.voiceId] ?? t('book.auto.otherVoiceName');
    const key = otherVoice.working ? 'otherVoice' : 'otherVoicePaused';
    lines.push(t(`book.auto.${key}`, { name, percent: otherVoice.percent }));
  }
  return lines;
}

/** The lines under the voice preparation's message, in whichever state it is. */
export function usePreparationLine(audio: WholeBook) {
  const { t } = useTranslation();
  return {
    /** The saved Kokoro voice's progress; shown only when `audio.shown`. */
    line: autoLine(t, audio),
    voices: voicesLines(t, audio),
  };
}
