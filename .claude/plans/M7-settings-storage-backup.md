# M7 – Settings, storage and backup

Branch: `m7-setari-stocare`, created from `dev` once `m6-voce-neurala` is merged into it. References: `PLAN.md` (M7), `PROMPT.md` §4 and the Settings row in §8, `05-setari.png`, and the skills `audiobook-storage`, `modular-architecture` and `tts-playback-engine` (audio cache).

## Context and goal

The Settings tab has "Voce" (M6 step 8) and part of "Citire". M7 finishes it:
- the missing reading settings;
- the **"Stocare pe dispozitiv"** section: PDFs, text, generated audio and voice models, plus clean-up actions;
- **backup** export and import. A backup restored on a clean install brings back the library, progress, bookmarks and the chosen voice.

Out of scope: performance, accessibility audit and iOS (M8); cloud sync (the app is offline); including PDFs in the backup.

## Decisions

From `PLAN.md` / `PROMPT.md`:
1. Backup is JSON `{ schemaVersion, exportedAt, entries }` with every `abk:*` key and no PDFs. It is shared through `react-native-share` (already a dependency, unused so far).
2. Import validates everything before it writes anything. It runs the existing pure migrations (`storage/migrations`, `(entries) => entries`) up to the current version, then writes in one `setMany`.
3. A restored `voiceId` that isn't on the device falls back as in M5/M6, with the existing "Vocea aleasă nu mai e pe telefon" notice. No new code is expected, only a test.
4. The AsyncStorage size is an estimate: the UTF-8 length of the keys and values.

From the owner (2026-12-01):
5. **"Șterge PDF-ul" per book**, for `ready` books only. The text, progress and bookmarks stay, so the book still plays. "Reia importul" is no longer possible for that book. This replaces "deleting the extracted text".
6. **The backup includes the chapter text**, so restored books play without their PDFs. A restored book is in the same state as one whose PDF was deleted.
7. **Restore replaces everything**, after a dialog that shows both libraries ("N cărți pe telefon → M cărți din backup, exportat la …").

From planning, confirmed by the owner at step 1 (2026-12-01):
8. **Restore write order:** first `setMany` of the backup entries with `abk:books` among them, then `removeMany` of the keys that are not in the backup. If the app crashes between the two, the books that were dropped are only orphans: the boot sweep (`sweepOrphans`) removes their keys and PDFs. A `processing` book in a backup has no PDF, so the boot marks it `failed` (`failUnresumableImports`).
9. **After a restore the app boots again in place.** `App` keeps a `generation` counter. A restore increments it, which builds a new store and runs `useBootstrap` again (migrations, sweep, hydration). The player already gives up the voice to a new store (`takeOver`, M5). Before writing, the restore stops the player and cancels imports (`cancelImportOf`, `BookRelease`). Plan B: a native restart of the activity.
10. **Generated audio stays native-owned.** The spec gains `getStorageInfo(): { audioBytes, audioCapBytes, modelBytes }`, `setPreparedCap(bytes)`, `removeAllPrepared()` and `keepPrepared(bookIds)`. The last one removes the audio of books that are no longer in the library, after a restore. `modelBytes` is read from the APK's assets (`openFd().length`; the files are `noCompress`).
11. **Audio cap setting:** 512 MB / 1 GB / 2 GB / 4 GB, default 1 GB (today's `AudioCache.CAP_BYTES`). It is stored in `Settings.audioCapMb` and added by migration `004-audio-cap` (following the `addMetaField` pattern). It is sent to native at boot and on every change.
12. **Clearing generated audio goes through the player**, which is the voice's only owner (M5). Settings dispatches `generatedAudioClearRequested` from `shared/domain`, the same way as `voiceSampleRequested`. The player stops the preparation and calls `removeAllPrepared`, and a Kokoro play waits again (or bridges through Piper).
13. **Storage access stays in `repositories/`.** A new `StorageRepository` reads usage and deletes a PDF. A new `BackupRepository` builds, validates and restores backups. `FileStore` gains `cacheDir()`, `writeText` and `readText`. Sharing (`react-native-share`) and picking (`services/picker`, a new `pickJson`) stay outside storage.
14. **"Sari peste antete și nr. de pagină"** applies to imports started after the change. `chapterText` gets an option, and the switch's subtitle says so. Books already imported keep their text.

Standing: English code and docs, Romanian UI through `ro.json`. On devices, only the PDFs from `C:\ModDeInvatare\Book-PDF`. Never put book text in fixtures or in the repo; backup tests use `shared/domain/__fixtures__`.

## Design

```
src/storage/FileStore.ts (+ RNFS, InMemory)  cacheDir, writeText, readText
src/storage/migrations/004-audio-cap.ts
src/shared/domain/schemas/backup.ts          backupSchema (envelope)
src/repositories/storage/                    StorageRepository: readUsage(), removePdf(id)
src/repositories/backup/                     BackupRepository: exportTo(), read(path), restore(valid)
  validateEntries.ts                         pure: every key known + its schema; parts manifests complete
  migrateBackup.ts                           pure: migrations.slice(version)
src/services/picker/                         pickJson()
src/services/tts/                            storageInfo, setPreparedCap, removeAllPrepared, keepPrepared
specs/NativeAbookTts.ts + AbookTtsModule.kt / AudioCache.kt   the four calls; CAP_BYTES → a field
src/shared/ui/SegmentedBar/                  the storage bar (token colors, accessible summary)
src/features/settings/
  components/StorageSection/                 bar, legend, cap select, "Șterge audio generat", PDF list
  components/BackupSection/                  "Exportă backup", "Importă backup", confirm dialog
  state/storageThunks.ts, backupThunks.ts
src/features/player/                         listener for generatedAudioClearRequested; cap sent at boot
src/app/App.tsx                              generation counter (decision 9); keepPrepared after boot
```

Backup validation result: `{ ok: true, entries, summary: { books, exportedAt } }` or `{ ok: false, reason: 'json' | 'envelope' | 'newer' | 'entry', key? }`. Each reason has its own `ro.json` message.

## Steps

Each step ends with a green `npm run check` and its own commit. Its section here gets "**Done** (date). Findings: …".

### M7a – Settings

#### 1. Branch and plan
- This plan, the `PLAN.md` M7 pointer, `PROMPT.md` §4 (`audioCapMb`, decisions 5–8). Confirm decisions 8–14.

**Done** (2026-12-01). Branch `m7-setari-stocare` from `dev` at `50b92eb` (M6 merged, PR #9). `PROMPT.md`: `Settings.audioCapMb`, the backup (chapter text, validate + migrate, restore replaces), "Șterge PDF-ul", the storage screen's four parts, and the Settings row in §7. Findings, checked against the code:
- `skipHeadersFooters` is stored and shown nowhere in the import: `chapterText` (`features/import/services`) always strips book headers, running heads and page numbers. Decision 14 wires it. A resumed import reads the setting when it resumes; that's acceptable, since a toggle during an import is rare.
- `settingsFromStored` already fills each missing field with its default, so the app would run without migration 004. The migration is kept anyway, for two reasons: backup validation stays strict (an older backup's settings must migrate, not fail), and a partial read logs a warning on every boot (in dev, its LogBox toast covers the bottom button). `addNullMetaField` only touches metas, so 004 needs its own small settings helper.
- `AudioCache.CAP_BYTES` (1 GiB) is read in one place, `SynthQueue` (`makeRoom`), so turning it into a field is local.
- `App` pins `services` and `store` with `useState`, and `useBootstrap` runs once per store: decision 9's `generation` counter fits as the key of an inner component that owns the store. `services` (the PDF host, M3 pitfall) stays pinned outside it.
- `react-native-share` 12.3.1 is installed and still unused. Its library manifest merges its own `RNShareFileProvider` (`${applicationId}.rnshare.fileprovider`, `share_download_paths`), so the step 7 risk shrinks to checking that those paths cover `cache/`.

#### 2. Reading section completed
- The headers switch is wired into the import (decision 14). A "Mărimea textului" `ChipGroup` in Settings, sharing the player's font labels (`fontName`; move it to `shared` if both need it).
- The settings debounce (`settingsWriter`, 500 ms) already exists. Check that a test covers it, and add one if not.
- **Tests:** an import with the switch off keeps the headers; the text-size chips change `fontScale`; the debounce.

**Done** (2026-12-01). Findings:
- The import reads the switch through a new `ImportContext.skipHeadersFooters()`, called once in `extractChapters` when the extraction starts. Off → `bookHeaders` is `null`, and `chapterText` skips all three strippings (book headers, running heads, page numbers). The chapter cuts (`planChapters`) don't depend on it. The import thunks' state type now includes `SettingsRootState` (`ImportThunk`, `ImportDispatch`), so the import tests' stores gained the settings reducer. There is no cycle: settings imports no feature.
- The debounce already had a unit test (`settingsThunks.test.ts`, 499/500 ms). A screen test now checks that two reading changes are stored once, 500 ms after the last one.
- Text size: `FONT_SCALE_NAMES` (`shared/domain`) and `useFontScaleName` (exported by `features/settings`) replace the player's private `FONTS` map. The names moved from `player.options.fonts.*` to `settings.fontScale.*`. `FontScaleRow` puts a `ChipGroup` (radio chips) under the title, as the card's last row; the mockup has no text-size row.
- The headers row sits between highlight and background, as in `05-setari.png`. Its subtitle adds "Se aplică la importurile noi."
- New units: `FontScaleRow`, `useFontScaleName`. Reused: `ChipGroup`, `ListRow`, `Switch`, `changeSettings` / `settingsWriter`.

### M7b – Storage

#### 3. Usage reading
- `FileStore` additions; `StorageRepository.readUsage()`: PDF bytes per book (`size`, `null` = removed) and text bytes per book plus the rest (read in batches per book, never one `getMany` of everything).
- Native `getStorageInfo` (spec, Codegen, native build) and `TtsEngine.storageInfo`; `FakeTtsEngine` follows.
- **Tests:** usage over `InMemory*` stores (a missing PDF, several chapter parts); the native mapping.

**Done** (2026-12-01). Findings:
- `StorageRepository.readUsage(order)` (`repositories/storage`, in `AppDependencies`) returns `{ books: [{ id, pdfBytes, textBytes }], otherBytes }`. It makes one `getAllKeys` call, then one `getMany` per book, so only one book's text is in JS at a time. `otherBytes` covers settings, the order, the schema version, and the keys of books not asked for (orphans before the sweep). Sizes are UTF-8 bytes from `utf8ByteLength` (`shared/utils`, no `TextEncoder`). Step 3 first added a duplicate, `utf8Length`; step 5 removed it in favour of the existing util.
- `FileStore` needs nothing new for usage (`size` already returns `null` for a missing file). `cacheDir` / `writeText` / `readText` move to step 7, where the backup first uses them.
- Native: `getStorageInfo()` → `{ audioBytes, audioCapBytes, modelBytes }` runs on its own `abook-storage-info` thread, because the first count walks the audio folder. `AudioCache.bytesOnDisk()` reuses the running total. `ModelSize` sums `assets/tts/` once per process (both models plus espeak-ng-data, about 204 MB on disk here) through `AssetInputStream.available()`, which gives the full length of compressed assets too (`tokens.txt`, the lexicon), where `openFd` would throw. It adds the espeak-ng-data copy in `files/tts/`. `audioCapBytes` is still `AudioCache.CAP_BYTES` until step 5. iOS resolves zeros (never compiled).
- `:app:compileDebugKotlin` passes, and Codegen generated `getStorageInfo`. The real sizes are first seen on the emulator in step 4, when the section shows them.
- Lint: `createNativeTtsEngine` went over 40 lines. `storageInfoOf` and `onInterruptionOf` moved out, next to `usableVoices`.

#### 4. Storage section UI
- `SegmentedBar` primitive (in the `abook://dev/ui` catalog too); legend rows "Fișiere PDF", "Text, progres, semne (AsyncStorage)", "Audio generat", "Modele de voce" (fixed); refreshed on screen focus.
- **Tests:** the bar's segments and accessibility label; the section's states (loading, empty library, values).

**Done** (2026-12-01). Findings:
- `SegmentedBar` (`shared/ui`): percent widths from the pure `segmentWidths`, which skips empty parts. A `total` smaller than the sum is ignored, so the bar never overflows. It is read as one `image` with a translated summary. `SEGMENT_COLORS` / `segmentToneStyles` are exported so the legend dots draw the same colors. Tokens: `size.segmentedBar` (height 10, gap 2, dot 10); tones info / accent / success / muted (`textRead`). It's in the `abook://dev/ui` catalog.
- The section reads through `readStorage()` (a settings thunk over `storageRepository` + `ttsEngine.storageInfo`, in library order), summarized by the pure `summarizeStorage`. The summary lives in the hook's local state, not in Redux, because it is read data, not source data. If the voices can't tell their sizes, the section shows 0 for audio and models and logs a warning, and the PDFs and text still show.
- Refreshed on focus: a new `SettingsRoute` (`app/navigation`) counts `useFocusEffect` visits and passes `visit` to `SettingsScreen`, which stays navigation-free (tests render it bare, with `visit` 0). A re-read keeps the last summary on screen.
- Emulator (debug, 3 books from Book-PDF): PDFs 46.6 MB, text 5.4 MB, audio 130 KB. The first build showed models at 439.5 MB. `files/tts/` on the emulator still holds full copies of both models from the M6 spike (2026-11-30, 245 MB), which no code reads or writes. `ModelSize` now counts only the espeak-ng-data copy `EspeakData` makes (`EspeakData.target`): 203.4 MB, matching `assets/tts/`. Those stale copies are still on the emulator, and maybe on the owner's phone (see the owner's question below).
- New units: `SegmentedBar` (+ `segmentWidths`), `StorageSection` (+ `useStorageSection`), `StorageLegendRow`, `useStorageSummary`, `readStorage`, `summarizeStorage`, `SettingsRoute`. Reused: `Section`, `Card`, `ListRow`, `Skeleton`, `formatBytes` / `useByteUnits`.

#### 5. Audio cap and "Șterge audio generat"
- `audioCapMb` + migration 004; cap `Select`; `setPreparedCap` at boot and on change; the clear action through the player (decision 12), with a confirmation.
- **Tests:** migration 004; the cap sent on change; clearing while Kokoro plays stops the preparation and the play waits or bridges, with no sentence skipped.

**Done** (2026-12-01). Findings:
- `Settings.audioCapMb` (`AUDIO_CAPS_MB` 512 / 1024 / 2048 / 4096, default 1024). Migration `004-audio-cap` gives stored settings 1024 through a new `addSettingsField`; `parseObject` moved out of `addMetaField` so both share it. Missing or unreadable settings are left to `settingsFromStored`. Two older tests assumed the last version was 3, and 001's ran every migration over `"{}"` settings (which 004 now fills); they now run only their own migrations.
- Native: `AudioCache.capBytes` (volatile, `DEFAULT_CAP_BYTES` 1 GiB until the setting arrives) replaces the constant. `setPreparedCap` sets it, evicts on the prepare thread right away (`makeRoom(null, cap)`, least recently played first, the current book included), and `SynthQueue.capChanged()` clears `full`, so a raised limit lets a full book go on. `removeAllPrepared` stops the whole-book job, then removes `files/audio/` once the sentence being prepared ends (`afterCurrent`). The play's job is left running.
- The player owns both. It sends the limit on `settingsHydrated` (boot) and on a change of `audioCapMb`. On `generatedAudioClearRequested` (`shared/domain`) it awaits `removeAllPrepared`, then calls `session.preparedAudioRemoved()`, then dispatches `generatedAudioCleared`. `restartPreparation` forgets the job's progress and sends the same sentences again: the sentence playing finishes (it is already decoded), and at the next one the play waits or, with Piper, bridges once the engine answers the new request (M6 behaviour). No sentence is skipped.
- Settings re-reads the sizes after a clear through `storageRevision`, a small slice that `generatedAudioCleared` bumps. Settings can't await a listener's effect, and storing this in `settings` would end up in `abk:settings`.
- UI: `AudioCacheControls` (limit `Select` with sizes from `formatBytes`, a note on what happens past it, "Șterge audio generat" disabled at 0 B, `ConfirmDialog` with the freed size).
- Emulator: migration 004 ran at boot (limit shown as 1 GB). Changing it to 512 MB saved `"audioCapMb":512`. "Șterge audio generat" → confirm removed `files/audio/`, and the section went from 130 KB to 0 B with the button disabled. Clearing while Kokoro prepares is checked on the device in step 9.
- Known gap: the book screen's "toată cartea" state follows progress events only, so after a clear it keeps its last progress until it is reopened. That screen isn't visible from Settings.
- Reuse fix: `shared/utils/utf8ByteLength` already existed; step 3's `utf8Length` was removed.
- New units: `addSettingsField`, `parseObject`, `004-audio-cap`, `restartPreparation`, `followAudioClears`, `storageRevisionSlice`, `useAudioCache`, `AudioCacheControls`. Reused: `Select`, `Button`, `ConfirmDialog`, the `voiceSampleRequested` pattern, `requestPreparation`.

#### 6. Delete a book's PDF
- Per-book rows (only `ready` books with a PDF): title, size, "Șterge PDF-ul" with a confirmation. `StorageRepository.removePdf`; refused while that book imports. The book screen shows "fără PDF" instead of the size.
- **Tests:** the PDF is removed and the keys are untouched; the book still opens and plays (fake app); a `processing` / `failed` book is not offered.

**Done** (2026-12-01). Findings:
- Uses of `bookPdfPath` / `fileUri` / `fileSizeBytes`: only the book screen's size chip and the delete dialog's "Se eliberează" assumed a PDF. Resume and retry already check `BookRepository.hasPdf`, and the player reads only AsyncStorage. No meta field and no migration are needed: the book screen already loads `content.hasPdf` from the file system on every mount. `formatBookMeta` takes `hasPdf` and shows "Fără PDF" instead of the size, and the delete dialog drops its size line. A restored book (step 8) gets the same display for free.
- `StorageRepository.removePdf(id)` removes the file only (no key read or written; a missing file is not an error). The settings thunk `removeBookPdf` accepts only a `ready` book. An import always keeps its book `processing`, so this also covers "refused while that book imports" without settings importing the import feature (import → settings already exists, so the other direction would be a cycle). `bookPdfRemoved` bumps `storageRevision`, so the sizes are read again.
- UI: `PdfFilesCard` under the storage card, one `ListRow` per ready book with a PDF (title, size, trash `IconButton` labelled "Șterge PDF-ul cărții „…”"), and a `ConfirmDialog` that says what stays and that the import can't be resumed. It renders nothing when no book has a PDF.
- A book with the same PDF re-imported later is still reported as a duplicate: the fingerprint stays in the meta. That is acceptable, and "Păstrează ambele" works.
- Emulator: deleting *The Clean Coder*'s PDF from Settings went from 9 PDF files to 8. The book screen shows "244 de pagini · Fără PDF", and "Începe să asculți" plays (Piper `AudioTrack` `state:started`).
- New units: `removePdf`, `removeBookPdf`, `bookPdfRemoved`, `usePdfFiles`, `PdfFilesCard`. Reused: `ListRow`, `IconButton`, `ConfirmDialog`, `content.hasPdf`, `formatBookMeta`.

### M7c – Backup

#### 7. Format, validation, export
- `backupSchema`, `validateEntries`, `migrateBackup` (pure), `BackupRepository.exportTo()` → `cache/abook-backup-<date>.json`; "Exportă backup" shares it via `react-native-share` (Android FileProvider checked on the emulator).
- **Tests:** a round trip export → validate gives the same entries; every rejection reason (bad JSON, newer version, unknown key, invalid meta / chunk / settings, missing chapter part) with **no write** (the `InMemoryKeyValueStore` call log is empty).

**Done** (2026-12-01). Findings:
- `FileStore` gained `cacheDir()`, `writeText`, `readText` (RNFS `CachesDirectoryPath`, `writeFile` / `readFile` utf8), in the contract test for both adapters. The RNFS Jest mock gained them too. `InMemoryFileStore` keeps text files as strings (`addText`, `textOf`, a `writeText` failure op).
- `backupSchema` (`shared/domain`): `{ schemaVersion ≥ 1, exportedAt ISO, entries: Record<string, string> }`. `abk:schemaVersion` lives only in the envelope; among the entries it is an unknown key.
- Pure checks in `repositories/backup`. `backupKey(key)` gives each key's kind and schema (order, settings, meta / toc / progress / bookmarks, `ch:{n}`, `ch:{n}:p:{k}`). `validateEntries` checks every key is known and its value passes, every listed book has a meta, every book key belongs to a listed book (no orphans), and parts match their manifest. `migrateBackup` runs `MIGRATIONS.slice(version)`. `checkBackup(text)` goes JSON → envelope → `newer` → migrate → entries. Reasons are `file` (unreadable, added to the plan's four), `json`, `envelope`, `newer`, `entry` + key.
- Export: `BackupRepository.exportTo(now)` reads one book's keys at a time, then **prunes** what the import would refuse (`pruneEntries`: a bad value, an orphan, a chapter missing a part with its other parts, a listed book without a valid meta), logs what it left out, and writes `cache/abook-backup-<YYYY-MM-DD>.json`. That way a backup never fails to restore because of a value already broken on the device. Writing the prune test found a bug in the first version: an absent part key was treated as a missing meta, which unlisted the whole book.
- Sharing: `services/share` (`FileSharer`, `createNativeFileSharer` over `react-native-share` `open` with a `file://` URL, `application/json`, its file name, `failOnCancel: false`; `FakeFileSharer`; a Jest mock of the module). `FeatureDependencies.fileSharer`. The library's own FileProvider serves `cache-path /`, so the manifest needs nothing (the step's risk is closed).
- Settings: `exportBackup` (a thunk: export, then share; `false` on any failure), `useBackupExport`, and `BackupSection` ("Backup": what goes in and that PDFs don't, "Exportă backup" with a spinner, an alert line on failure).
- Emulator (debug, 9 books, two of them *Microservices Patterns*): a 5.76 MB file (schema 4, 209 entries: 187 chapter entries, 9 metas and tocs, progress, settings). Android's chooser opened (`ChooserActivityLauncher`) **6.3 s** after the tap. Most of that is probably the schema check of every chunk in `pruneEntries` on the JS thread, in a dev build. To measure in a release build at step 9. Plan B: check structure and keys on export, and keep full schema checks for import.
- New units: `cacheDir` / `writeText` / `readText`, `backupSchema`, `backupKey`, `validateEntries`, `pruneEntries`, `checkBackup` / `migrateBackup`, `BackupRepository` / `createLocalBackupRepository`, `services/share`, `exportBackup`, `useBackupExport`, `BackupSection`. Reused: the entity schemas, `MIGRATIONS`, `bookIdFromKey` / `chapterKey`, `Section`, `Card`, `Button`.

#### 8. Import and restore
- `pickJson`, read and validate, confirmation dialog (decision 7), stop the player and cancel imports, `restore` (decision 8), app re-boot (decision 9), `keepPrepared(order)`.
- **Tests:** restore over a different library (old books gone after the boot sweep, their PDFs too); a crash between `setMany` and `removeMany` (`failNext`) leaves a valid library after boot; a `processing` book in the backup becomes `failed`; a restored neural `voiceId` missing on the device falls back; a restored `voiceId` that exists is kept.

**Done** (2026-12-01). Findings:
- Picking: `BackupPicker` / `createDocumentsBackupPicker` (`services/picker`, sharing `pickOne` with the PDF picker) asks for `application/json` plus `application/octet-stream`, which some providers report for a `.json`; the file is checked whole anyway. `FeatureDependencies.backupPicker`, `FakeBackupPicker`.
- Reading: `BackupRepository.read(uri)` copies the picked `content://` URI into `cache/abook-restore.json` (as M3 does for PDFs), reads and checks it, and always removes the copy. `BackupSummary` now carries `bookIds` (for the dialog and `keepPrepared`) instead of a count, and `CheckedBackup` is the `ok` variant `restore` takes.
- Restore (decision 8): `getAllKeys`, then one `setMany` of every backup entry plus the current `abk:schemaVersion`, then `removeMany` of the keys the backup lacks. Tested: a crash before `removeMany` boots into the backup library, with the old books' keys and PDFs swept. A `processing` book boots as `failed` / `missing-file`.
- The orchestration lives in `app/restore/restoreLibrary`, the only layer that may use import, player and settings together. It flushes pending settings, then for every book `bookRelease.release(id, 'restarted')` (the player stops and drains its last position; prepared audio is kept) and `cancelImportOf(id)`. Then it calls `restore`, then `ttsEngine.keepPrepared(bookIds)`.
- Re-boot in place (decision 9; plan B not needed): `App` keeps the services pinned and owns `generation`. `AppSession` (key = `generation`) owns the store, `useBootstrap`, `useAppBackground` and the navigator. `AppProviders` lost the store: services, UI providers and the PDF host outlive a session, so the WebView isn't rebuilt. Only the first session opens the start link (later ones get `getInitialURL: () => null`), so a restore lands in the Library. The session's restore reaches Settings through `BackupRestoreProvider` → `SettingsRoute` → `SettingsScreen.onRestoreBackup`. Rendered alone (tests), the import button is disabled. A failed restore still restarts, so the boot makes a library of whatever was written.
- Native `keepPrepared(bookIds)` → `AudioCache.keepOnly` (on the prepare thread, after the current sentence).
- Settings: `readPickedBackup` thunk, `useBackupImport` (idle → reading → failed(reason) | confirm → restoring), `BackupImport` (button, a failure line per reason, the dialog: "Pe telefon: N cărți → din backup: M cărți, exportat la …", what is replaced, that PDFs aren't included). Dates are formatted by hand (`formatBackupDate`), not through Hermes `Intl`.
- Voices (decision 3): no new code. The tests confirm a restored Kokoro id is kept when the phone has it, and that with only a system voice the book plays from the restored position with the system voice.
- Emulator (debug, 9 books, the step 7 file pushed to `Download/`): the system picker showed the `.json` under Downloads. The dialog appeared **~8.9 s** after picking (copy, read, parse and full check of 5.76 MB, dev build) and read "Pe telefon: 9 cărți → din backup: 9 cărți, exportat la 01.12.2026, 21:36.". After "Restaurează" the app re-booted in place into the Library in **~3.9 s**, with no warnings. The text size changed to "Mare" before the restore was back to "Medie". Step 9 checks the clean-install round trip and measures a release build.
- New units: `BackupPicker`, `read(uri)` / `restore`, `CheckedBackup`, `keepPrepared` / `keepOnly`, `AppSession`, `BackupRestoreProvider`, `restoreLibrary`, `readPickedBackup`, `useBackupImport`, `BackupImport`, `formatBackupDate`. Reused: `bookRelease`, `cancelImportOf`, `flushSettings`, the boot (`sweepOrphans`, `failUnresumableImports`), `takeOver`, `ConfirmDialog`, `romanianPlural`.

### M7d – Closing

#### 9. Device verification (emulator; a short phone check of 1–4 min if reachable)
- Book-PDF only: import *The Clean Coder*, play a few minutes, add a bookmark, choose a voice → export → `adb pull` from `cache/` (the share sheet seen opening) → uninstall, install → push the file to `Download/`, import it → library, progress, bookmark and voice are back, and the book plays without its PDF.
- Delete a PDF from Settings: the size bar drops and the book still plays. "Șterge audio generat" while Kokoro prepares. Change the cap.

**Done** (2026-12-01), on the emulator (debug build). The phone wasn't connected (`adb devices`: emulator only), and release builds are arm64-only (M6), so **release-build timings of export and import are still to measure on the phone**. Findings:
- Round trip, using only Book-PDF books. Kokoro · Bella chosen, *The Clean Coder* played (Piper bridging while Kokoro prepared), bookmarked. "Exportă backup" opened Android's chooser. The file was pulled from `cache/`, then `adb uninstall` + `adb install` of the same debug APK (the app had no files at all), the file pushed to `Download/`, and imported through the system picker. The dialog read "Pe telefon: 0 cărți → din backup: 9 cărți, exportat la 01.12.2026, 22:13." (~7 s after picking). After "Restaurează" the Library came back in ~3.6 s. *The Clean Coder*: "Continuă de la pagina 11", "Fără PDF", the same 4 bookmarks (pages 7, 7, 10, 11) as in the exported file. Settings: Kokoro · Bella, 2.0×, limit 512 MB. Played from page 11 without its PDF (Piper's `AudioTrack` `state:started`, Kokoro preparing).
- **"Șterge audio generat" while Kokoro prepares and the book plays**: 473 KB → 0 files in `files/audio`, the section went to 0 B with the button disabled, playback went on, and a minute later Kokoro had prepared again (2 files). No crash.
- **Bug found and fixed (from M6)**: with the Piper bridge, pausing didn't hold. Each Kokoro progress event set `preparing` again in `noteProgress` even while paused, `isPlayOn` then showed "Pauză", and pressing it paused an already paused play, so the button stayed stuck. Now the bridged branch updates `preparing` only while `wantsPlay`. There is a bridge test (pause → progress → button shows play → play resumes), and on the emulator the button stayed "Redă" for 30 s while Kokoro went on preparing.
- Not repeated after the reinstall: deleting a PDF and changing the limit. Both were checked on this emulator in steps 6 (9 → 8 PDF files, "Fără PDF", plays) and 5 (512 MB saved and sent). Repeating them needed a 244-page import while the emulator was struggling. After ~6 h up, with Kokoro and Piper loaded (2.4 GB), the emulator thrashed (load 40, `kswapd` 48%, a "system isn't responding" dialog), and `uiautomator` and `screencap` hung until the app was stopped.
- Debug-only pitfalls seen: a fresh install's first bundle load failed ("Unable to load script") until `npm run emu -- -SkipBuild`; LogBox and the notification-permission dialog cover the controls; taps are slow while Kokoro synthesizes on the emulator.

#### 10. Closing
- `modular-architecture` §10 checklist, summary of units, `PLAN.md` (M7 ✅, risks), `CLAUDE.md` ("Pitfalls found in M7").

**Done** (2026-12-01).
- `modular-architecture` §10: every TypeScript file M7 touched is within its limits. `FakeTtsEngine.ts` reached 204 lines after the M7 methods, so the sample voices moved to `testing/voices.ts` (191). The only exceptions are the three Kotlin `arch-exception`s from M6 (`SynthQueue`, `NeuralEngine`, `AbookTtsModule`); M7 added a few methods to them. Lint (boundaries, `import/no-cycle`, hex and key literals, `max-*`) passes. Every user-visible string is in `ro.json`. Each new unit is in its layer and exported through its `index.ts`.
- Units by layer (details in each step's notes). **storage:** `cacheDir` / `writeText` / `readText`, migration `004-audio-cap` + `addSettingsField` / `parseObject`. **repositories:** `StorageRepository` (`readUsage`, `removePdf`), `BackupRepository` (`exportTo`, `read`, `restore`) with the pure `backupKey`, `validateEntries`, `pruneEntries`, `checkBackup` / `migrateBackup`. **services:** `services/share` (`FileSharer`), `BackupPicker`, `TtsEngine.storageInfo` / `setPreparedCap` / `removeAllPrepared` / `keepPrepared` (Kotlin: `AudioCache.capBytes` / `removeAll` / `keepOnly`, `ModelSize`). **shared:** `SegmentedBar`, `backupSchema`, `AUDIO_CAPS_MB`, `FONT_SCALE_NAMES`, `generatedAudioClearRequested` / `generatedAudioCleared`. **features:** settings (`FontScaleRow`, `StorageSection`, `StorageLegendRow`, `AudioCacheControls`, `PdfFilesCard`, `BackupSection`, `BackupImport`, `storageRevision`, the storage and backup thunks and hooks), import (`skipHeadersFooters`), book ("Fără PDF"), player (`followAudioClears`, `restartPreparation`, the paused-bridge fix). **app:** `AppSession`, `BackupRestoreProvider`, `restoreLibrary`, `SettingsRoute`.
- `PLAN.md`: M7 ✅ with its result, plus three risks (backup speed in a release build, the in-place restore, stale files in `files/tts/`). `CLAUDE.md`: "Pitfalls found in M7", and the services / repositories lists brought up to date.
- Left for later: release-build timings of export and import on the phone; deleting a PDF and changing the limit were not repeated after the reinstall (checked in steps 5–6).

## Reused

`settingsWriter` (debounce), `runMigrations` / the migration list, `addMetaField`, `sweepOrphans`, `failUnresumableImports`, `InMemoryKeyValueStore` / `InMemoryFileStore` (`failNext`, call log), `createDocumentsPdfPicker`, `BookRelease`, `cancelImportOf`, `takeOver`, `voiceSampleRequested` (the pattern), `Section`, `Card`, `ListRow`, `Select`, `ChipGroup`, `Button`, `formatBytes`, `readStorageStats` (dev inspector, for the batching approach), `shared/domain/__fixtures__`.

## Risks

| Risk | Step | Plan B |
| --- | --- | --- |
| `react-native-share` with `file://` on Android 12+ needs a FileProvider | 7 | declare our own provider in the manifest; `__tests__/native` guards it |
| A large backup (several MB of text) in one `setMany` / one JSON string | 7, 8 | measure with *Microservices Patterns*; write in batches with `abk:books` last |
| Re-booting the store in place leaves listeners or the PDF host on old objects | 8 | native activity restart |
| Reading all values to estimate size is slow on a big library | 3 | per-book batches, cached until a write; estimate from `chapterCount` if needed |
| Deleting a PDF breaks a path that assumed it exists (retry, book screen size) | 6 | grep the uses of `bookPdfPath` / `fileUri` before the step |

## Definition of done – M7

- [x] A backup exported and re-imported on a clean install restores the library (without PDFs), progress, bookmarks and the chosen voice, and a restored book plays. *(emulator, step 9)*
- [x] An invalid backup is rejected with a clear message and writes nothing. *(steps 7–8: one message per reason; tests check the call log)*
- [x] The storage section shows PDFs, text, generated audio and models. The audio cap and "Șterge audio generat" work. Deleting a PDF keeps the book playable. *(steps 4–6, 9)*
- [x] The reading settings are complete (highlight, headers for new imports, background, text size), and settings are saved with a 500 ms debounce. *(step 2)*
- [x] No circular or internal cross-feature imports; `npm run check` green; one commit per step. *(steps 1–10: 10 commits)*
