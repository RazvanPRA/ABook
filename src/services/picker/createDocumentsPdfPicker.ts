import {
  errorCodes,
  isErrorWithCode,
  pick,
  types,
} from '@react-native-documents/picker';
import type { BackupPicker, PdfPicker, PickedDocument } from './types';

/** Shown when the provider gives no name (rare: some cloud providers). */
export const FALLBACK_PDF_NAME = 'document.pdf';
export const FALLBACK_BACKUP_NAME = 'abook-backup.json';

/** A `.json` some providers label generically; the backup is checked whole after picking anyway. */
const BACKUP_TYPES = [types.json, 'application/octet-stream'];

type PickFn = typeof pick;

/** One document of `type`, or `null` when the user closed the picker. */
async function pickOne(
  pickFn: PickFn,
  type: string[],
  fallbackName: string,
): Promise<PickedDocument | null> {
  try {
    const [file] = await pickFn({ type });
    return toPickedDocument(file, fallbackName);
  } catch (error) {
    if (
      isErrorWithCode(error) &&
      error.code === errorCodes.OPERATION_CANCELED
    ) {
      return null;
    }
    throw error;
  }
}

/**
 * `PdfPicker` over `@react-native-documents/picker` (import mode). The app copies the picked URI
 * into its own storage itself (`BookRepository.storePdf`), so no `keepLocalCopy` cache copy is
 * made. `pick` is injectable for tests.
 */
export function createDocumentsPdfPicker(pickFn: PickFn = pick): PdfPicker {
  return {
    pickPdf: () => pickOne(pickFn, [types.pdf], FALLBACK_PDF_NAME),
  };
}

/** `BackupPicker` over the same picker: a JSON file, read through its URI (M7 step 8). */
export function createDocumentsBackupPicker(
  pickFn: PickFn = pick,
): BackupPicker {
  return {
    pickBackup: () => pickOne(pickFn, BACKUP_TYPES, FALLBACK_BACKUP_NAME),
  };
}

function toPickedDocument(
  file: { uri: string; name: string | null; size: number | null } | undefined,
  fallbackName: string,
): PickedDocument | null {
  if (!file) {
    return null;
  }
  return {
    name: file.name?.trim() || fallbackName,
    uri: file.uri,
    sizeBytes: file.size ?? 0,
  };
}
