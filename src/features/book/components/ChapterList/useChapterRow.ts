import { useTranslation } from 'react-i18next';
import type { Chapter } from '@/shared/domain';
import type { ColorToken } from '@/shared/theme';
import type { IconName, ListRowTone } from '@/shared/ui';
import type { ChapterAudio } from '../../services/chapterAudio';
import { chapterTitle } from '../../services/chapterTitle';
import type { ChapterStatus } from '../../services/deriveChapterStatus';

interface ChapterLook {
  tone: ListRowTone;
  icon: IconName;
  iconColor: ColorToken;
  pagesColor: ColorToken;
}

/** How each status looks (mockup 03). */
const LOOKS: Record<ChapterStatus, ChapterLook> = {
  done: {
    tone: 'muted',
    icon: 'check',
    iconColor: 'success',
    pagesColor: 'textMuted',
  },
  current: {
    tone: 'active',
    icon: 'headphones',
    iconColor: 'accent',
    pagesColor: 'accent',
  },
  pending: {
    tone: 'default',
    icon: 'square',
    iconColor: 'textMuted',
    pagesColor: 'textMuted',
  },
};

/** A chapter row's texts and look: "Partea a II-a, paginile 22–43, în curs de ascultare". */
export function useChapterRow(
  chapter: Chapter,
  status: ChapterStatus,
  audio?: ChapterAudio,
) {
  const { t } = useTranslation();
  const { startPage: from, endPage: to } = chapter;
  const single = from === to;
  const title = chapterTitle(chapter, number =>
    t('book.chapters.untitled', { number }),
  );
  const pagesLabel = single
    ? t('book.chapters.pageLabel', { from })
    : t('book.chapters.pagesLabel', { from, to });
  const pages = single
    ? t('book.chapters.page', { from })
    : t('book.chapters.pages', { from, to });
  const statusLabel = t(`book.chapters.status.${status}`);
  return {
    title,
    pages: audio
      ? t(`book.chapters.audio.${audio.type}`, { pages, ...audio })
      : pages,
    label: [
      title,
      pagesLabel,
      statusLabel,
      ...(audio
        ? [t(`book.chapters.audioLabel.${audio.type}`, { ...audio })]
        : []),
    ].join(', '),
    look: LOOKS[status],
  };
}
