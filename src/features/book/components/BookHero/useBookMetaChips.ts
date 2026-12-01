import { useTranslation } from 'react-i18next';
import { READING_LANGUAGE, type BookMeta } from '@/shared/domain';
import { useByteUnits } from '@/shared/i18n';
import { romanianPlural } from '@/shared/utils';
import { formatBookMeta } from '../../services/formatBookMeta';

/** The translated metadata chips of a book; "Fără PDF" in place of the size once it is gone. */
export function useBookMetaChips(book: BookMeta, hasPdf: boolean): string[] {
  const { t } = useTranslation();
  const bytes = useByteUnits();
  return formatBookMeta(
    { ...book, hasPdf },
    {
      pages: count => t(`format.pages.${romanianPlural(count)}`, { count }),
      bytes,
      language: t(`book.languages.${READING_LANGUAGE}`),
      offline: t('book.offline'),
      noPdf: t('book.noPdf'),
    },
  );
}
