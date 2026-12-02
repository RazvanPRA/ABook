import React from 'react';
import { useTranslation } from 'react-i18next';
import type { Chapter, ChapterIndex, Progress } from '@/shared/domain';
import { AppText, Section } from '@/shared/ui';
import { deriveChapterStatus } from '../../services/deriveChapterStatus';
import { ChapterRow } from './ChapterRow';

interface ChapterListProps {
  toc: readonly Chapter[];
  progress: Progress | null;
  /** Chapters whose audio is on disk, from the first (M9); 0 for a live voice. */
  audioReady: number;
  onPlay: (index: ChapterIndex) => void;
}

/** The table of contents, as far as the import saved it. */
export function ChapterList({
  toc,
  progress,
  audioReady,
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
          audioReady={chapter.index < audioReady}
          onPlay={onPlay}
        />
      ))}
    </Section>
  );
}
