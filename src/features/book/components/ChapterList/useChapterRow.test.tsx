import { renderHook } from '@testing-library/react-native';
// Starts i18next with ro.json
import '@/shared/i18n';
import { toChapterIndex, toPageNumber, type Chapter } from '@/shared/domain';
import type { ChapterAudio } from '../../services/chapterAudio';
import type { ChapterStatus } from '../../services/deriveChapterStatus';
import { useChapterRow } from './useChapterRow';

const chapter: Chapter = {
  index: toChapterIndex(2),
  title: 'Partea a III-a',
  startPage: toPageNumber(44),
  endPage: toPageNumber(63),
  sentenceCount: 120,
};

describe('useChapterRow (03-detalii-carte.png)', () => {
  it.each<[ChapterStatus, string, string]>([
    ['done', 'check', 'success'],
    ['current', 'headphones', 'accent'],
    ['pending', 'square', 'textMuted'],
  ])('a %s chapter shows %s in %s', async (status, icon, iconColor) => {
    const { result } = await renderHook(() => useChapterRow(chapter, status));
    expect(result.current.look).toMatchObject({ icon, iconColor });
    expect(result.current.pages).toBe('p. 44–63');
  });

  it.each<[ChapterAudio, string, string]>([
    [{ type: 'ready' }, 'p. 44–63 · audio gata', 'audio pregătit'],
    [
      { type: 'preparing', percent: 45 },
      'p. 44–63 · se pregătește 45%',
      'audio în pregătire, 45%',
    ],
    [
      { type: 'paused', percent: 45 },
      'p. 44–63 · oprit la 45%',
      'audio oprit la 45%',
    ],
    [{ type: 'waiting' }, 'p. 44–63 · în așteptare', 'audio în așteptare'],
  ])('shows the audio of the chapter: %j', async (audio, pages, said) => {
    const { result } = await renderHook(() =>
      useChapterRow(chapter, 'pending', audio),
    );
    expect(result.current.pages).toBe(pages);
    expect(result.current.label).toBe(
      `Partea a III-a, paginile 44–63, neascultat, ${said}`,
    );
  });
});
