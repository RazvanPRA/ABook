import {
  createLocalBackupRepository,
  createLocalBookRepository,
  createLocalBootRepository,
  createLocalProgressRepository,
  createLocalSettingsRepository,
  createLocalStorageRepository,
  type AppDependencies,
  type BookStores,
  type BootRepository,
} from '@/repositories';
import {
  createWebViewPdfExtractor,
  createWebViewTransport,
  type PdfTextExtractor,
  type WebViewTransport,
} from '@/services/pdf';
import { createBookRelease, type BookRelease } from '@/services/bookRelease';
import {
  createDocumentsBackupPicker,
  createDocumentsPdfPicker,
  type BackupPicker,
  type PdfPicker,
} from '@/services/picker';
import { createNativeFileSharer, type FileSharer } from '@/services/share';
import {
  createNativePlaybackNotifier,
  createNativeTtsEngine,
  type PlaybackNotifier,
  type TtsEngine,
} from '@/services/tts';
import {
  createAsyncStorageKeyValueStore,
  createReactNativeFsFileStore,
} from '@/storage';

/**
 * What thunks get as `extra`: the repositories plus the services that need wiring. Repositories
 * can't see services, so the PDF extractor is added here, not in `AppDependencies`; a feature
 * declares the part it uses (e.g. `AppDependencies & { pdfExtractor }`).
 */
export interface FeatureDependencies extends AppDependencies {
  pdfExtractor: PdfTextExtractor;
  pdfPicker: PdfPicker;
  backupPicker: BackupPicker;
  fileSharer: FileSharer;
  ttsEngine: TtsEngine;
  playbackNotifier: PlaybackNotifier;
  bookRelease: BookRelease;
}

/** Everything the app wires: what features get plus what only `app/` uses. */
export interface AppServices extends FeatureDependencies {
  bootRepository: BootRepository;
  /** The raw stores, for dev tools in `app/dev` only (abook://dev/storage). */
  stores: BookStores;
  /** The extractor's WebView side, rendered by `PdfExtractorHost`. */
  pdfTransport: WebViewTransport;
}

/** The only place where implementations are bound to interfaces (PROMPT §3). */
export const createAppServices = (
  stores: BookStores = {
    kv: createAsyncStorageKeyValueStore(),
    files: createReactNativeFsFileStore(),
  },
): AppServices => {
  const pdfTransport = createWebViewTransport();
  return {
    bookRepository: createLocalBookRepository(stores),
    backupRepository: createLocalBackupRepository(stores),
    progressRepository: createLocalProgressRepository(stores),
    settingsRepository: createLocalSettingsRepository(stores),
    storageRepository: createLocalStorageRepository(stores),
    bootRepository: createLocalBootRepository(stores),
    pdfExtractor: createWebViewPdfExtractor({
      transport: pdfTransport,
      readChunk: (path, offset, length) =>
        stores.files.readBase64(path, offset, length),
    }),
    pdfPicker: createDocumentsPdfPicker(),
    backupPicker: createDocumentsBackupPicker(),
    fileSharer: createNativeFileSharer(),
    ttsEngine: createNativeTtsEngine(),
    playbackNotifier: createNativePlaybackNotifier(),
    bookRelease: createBookRelease(),
    stores,
    pdfTransport,
  };
};

let appServices: AppServices | undefined;

/** The real services, created once on first use. */
export const getAppServices = (): AppServices => {
  appServices ??= createAppServices();
  return appServices;
};

/** Features see only the interfaces; the boot repository and the raw stores stay in `app/`. */
export const featureDependencies = ({
  bookRepository,
  backupRepository,
  progressRepository,
  settingsRepository,
  storageRepository,
  pdfExtractor,
  pdfPicker,
  backupPicker,
  fileSharer,
  ttsEngine,
  playbackNotifier,
  bookRelease,
}: AppServices): FeatureDependencies => ({
  bookRepository,
  backupRepository,
  progressRepository,
  settingsRepository,
  storageRepository,
  pdfExtractor,
  pdfPicker,
  backupPicker,
  fileSharer,
  ttsEngine,
  playbackNotifier,
  bookRelease,
});
