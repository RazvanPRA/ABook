import { useCallback, useMemo, useState } from 'react';
import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { selectBooksInOrder, type LibraryRootState } from '@/features/library';
import type { BookUsage } from '@/repositories';
import type { BookId } from '@/shared/domain';
import { useByteUnits } from '@/shared/i18n';
import { formatBytes } from '@/shared/utils';
import {
  removeBookPdf,
  type StorageDependencies,
} from '../state/storageThunks';

export interface PdfFileRow {
  id: BookId;
  title: string;
  size: string;
}

type StorageDispatch = ThunkDispatch<
  LibraryRootState,
  StorageDependencies,
  UnknownAction
>;

/** The `ready` books that still have their PDF, in library order (M7 decision 5). */
function pdfRows(
  usage: readonly BookUsage[],
  books: ReturnType<typeof selectBooksInOrder>,
  size: (bytes: number) => string,
): PdfFileRow[] {
  const bytesOf = new Map(usage.map(book => [book.id, book.pdfBytes]));
  return books.flatMap(({ id, title, status }) => {
    const bytes = bytesOf.get(id) ?? null;
    return status === 'ready' && bytes !== null
      ? [{ id, title, size: size(bytes) }]
      : [];
  });
}

/** The PDF rows, and "Șterge PDF-ul" behind a confirmation. */
export function usePdfFiles(usage: readonly BookUsage[]) {
  const { t } = useTranslation();
  const units = useByteUnits();
  const dispatch = useDispatch<StorageDispatch>();
  const books = useSelector(selectBooksInOrder);
  const rows = useMemo(
    () => pdfRows(usage, books, bytes => formatBytes(bytes, units)),
    [usage, books, units],
  );
  const [pending, setPending] = useState<PdfFileRow | null>(null);
  const confirm = useCallback(() => {
    if (pending !== null) {
      dispatch(removeBookPdf(pending.id)).catch(() => false);
    }
    setPending(null);
  }, [dispatch, pending]);
  return {
    rows,
    pending,
    ask: setPending,
    cancel: () => setPending(null),
    confirm,
    lines: pending
      ? [
          t('settings.storage.removePdfSpace', { size: pending.size }),
          t('settings.storage.removePdfKeeps'),
          t('settings.storage.removePdfFinal'),
        ]
      : [],
  };
}
