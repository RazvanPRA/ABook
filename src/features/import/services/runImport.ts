import { bookUpserted } from '@/features/library';
import type { StoredPdf } from '@/repositories';
import type { PdfDocument } from '@/services/pdf';
import type { OutlineItem } from '@/services/text';
import { READING_LANGUAGE, type BookId, type BookMeta } from '@/shared/domain';
import { pickCoverColor } from '@/shared/theme';
import { perfLog } from '@/shared/utils';
import type { ImportContext } from '../model/dependencies';
import type { PickedFile } from '../model/types';
import {
  documentOpened,
  importFinished,
  savingStarted,
} from '../state/importSlice';
import { throwIfCancelled } from './cancellation';
import { copyPdf } from './copyPdf';
import { extractChapters } from './extractChapters';
import { formPatch } from './formPatch';
import { START, type ResumePoint } from './resumePoint';

export interface ImportTarget {
  readonly bookId: BookId;
  readonly stored: StoredPdf;
}

/**
 * Imports a picked PDF: copy and duplicate check, then (unless it is a duplicate, which waits for
 * the user) the book itself. Returns the id, and whether the import waits on a duplicate.
 */
export async function runImport(
  context: ImportContext,
  file: PickedFile,
): Promise<{ bookId: BookId; waitsOnDuplicate: boolean }> {
  const copied = await copyPdf(context, file);
  if (!copied.duplicate) {
    await importBook(context, copied);
  }
  return { bookId: copied.bookId, waitsOnDuplicate: copied.duplicate };
}

/**
 * The book from its copied file, in the storage write order: `meta` (`processing`) → for each
 * chapter as it completes: chunk, toc, `processedPages` → `meta` (`ready`). Also the path of a
 * kept duplicate. Stops with `ImportCancelledError` at the next step after a cancel.
 */
export async function importBook(
  context: ImportContext,
  { bookId, stored }: ImportTarget,
): Promise<void> {
  await createProcessingBook(context, { bookId, stored });
  throwIfCancelled(context);
  await continueBook(context, { bookId, path: stored.path, resume: START });
}

export interface BookInProgress {
  readonly bookId: BookId;
  /** The app's copy of the PDF. */
  readonly path: string;
  readonly resume: ResumePoint;
}

/** Opens the copy, extracts the chapters after `resume` and marks the book `ready`. */
export async function continueBook(
  context: ImportContext,
  { bookId, path, resume }: BookInProgress,
): Promise<void> {
  const began = context.now().getTime();
  const { document, outline } = await openDocument(context, { bookId, path });
  throwIfCancelled(context);
  const toc = await extractChapters(context, {
    bookId,
    document,
    outline,
    resume,
  });
  throwIfCancelled(context);
  context.dispatch(savingStarted());
  const meta = await context.bookRepository.updateMeta(bookId, {
    ...formPatch(context.getForm()),
    status: 'ready',
    processedPages: document.pageCount,
    chapterCount: toc.length,
    sentenceCount: toc.reduce((sum, chapter) => sum + chapter.sentenceCount, 0),
  });
  if (meta) {
    context.dispatch(bookUpserted(meta));
  }
  context.dispatch(importFinished());
  // M8: the whole extraction, from opening the copy (off unless launched for measuring)
  perfLog.mark('import', {
    pages: document.pageCount,
    from: resume.fromPage,
    ms: context.now().getTime() - began,
  });
}

/** Writes the `processing` meta; the book shows in the library from here. */
async function createProcessingBook(
  context: ImportContext,
  { bookId, stored }: ImportTarget,
): Promise<void> {
  const { title, keepAudio } = context.getForm();
  const meta: BookMeta = {
    id: bookId,
    title,
    author: '',
    language: READING_LANGUAGE,
    fileUri: stored.path,
    fileSizeBytes: stored.sizeBytes,
    pageCount: 0,
    chapterCount: 0,
    sentenceCount: 0,
    status: 'processing',
    processedPages: 0,
    importedAt: context.now().toISOString(),
    coverColor: pickCoverColor(bookId),
    fingerprint: stored.fingerprint,
    failure: null,
    keepAudio,
  };
  await context.bookRepository.createBook(meta);
  context.dispatch(bookUpserted(meta));
}

/** Opens the copy, prefills the form from its metadata and records the page count. */
async function openDocument(
  context: ImportContext,
  { bookId, path }: Pick<BookInProgress, 'bookId' | 'path'>,
): Promise<{ document: PdfDocument; outline: OutlineItem[] }> {
  const { bookRepository, pdfExtractor } = context;
  const document = await pdfExtractor.open(path);
  const outline = await pdfExtractor.getOutline();
  const { pageCount, info } = document;
  context.dispatch(documentOpened({ pageCount, ...info }));
  const meta = await bookRepository.updateMeta(bookId, {
    ...formPatch(context.getForm()),
    pageCount,
  });
  if (meta) {
    context.dispatch(bookUpserted(meta));
  }
  return { document, outline };
}
