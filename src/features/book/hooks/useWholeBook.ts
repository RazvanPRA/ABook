import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { selectSettings } from '@/features/settings';
import { preparedAhead, type PrepareProgress } from '@/services/tts';
import type { BookMeta } from '@/shared/domain';
import { wholeBookState } from '../services/wholeBookState';
import {
  cancelWholeBook,
  prepareWholeBook,
  watchWholeBook,
} from '../state/wholeBookThunks';
import { useBookDispatch } from './useBookDispatch';

/**
 * The whole book's preparation, for a voice prepared ahead (Kokoro) and a fully imported book;
 * `shown` is false otherwise.
 */
export function useWholeBook(book: BookMeta) {
  const { t } = useTranslation();
  const dispatch = useBookDispatch();
  const { voiceId } = useSelector(selectSettings);
  const [progress, setProgress] = useState<PrepareProgress | null>(null);
  const shown = preparedAhead(voiceId) && book.status === 'ready';
  useEffect(
    () => dispatch(watchWholeBook(book.id, setProgress)),
    [dispatch, book.id],
  );
  const start = useCallback(() => {
    dispatch(
      prepareWholeBook(book.id, {
        title: book.title,
        working: t('book.prepare.notice.working'),
        waiting: t('book.prepare.notice.waiting'),
        lowBattery: t('book.prepare.notice.lowBattery'),
        channelName: t('book.prepare.notice.channel'),
      }),
    );
  }, [dispatch, book.id, book.title, t]);
  const stop = useCallback(() => {
    dispatch(cancelWholeBook());
    setProgress(null);
  }, [dispatch]);
  const state = useMemo(() => wholeBookState(progress), [progress]);
  return { shown, state, start, stop };
}
