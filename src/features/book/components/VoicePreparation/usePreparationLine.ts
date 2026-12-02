import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { formatDuration } from '@/shared/utils';
import type { WholeBook } from '../../hooks/useWholeBook';
import type { WholeBookState } from '../../services/wholeBookState';

/** "Pregătește toată cartea", on demand while charging (M6 step 7). */
function manualLine(t: TFunction, state: WholeBookState): string {
  switch (state.type) {
    case 'idle':
      return t('book.prepare.hint');
    case 'done':
      return t('book.prepare.done');
    case 'full':
      return t('book.prepare.full');
    case 'working':
      return t(
        state.working ? 'book.prepare.working' : 'book.prepare.waiting',
        { percent: state.percent },
      );
  }
}

/** A kept book, prepared by the queue on battery too (M9). */
function keptLine(t: TFunction, audio: WholeBook): string {
  const { state, chapters } = audio;
  const { ready, total, needed } = chapters;
  if (state.type !== 'working') {
    return t(`book.keep.${state.type === 'idle' ? 'queued' : state.type}`);
  }
  if (state.lowBattery) {
    return t('book.keep.lowBattery', { ready, total });
  }
  if (!chapters.listenable) {
    return t('book.keep.preparing', { ready, needed });
  }
  const time = formatDuration(audio.aheadMs / 1000, {
    hour: t('format.duration.hour'),
    minute: t('format.duration.minute'),
    lessThanMinute: t('format.duration.lessThanMinute'),
  });
  return t('book.keep.ready', { ready, total, time });
}

/** The line under the voice preparation's controls, in whichever state it is. */
export function usePreparationLine(audio: WholeBook): string {
  const { t } = useTranslation();
  return audio.kept ? keptLine(t, audio) : manualLine(t, audio.state);
}
