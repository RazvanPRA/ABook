import React from 'react';
import { useTranslation } from 'react-i18next';
import type { Chapter, ChapterIndex, Progress } from '@/shared/domain';
import { AppText, Section } from '@/shared/ui';
import type { ChapterAudio } from '../../services/chapterAudio';
import { deriveChapterStatus } from '../../services/deriveChapterStatus';
import { ChapterRow } from './ChapterRow';

interface ChapterListProps {
  toc: readonly Chapter[];
  progress: Progress | null;
  /** Each chapter's audio, in toc order (M9 step 6d); `null` for a voice that isn't Kokoro. */
  audio: readonly ChapterAudio[] | null;
  onPlay: (index: ChapterIndex) => void;
}

/** The table of contents, as far as the import saved it. */
export function ChapterList({
  toc,
  progress,
  audio,
  onPlay,
}: ChapterListProps) {
  const { t } = useTranslation();
  return (
    <Section title={t('book.chapters.title')}>
      {toc.length === 0 ? (
        <AppText color="textMuted">{t('book.chapters.empty')}</AppText>
      ) : null}
      {toc.map(chapter => (
        <ChapterRow
          key={chapter.index}
          chapter={chapter}
          status={deriveChapterStatus(chapter, progress)}
          audio={audio?.[chapter.index]}
          onPlay={onPlay}
        />
      ))}
    </Section>
  );
}
