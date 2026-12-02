import { renderHook } from '@testing-library/react-native';
// Starts i18next with ro.json
import '@/shared/i18n';
import { toChapterIndex, toPageNumber, type Chapter } from '@/shared/domain';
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
});
