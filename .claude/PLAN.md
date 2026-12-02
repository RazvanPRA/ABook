# Work plan – Audiobook PDF

Source: `.claude/PROMPT.md` (requirements), the skills in `.claude/skills/` (`audiobook-storage`, `pdf-import-pipeline`, `tts-playback-engine`) and the installed `modular-architecture` skill.

**Platform: React Native CLI, no Expo** (user decision, 2026-11-18; `PROMPT.md` §2 and the project skills were updated accordingly).

Working branch: `dev`. Each milestone is closed with a commit (or a PR to `main`) only after:

- `npm run typecheck`, `npm run lint` and `npm test` are green;
- the *Definition of done* checklist from `modular-architecture` (section 10) is ticked;
- the summary lists the new units, the reused ones and any `arch-exception`.

## Cross-cutting rules (apply to every milestone)

| Source | Rule |
| --- | --- |
| `modular-architecture` | Component ≤ 150 lines (JSX ≤ 80), screen ≤ 120, hook ≤ 80, function ≤ 40, service file ≤ 200, ≤ 7 props, ≤ 3 parameters, JSX ≤ 4 levels, complexity ≤ 10 |
| `modular-architecture` | Dependencies only downward: app → features → services → repositories → storage; `shared` is used by everyone. Between features only through `index.ts` |
| `modular-architecture` | Component = folder with `.tsx`, `.styles.ts`, `.types.ts`, `use*.ts`, `.test.tsx` and `index.ts` |
| `modular-architecture` | No hex, magic numbers or hard-coded texts; only tokens and i18n |
| `audiobook-storage` | Only `storage/` and `repositories/` touch AsyncStorage and `@dr.pogodin/react-native-fs`. Keys are built only through `storage/keys.ts` |
| `audiobook-storage` | zod validation on read; an invalid value is logged and treated as missing |
| `pdf-import-pipeline` | Parsing stays in the WebView; `features/import` orchestrates, it doesn't parse |
| `tts-playback-engine` | One sentence per utterance and a generation token; progress writes don't originate in components |

## Conflicts to report (the skill wins, per PROMPT §1)

1. **Location of UI primitives.** The `modular-architecture` examples use `src/components/ui`, while PROMPT uses `src/shared/ui`. The skill's layer diagram, however, puts "ui primitives" right in `shared`, so the underlying rule is respected. **Proposed decision:** `src/shared/ui`, with the reuse search rule (skill §6) applied to `src/shared`.
2. **Location of repositories.** The skill puts them in `features/<f>/repository/`, while PROMPT and `audiobook-storage` centralize them in `src/repositories/`, because `progress` and `settings` are used by several features. **Proposed decision:** `src/repositories/`, since the storage skill is more specific. Features see only the interfaces, via `app/dependencies.ts`.
3. **Location of zod schemas.** `audiobook-storage` wants them in each feature's `model/schemas.ts`, but repositories in the lower layer may not import from features. **Proposed decision:** persistence schemas live in `src/shared/domain/schemas/`, and each feature re-exports them from `model/schemas.ts`.
4. **The `screens` layer.** The skill has a `screens` layer, while navigation lives in `src/app/navigation`. **Proposed decision:** the navigators in `src/app/navigation` only register the screens exported from `features/<f>/index.ts`; screens stay in `features/<f>/screens`.

> The four decisions must be confirmed before M0.

---

## M0 – Foundation and tooling  *(PROMPT step 1)* — ✅ done 2026-11-19

Results, deviations and pitfalls are in `.claude/plans/M0-fundatie.md` and in `CLAUDE.md`.

**Goal:** a React Native CLI project that starts on the emulator, with all quality infrastructure active. Details: `.claude/plans/M0-fundatie.md`.

- `@react-native-community/cli init` (RN 0.88), TypeScript `strict`, New Architecture; `android/` and `ios/` in the repo.
- React Navigation: RootStack (Tabs, Import modal, Book) + Tabs (Library, Player, Settings), with typed `ParamList`s.
- Inter and Space Grotesk fonts as natively linked `.ttf`; `react-native-bootsplash` held until loading finishes.
- ESLint (`@react-native/eslint-config` + `typescript-eslint`), Prettier and `eslint-plugin-boundaries` with the layer rules from skill §3. Ban on AsyncStorage/FS outside `storage/` and `repositories/`, and on any `expo*` import.
- ESLint rules for limits: `max-lines`, `max-params`, `complexity`, `max-depth`.
- Jest (`react-native` preset) and `@testing-library/react-native`; the `typecheck`, `lint` and `test` scripts.
- Direct native settings: `AsyncStorage_db_size_in_MB` in `android/gradle.properties` and `UIBackgroundModes: ["audio"]` in `Info.plist`.
- `i18next` with `ro.json` and `I18nProvider`.
- **`.claude/scripts/run-android.ps1`**, adapted from `techspeak` (also RN CLI, so small changes): project at the root, the ABook package, `npm` instead of `yarn`.

**Done when:** the app opens on the emulator via the script, with 3 empty tabs and the fonts loaded, and local CI is green.

## M1 – Design system  *(step 2)* — ✅ done 2026-11-19

Results, deviations and pitfalls are in `.claude/plans/M1-design-system.md` and in `CLAUDE.md`. Visual catalog: `abook://dev/ui` (debug build only).

**Goal:** all primitives, built on tokens and tested, before any screen. Details: `.claude/plans/M1-design-system.md`.

- `shared/theme`: tokens (colors, `space`, `radius`, `type`) from PROMPT §7, plus `ThemeProvider` and `useTheme`.
- `shared/ui`: `Button` (primary/secondary/ghost/danger), `IconButton`, `Chip`, `ChipGroup`, `Card`, `ProgressBar`, `Switch`, `ListRow`, `Slider`, `BookCover` (deterministic color from id), `BottomTabBar`, `ScreenHeader`, `EmptyState`.
- `shared/utils`: formatting of sizes, durations and percentages, in separate files by purpose.
- Accessibility in every primitive's contract: role, state, label, targets ≥ 44 pt, font scaling capped at 1.4× in headers.

**Tests:** render, interaction and accessibility state for each primitive; a test that tokens have contrast ≥ 4.5:1.
**Done when:** every primitive in the list exists and is tested, and the real tab bar replaces the default one.

## M2 – Data and storage  *(step 3, `audiobook-storage` skill)* — ✅ done 2026-11-19

Results, deviations and pitfalls are in `.claude/plans/M2-storage.md` and in `CLAUDE.md`. Storage inspector: `abook://dev/storage` (debug build only).

- `shared/domain`: `BookId`, `PageNumber`, `SentenceIndex` and the zod schemas for `BookMeta`, `Chapter`, `ChapterChunk`, `Progress`, `Bookmark`, `Settings`.
- `storage/keys.ts`, `keyValueStore.ts` (AsyncStorage 3.x `getMany`/`setMany`/`removeMany`/`getAllKeys`, `abk:` namespacing), `fileStore.ts` (over `@dr.pogodin/react-native-fs`).
- `storage/migrations/` (`001-initial.ts`) and the migration runner.
- `repositories/`: `BookRepository`, `ProgressRepository`, `SettingsRepository`, each as interface + `Local*` implementation. They include splitting chapters over 256 KB into `ch:{n}:p:{k}` and deletion by prefix.
- `app/dependencies.ts`, `app/bootstrap.ts` (migrations, then `getAllKeys` + a single `getMany` for `books` + every `meta` + `settings`, then marking books left `processing`) and `StoreProvider` with RTK.

**Tests:** with in-memory `KeyValueStore` and `FileStore`: write order on import, resume after crash, deletion without orphan keys, corrupt values, oversized chapters, each migration.
**Done when:** bootstrap hydrates the store from a fake storage in tests and from a real one on the emulator.

## M3 – Text and PDF import  *(steps 4–5, `pdf-import-pipeline` skill)* — ✅ done 2026-11-24

Steps, decisions and findings: `.claude/plans/M3-import.md` (branch `m3-import`).

**M3a – `services/text`** (pure functions, one per file): `stripRepeatedHeaders`, `stripPageNumbers`, `joinHyphenatedWords`, `normalizeDiacritics`, `segmentSentences`, `splitLongSentence`, `detectChapters`.
**Tests:** table-driven with Romanian samples: dialogue, abbreviations, hyphens, cedillas, sentences > 400 characters, empty text. Target: 100% coverage.

**M3b – `services/pdf`**
- `PdfTextExtractor` (interface) and `WebViewPdfExtractor`.
- `services/pdf/webview/`: HTML + legacy `pdfjs-dist` with the worker inlined, as a local asset. pdfjs-dist 6.5 is ESM only (`pdf.mjs`, `pdf.worker.mjs`), so a build step produces the self-contained HTML (decided by the spike).
- The `{ type, requestId, payload }` protocol, zod-validated on both sides, with base64 in 512 KB chunks, batches of 5 pages, timeout and cancellation.
- The extractor gets a `readChunk` function (over a new `FileStore.readBase64`, bound in `dependencies.ts`), so `services/pdf` never touches the file system.
- `PdfExtractorHost`, hidden, mounted on demand (first `open`) and unmounted after `close`, with no network access (CSP).

**M3c – `features/import`**
- State machine `idle | copying | opening | extracting | saving | ready | failed | cancelled`.
- Picker with a 100 MB limit, fingerprint for duplicates (`@noble/hashes`), resume from `processedPages`.
- Edge cases: scanned PDF, password-protected, corrupt, cancellation.
- Import screen: file card, steps with status, title/author/language form. Needs the new `TextField` and `Select` primitives in `shared/ui`.
- The book becomes playable after the first chapter.
- Boot resumes `processing` books from `processedPages` (replaces M2's "mark `failed`", except for books that can't be resumed).

**Tests:** the state machine with a fake `PdfTextExtractor`, for every failure case.
**Done when:** a real 300+ page PDF (`Microservices-Patterns.pdf`, 522 p., from `C:\ModDeInvatare\Book-PDF`; see "Sample PDFs" in the M3 plan) imports on the emulator without the UI freezing.

## M4 – Library and book details  *(steps 6–7)* — ✅ done 2026-11-24

Steps, decisions and findings: `.claude/plans/M4-library-details.md` (branch `m4-library-details`).

- `features/library`: `FlashList` list, search, chips Toate / În curs / Terminate (All / In progress / Finished), "Continuă ascultarea" (Continue listening) card, "Importă PDF" FAB. States: skeleton, empty (the separate "Bibliotecă goală" / empty library screen), no results, book being processed with an import bar.
- `features/book`: large cover, metadata chips, "Continuă de la pagina N" (Continue from page N), table of contents with per-chapter status, bookmarks, deletion with confirmation. States: book being processed, failed book (retry). Exposes the public selectors used by the player.

**Tests:** slices, memoized selectors and every state from the screens table.
**Done when:** after a book is deleted, it leaves no keys or files on the device.

## M5 – Voice and player  *(step 8, `tts-playback-engine` skill)* — ✅ done 2026-11-30

Steps, decisions and findings: `.claude/plans/M5-player.md` (branch `m5-player`).

- `services/tts`: `TtsEngine`, `NativeTtsEngine` (over the custom `AbookTts` TurboModule, with a Codegen spec in `specs/NativeAbookTts.ts`) and `FakeTtsEngine` for tests.
- `features/player`:
  - the playback session with states `idle | loading | playing | paused | ended | error`;
  - generation token; LRU cache with at most 3 chapters and prefetch at 80% of the chapter;
  - pause (going back one sentence after 5 minutes); speeds 0.75–2.0; sleep timer; remaining time (moving average over 20 sentences); retry on error; voice fallback;
  - progress throttled to 3 s, with flush on pause, on chapter change and on going to background.
- Hooks: `usePlaybackSession`, `useActiveSentence`, `useSleepTimer`, `useRemainingTime`, `useAutoScroll`.
- UI: text by paragraph in a `FlashList` with `React.memo`, Reanimated highlight in 150 ms, auto-scroll + "Înapoi la fraza curentă" (Back to current sentence), tap/long press, page slider, controls with a 76 pt play button.
- The mini-player above the tab bar, on Library and Settings.

**Tests:** with `FakeTtsEngine` and fake timers: the sentence chain, moving to the next chapter, end of book, rapid presses, speed change, sleep, error and voice fallback.
**On the emulator:** only the PDFs from `C:\ModDeInvatare\Book-PDF` (sample PDFs: M3 plan). Books are read only in `en-US` (owner's decision, 2026-11-24).
**Done when:** after the app is killed, playback resumes at the same sentence.

## M6 – Neural voice: Piper and Kokoro ✅  *(new; owner's decision, 2026-11-30; closed 2026-12-01; `tts-playback-engine` skill)*

Steps, decisions and findings: `.claude/plans/M6-neural-voice.md` (branch `m6-voce-neurala`, written at step 1).

**Goal:** a natural, human-sounding English voice that still runs fully offline, through **sherpa-onnx**. The system voice (`AbookTts` over `TextToSpeech`) stays as the fallback.

**After the spike (step 2, owner, 2026-11-30):** on the Pixel 8 Pro, Kokoro v1.0 int8 synthesizes slower than speech (RTF ≥ 1.19) and Piper far faster (0.13). The owner keeps **both**: **Piper read live** and **Kokoro v1.0 prepared ahead** into a disk cache (the next chapter while one plays, the whole book while charging). **sherpa-onnx 1.13.8** is pinned, because 2.x dropped espeak-ng, which Piper needs. The engine, voice, speed and pitch are set in Settings and changed from the player, which pulls M7's voice section into M6. The plan's decisions below are the starting point; where they differ, the M6 plan (decisions 15–19) wins.

**Decisions (from planning):**
- **On the device only.** Cloud voices (ElevenLabs and similar) are rejected for four reasons: the app is offline and release builds have no `INTERNET` permission; there is no backend, so an API key would ship inside the APK; they cost about $50–120 for each large book; and they would send copyrighted text to a third party.
- **Kokoro runs inside the existing `AbookTts`** through sherpa-onnx's official Android library (Kotlin/JNI), not a third-party RN wrapper. It reuses `PlaybackService`, `SpeechFocus` and the notification; only the source of the audio changes (synthesis → `AudioTrack`).
- **The session's contract doesn't change:** still one sentence per utterance with a generation token, and `onStart` / `onDone` / `onError` stay as they are. Neural voices are listed by `listVoices('en-US')` next to the system voices, with their own id prefix. `TtsEngine` gains `prefetch(sentences)`, which the system engine ignores: the native side synthesizes the next *k* sentences while the current one plays. The highlight stays exact.
- **Speed and pitch are applied at playback** (`AudioTrack` `PlaybackParams`, with the pitch kept), and synthesis always runs at 1.0. Synthesized audio therefore stays valid when the speed changes.
- **Audio lives in memory, in the prefetch window.** A disk cache (the next chapter generated in the background, compressed, size-capped, removed through `BookRelease`) is built **only if the spike shows the phone is slower than speech**.
- **The model ships in the APK** (~90–150 MB): with no network, it can't be downloaded. Release builds are `arm64-v8a` only; debug builds keep `x86_64` for the emulator.
- **Fallback:** if the model doesn't load, or synthesis falls behind playback, the app switches to the system voice and tells the user.
- **Money: 0.** Kokoro and sherpa-onnx are Apache 2.0. The pronunciation data comes from espeak-ng (GPL-3): no issue for personal use, but it must be rechecked before any store release.
- **Hardware:** the owner's real Android phone over USB, for the spike and the final checks. The emulator only proves that it works; it can't measure speed.

**Steps (outline):**
1. ✅ Branch, plan, and an update of `PROMPT.md` and the `tts-playback-engine` skill.
2. ✅ **Spike** (`abook://dev/tts`): Kokoro and Piper on sentences from Book-PDF, on the phone. Gate result: Piper live + Kokoro prepared ahead (above).
3. ✅ Native neural engine in `AbookTts` for both models: model loaded off the main thread, synthesis queue, `AudioTrack`, the same events.
4. ✅ `prefetch` from the session; cancelled by the generation token on skips and quick taps.
5. ✅ Speed and pitch through `PlaybackParams`; audio focus, the service and the notification unchanged.
6. ✅ Fallback to the system voice, with states and a notice.
7. ✅ Disk cache and background preparation for Kokoro (required).
8. ✅ Voice settings: engine, voice, speed, pitch, sample; quick changes from the player.
9. ✅ APK: model assets, `abiFilters`, size check, licence notices.
10. ✅ Verification (phone, then the emulator when the phone was unreachable). Added on the owner's request: **Piper reads while the chosen Kokoro voice is prepared** and Kokoro takes over at the next chapter; idle models are freed (Kokoro after 60 s idle, Piper 2 min after its last use).
11. ✅ Closing.

**Closed with one item open:** the 30-minute Piper run with the screen off at 0.75–2.0 was postponed by the owner (short checks only for now); everything else in "Done when" was seen on the phone or the emulator (M6 plan, step 10).

**Tests:** with `FakeTtsEngine`: the `prefetch` contract, cancellation by the generation token, fallback when the model fails or falls behind, no sentence skipped or doubled; Kokoro's lead, wait and cache eviction; the voice settings.
**On the device:** only the PDFs from `C:\ModDeInvatare\Book-PDF`, on the owner's phone.
**Done when:** on the owner's phone, a Book-PDF book plays for 30 minutes with the screen off on Piper, with no audible gap between sentences, at speeds 0.75–2.0; a prepared Kokoro chapter plays with no gap; the engine and voice are chosen in Settings; and playback falls back to the system voice when the model is missing.

## M7 – Settings, storage and backup ✅  *(step 9; closed 2026-12-01)*

Steps, decisions and findings: `.claude/plans/M7-settings-storage-backup.md` (branch `m7-setari-stocare`).

- `features/settings`: toggles (highlight, headers, background) and text size, with a 500 ms debounce. **The voice section (engine, voice, speed, pitch, "Ascultă o mostră") moved to M6 step 8.**
- Storage section: PDF bar (from FS) vs AsyncStorage (estimate), deleting a book's PDF (text kept, the book stays playable; owner, 2026-12-01). The voice model is shown as a fixed size. The audio cache of Kokoro (M6 step 7) appears here too, with its limit and "Șterge audio generat" (Delete generated audio).
- Backup: JSON export `{ schemaVersion, exportedAt, entries }` via `react-native-share`; import with full validation and migration before a single `multiSet`. A restored `voiceId` that doesn't exist on the device (for example, a neural voice on an older build) falls back as in M5.
- (M6 step 8) The voice select lists English voices only (`en-US`, M5 decision 5). The "no English voice" state shows only when there is no neural voice **and** no system voice.

**Tests:** backup round-trip, invalid backup rejected without any write, debounce, a voice id from either engine kept or falling back.
**Done when:** a backup re-imported on a clean install restores the library, progress and the chosen voice.

**Result:** done on the emulator (step 9). A backup exported, then imported after an uninstall and reinstall, brought back 9 books, progress, bookmarks, voice, speed and the audio limit; the restored book plays without its PDF. Owner decisions (2026-12-01): deleting a book's PDF replaces deleting the extracted text; the backup carries the chapter text; a restore replaces everything after a dialog showing both libraries. Notable choices: a restore re-boots the app in place (`App` → `AppSession` keyed by a generation); the export leaves out whatever wouldn't restore; generated audio stays native-owned (`getStorageInfo`, `setPreparedCap`, `removeAllPrepared`, `keepPrepared`); `Settings.audioCapMb` with migration 004. Found on the device and fixed: with the Piper bridge, pausing didn't hold (an M6 bug). Not measured: export and import in a release build (the phone wasn't connected); see the risks.

## M8 – Performance, accessibility and polish ✅  *(step 12; closed 2026-12-02)*

Steps, decisions and findings: `.claude/plans/M8-performance-accessibility-polish.md` (branch `m8-performanta`, from `dev` after M7 is merged).

**Owner's decisions (2026-12-01):** **Android only**, and iOS moves to **M9** (needs a Mac and an iPhone; see M9 below). Battery, CPU and gaps are measured in **short windows (3–4 min) and extrapolated** to an hour; the 30-minute / 1-hour runs stay optional, run by the owner. A **one-time clean-up of `files/tts/`** (everything except `espeak-ng-data`) at native startup. **Licences for personal use, documented:** a "Licențe" page in Settings, and a store release needs a review (replace Piper lessac, GPL-3).

- Measurements in a release build on a mid-range Android: startup < 1.5 s (the voice model is loaded on the first play, not at startup), 60 fps while scrolling, JS thread free during import (measured on the 522-page `Microservices_Patterns.pdf`), memory (at most 3 chapters, PDF never fully in JS; the loaded model measured separately).
- **Neural voice in release:** battery and CPU against the system voice, measured in 3–4 min windows and extrapolated to 1 hour of listening; APK size; no gaps at 2.0×.
- Checks with TalkBack, contrast, enlarged font (VoiceOver in M9).
- Comparison with the mockups, for all 6 screens and all states.
- Licence notices (sherpa-onnx, Kokoro, espeak-ng) checked before any store release.
- Ticking the PROMPT *Definition of done* (final section).

**Result:** done, on the owner's phone (Pixel 8 Pro, release) and the emulator. Startup 325 ms to the first useful screen; library and player text scroll with 0% janky frames; 522 pages imported in 9.8 s with no stall during extraction (the PDF page is now an Android asset); backup export and import show progress and no longer freeze the UI (3.7 s → 103 ms at most); ≤ 3 chapters in memory. Battery for an hour of listening: about 2% with the system voice or Piper at 1.0×, 4% with Piper at 2.0×, ~13% while Kokoro prepares. Accessibility: labels, states, 44 dp targets, contrast and 2.0× text pass on every screen; the current sentence is announced on request; the system text size no longer restarts the UI. The screens match the mockups (differences agreed), and a "Licențe" page lists the notices. PROMPT's *Definition of done* is ticked, each item with where it was seen. **Left to the owner:** TalkBack gestures on the phone, the 30-min / 1-hour runs, Kokoro playing an already prepared chapter, and the one-off stalls of 102–159 ms per session (the pick and the WebView's start).

**Before a store release** (step 11; the app is for personal use now, and its "Licențe" page lists what it ships):
- **Piper lessac:** its dataset (Lessac Blizzard 2013) rules out voice synthesis products and services. Replace it with a Piper voice trained on a permissive dataset, or ship Kokoro only (Apache 2.0).
- **espeak-ng (GPL-3),** used by both neural voices for pronunciation: a licence review (whether the app as a whole must be GPL-3, and whether to offer the source), or a pronunciation front end with a permissive licence.
- **Transitive JS dependencies:** the page lists the direct dependencies of `package.json` with their licence texts, not their dependencies; a store build needs the full list (for example from the Metro bundle), and the native ones (Android libraries, onnxruntime inside sherpa-onnx) too.
- **iOS (M9):** the same page, with the iOS native libraries.
- **Packages without a licence file** (`@react-native-async-storage/async-storage` today): add the text of their declared licence.

## M9 – iOS  *(new; owner's decision, 2026-12-01; needs a Mac and an iPhone)*

- Compiling `AbookTts.mm` (written in M5, never compiled) and the app on iOS.
- WKWebView + pdf.js: `import()` from blob URLs and the fake worker.
- Background playback on iOS on a real device; the `AbookTts` TurboModule configures the audio session for background playback. On iOS, the neural voice (sherpa-onnx xcframework) is either added or explicitly left out, in which case iOS keeps the system voice.
- VoiceOver, contrast and enlarged font on iOS.

---

## Risks and things to check early

| Risk | When it's checked | Plan B |
| --- | --- | --- |
| Legacy pdf.js + locally inlined worker in a WebView on Android (pdfjs-dist 6.5 ships only ESM `.mjs`) | **Solved in the M3 spike (step 7):** pdf.js and its worker embedded as base64 and loaded with `import()` from blob URLs; the worker runs as pdf.js's "fake worker" on the WebView thread, because a page from an HTML string has an opaque origin and Chromium refuses blob Workers there. 320 pages in 2.2 s on the emulator | a `baseUrl` for a real origin and a real Worker |
| Header/footer detection needs all pages, but import saves chapter by chapter | M3 step 2 | statistics on a sample window (first ~20 pages), recomputed the same way on resume |
| Licence watermarks and running footers read aloud on every page (`Microservices-Patterns.pdf` has one on 521/522 pages, y ≈ 0.97) | M3 step 11, on the real sample | match the watermark signature over the whole book, not only the sample window |
| AsyncStorage limit on Android | **Solved in M0:** v3.1.1 uses Room/SQLite, without the 6 MB limit | we keep values under ~256 KB (the 2 MB `CursorWindow` read limit) |
| A deep link that arrives **during** bootstrap is lost | **Solved in M4 (step 7):** `usePendingLink` hands it to the navigator, and `MainActivity.onNewIntent` keeps one that arrives before JS runs | — |
| A button label shown twice loses its last word on Android (RN 0.88 text measuring) | **Found in M4** (emulator): `Button` adds a no-break space. Other one-line texts next to an icon may need the same | recheck after an RN upgrade |
| 200 books scrolling, two interrupted imports, "Reia importul" and the failure reasons were not seen on a device (only Book-PDF is used there) | M8 step 11 ✅ for the two interrupted imports (emulator and phone: both resume and finish) and for deleting (all the space comes back) | 200 books, "Reia importul" (a stalled import) and the failure reasons can't be produced with Book-PDF: covered in Jest (M4) |
| `react-native-tts` | **Confirmed in M0:** doesn't compile with Gradle 9 (`jcenter()`), so it was removed | **M5: custom TurboModule** `AbookTts` (Android `TextToSpeech`, iOS `AVSpeechSynthesizer`) behind `TtsEngine` |
| `AbookTts` on iOS written but never compiled | M9 (Mac and a device; owner, 2026-12-01) | — |
| Playback with the screen locked (iOS) | M9 (Mac and a device) | `AVAudioSession` with the `playback` category in the TurboModule |
| pdf.js as a local asset in RN CLI (no Expo asset bundler) | **Solved in the M3 spike (step 7):** inline HTML generated at build time (2.38 MB), passed as `source={{ html }}`; the WebView is mounted on demand, not at startup. **M8 step 6a:** Android loads it as an asset by URL (the prop cost 235 ms per first import); iOS still uses the inline HTML (M9) | iOS bundle resource |
| WKWebView: `import()` from blob URLs and the fake worker on iOS | M9 (Mac and a device) | `baseUrl` + a real Worker, or a classic-script build of pdf.js |
| Missing `ro-RO` voices on the emulator | **Moot since M5:** books are read only in `en-US` | — |
| Mockups: 5 of 6 screens are in `.claude/design/` (the Library with books is missing) | before M4 | ask for the missing mockup or derive it from existing components (card, `ProgressBar`, `BookCover`) |
| Native `Slider` (`@react-native-community/slider`): on Android the node is ≈ 18 dp tall (below the 44 pt target), and the empty track is barely visible | **Found in M1** (emulator); moved to M5 (step 12), where the page slider needs it | custom slider with Gesture Handler + Reanimated, with the same API as `shared/ui/Slider` |
| JS timers stop in the background on Android (`JavaTimerManager.onHostPause`) | **Solved in M5** | the sleep timer and the progress throttle compare an injected clock at sentence boundaries |
| Rounded, animated sentence highlight in nested `Text` (Fabric, Android) | **M5 step 10:** animated nested text costs 57 ms a frame (17 ms plain), so plain styles. **Closed in M8 step 6:** plain styles kept (player text p99 9 ms on the phone; no measured need for an overlay) | overlay from `onTextLayout`, or no transition |
| Foreground service refused (Android 12+), or events lost with the screen off | **Checked in M5:** 15 min with the screen off, no gap, with a partial wake lock | start only from the foreground; partial wake lock |
| Tab labels in the mockups: Bibliotecă / **Ascultă** / Setări (not "Player") | M0 (`ro.json`) | — |
| ~~Kokoro too slow on the owner's phone~~ | M6 step 2 | **happened** (RTF ≥ 1.19 on a Pixel 8 Pro): Piper read live, Kokoro prepared ahead into a disk cache (M6 step 7) |
| The APK grows by ~200–250 MB (Piper + Kokoro v1.0 + ONNX Runtime) | M6 step 9 ✅ (release 395.7 → 289.7 MB) | release `arm64-v8a` only; `espeak-ng-data` trimmed to English; drop Kokoro if size matters more |
| The Piper lessac voice is trained on a research-only dataset (Lessac Blizzard 2013: no voice synthesis products or services) | M6 step 9 | fine for personal use; before any public release swap it for a Piper voice with a permissive dataset, or keep Kokoro only (Apache 2.0) |
| sherpa-onnx native libraries with RN 0.88 / Gradle 9 / NDK, 16 KB page alignment; 1.13.8 (pinned for espeak-ng) gets no more fixes | M6 step 2 ✅ (aligned, builds) | Kokoro alone runs on 2.x if Piper is ever dropped |
| espeak-ng (GPL-3), used by Kokoro and Piper for pronunciation | M8 step 11: listed on the "Licențe" page; review before any store release (M8 → "Before a store release") | personal use only, or a licence review |
| Pitch without a native knob in Kokoro | M6 step 5 ✅ | `PlaybackParams.setPitch` on `AudioTrack` |
| Memory: Piper and Kokoro loaded together reach ~2 GB PSS (onnxruntime arenas grow with long sentences) | M6 step 10 ✅ (idle models freed: ~1 GB with one) | `onTrimMemory` frees both; the 30-minute run (postponed) measures memory over time |
| The 30-minute Piper run with the screen off (M6 "Done when") | postponed by the owner (2026-12-01); **M8 step 7** measured 3-min windows on the phone and extrapolated (Piper ≈ 2% of the battery per hour at 1.0×, no gaps) | optional, run by the owner on the phone |
| Export and import of a large backup block the JS thread (debug emulator, 9 books / 5.8 MB: export → share sheet 6.3 s, pick → dialog 7–9 s; mostly the full schema check of every chunk) | **Solved in M8 step 5** (phone, release): checks sliced, JSON built and files moved in pieces; longest stall 3,734 → 103 ms on export, none over 100 ms on import; progress lines | — |
| A restore stops the player and cancels imports, then rebuilds the store in place: a listener or service left on the old store would write after the restore | M7 step 8 ✅ (emulator; `takeOver`, `flushSettings`, `bookRelease`) | native activity restart |
| Stale files left in the app's storage by earlier builds (the M6 spike's model copies in `files/tts/`, 245 MB on the emulator) are invisible in the storage section | **Solved in M8 step 7:** `StaleTtsFiles`, once per install (owner, 2026-12-01) | a one-time clean-up of `files/tts/` except `espeak-ng-data` |
