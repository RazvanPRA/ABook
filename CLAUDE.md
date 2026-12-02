# ABook – Audiobook PDF

A React Native app (strict TypeScript) that imports a PDF from the phone, extracts its text locally and reads it aloud with the system TTS, sentence by sentence. **Frontend only, fully offline, UI in Romanian, books read only in English (`en-US`).**

## Sources of truth (read them before writing code)

| File                      | Contents                                                                                |
| ------------------------- | --------------------------------------------------------------------------------------- |
| `.claude/PROMPT.md`       | full requirements: stack, architecture, data model, PDF import, player, screens, tokens |
| `.claude/PLAN.md`         | milestones M0–M8, decisions taken, risks                                                |
| `.claude/plans/M<N>-*.md` | the steps of each milestone and what was found at each step                             |
| `.claude/design/*.png`    | screen mockups (the Library with books is missing)                                      |

## Mandatory rules

- **React Native CLI, no Expo.** No `expo*` package; ESLint blocks them. Native code (`android/`, `ios/`) is edited directly, not through config plugins.
- **The `modular-architecture` skill applies to every change** (size limits, layers, feature modules, tests, definition of done). When the prompt conflicts with the skill, the skill wins and the conflict is reported.
- **Load the matching skill before writing code:** `audiobook-storage` (persistence), `pdf-import-pipeline` (import), `tts-playback-engine` (player). Use the copies in `.claude/skills/`, aligned with RN CLI. The account copies (`anthropic-skills:*`) still mention Expo.
- **Every step ends with a green `npm run check`** and a separate commit. The step's plan is updated with what was found.

## Commands

```bash
npm run check          # typecheck + lint + prettier --check + jest (must be green)
npm test               # Jest only
npm run emu            # emulator + Metro + build only on native changes + launch app
npm run emu -- -SkipBuild | -EmulatorOnly | -ForceBuild | -ResetCache
npm run emu:rebuild    # forced build + cleared Metro cache
npx react-native-asset # after adding a font to assets/fonts
npm run pdf:webview    # regenerate the PDF WebView page (also on postinstall and in check)
npm run licenses       # regenerate the "Licențe" texts from assets/licenses + node_modules (also on postinstall and in check)
npm run dev:pdfs -- --push [--samples]  # test PDFs → .dev-pdfs/ → the app's files/dev-pdfs (abook://dev/pdf)
# abook://dev/tts (__DEV__): the device's voices and the events of a spoken sentence
npm run perf -- launch|startup|scroll|memory|battery [--serial X] [--label Y]  # M8 measurements → android/build/perf/ (AbookPerf markers: am start --ez abookPerf true)
npm run a11y -- --label <screen> [--serial X]  # accessibility audit of the screen on the device (labels, 44/48 dp targets, toggle states) → android/build/a11y/
npm run tts:model      # sherpa-onnx AAR + Piper/Kokoro models (pinned SHA-256) → gitignored assets; needed before any native build
npm run icon           # app icon from assets/brand/app-icon.svg on color.bg: Android adaptive + themed, legacy, Play Store, iOS (PNGs are committed)
```

The PDF WebView page (2.4 MB, gitignored) is generated from `src/services/pdf/webview/page` + `pdfjs-dist` by `scripts/build-pdf-webview.js`, twice: as a TS module (`src/services/pdf/webview/generated/`, for iOS, tsc and Jest) and as `android/app/src/main/assets/pdf-webview.html`, which Android loads by URL (`loadPdfWebViewSource.android.ts`, since M8 step 6; the Gradle build stops without it). A test fails when either is stale.

**Sample PDFs** for manual testing live outside the repo, in `C:\ModDeInvatare\Book-PDF`: _The Clean Coder_ (244 p.) and _Microservices Patterns_ (522 p., the real 300+ page PDF), both English (`en-US`). What each one exercises is in `.claude/plans/M3-import.md` → "Sample PDFs". Push one with `MSYS_NO_PATHCONV=1 adb push "C:/ModDeInvatare/Book-PDF/<file>" /sdcard/Download/`. Never copy them, or text from them, into the repo: both are copyrighted and one carries personal data in a watermark.

`npm run emu` runs `.claude/scripts/run-android.ps1`. Logs are in `android/build/run-android/`. Exit codes: 1 SDK/AVD/JDK, 2 emulator died, 3 boot timeout, 4 Metro, 5 build, 6 app not in foreground.

## Structure and layers

```
src/app/           navigation/ (RootStack + Tabs, abook:// linking), providers/, App.tsx
src/features/<f>/  library, import, book, player, settings; only index.ts is public
src/services/      pdf, text, tts, picker, share, bookRelease (no Redux, no UI)
src/repositories/  interfaces + Local* implementations; the only ones, with storage/, that touch storage
src/storage/       AsyncStorage / react-native-fs adapters, keys, migrations
src/shared/        ui (primitives), theme (tokens), i18n (ro.json), domain (BookId…), utils
```

Dependencies only point downward: `app → features → services → repositories → storage`, and `shared` is available to everyone. `eslint-plugin-boundaries` enforces:

- between features, imports go only through `index.ts`;
- features import only types from `repositories`;
- circular imports are forbidden.

The tests in `__tests__/lint/` prove the rules are active. If you change `eslint.config.js`, update those tests too.

Other rules enforced by lint: no hex colors outside `src/shared/theme`, AsyncStorage and FS only in `src/storage` and `src/repositories`, no `any` and no `!`.

Branches: `main` ← `dev` ← `m<N>-<name>` (for example `m0-fundatie`, `m0-schelet-rn`). Push and PR only on request.

## Pitfalls found in M0 (don't rediscover them)

- **JDK:** RN 0.88 accepts JDK 17–20, and `JAVA_HOME` on this PC is 25. The script picks JDK 17 for the build only. For manual Gradle: `$env:JAVA_HOME="C:\Program Files\Eclipse Adoptium\jdk-17.0.20.101-hotspot"` and `.\gradlew.bat` (with `.\`).
- **TTS:** `react-native-tts` doesn't compile with Gradle 9 (`jcenter()`). The voice will be a custom TurboModule, `AbookTts`, in M5.
- **AsyncStorage 3.x:** uses Room/SQLite and the `getMany` / `setMany` / `removeMany` API (not `multiGet`). It has no `AsyncStorage_db_size_in_MB`. Values stay under ~256 KB, because the `CursorWindow` read limit is 2 MB.
- **Testing Library v14:** `render`, `renderHook` and `fireEvent.*` are async, so they are used with `await`. The tabs (custom `BottomTabBar`, since M1) have the `tab` role and the `selected` state.
- **ESLint 9:** the `ft-flow` plugin from the RN config is removed, because it hangs. `import/no-cycle` works with `disableScc: true`. In Jest, ESLint gets its config via `overrideConfig`, because ESLint 9 loads it through dynamic `import()`, which Jest doesn't support.
- **ESM packages in Jest:** add them to `ESM_PACKAGES` in `jest.config.js`. Native mocks live in `jest.setup.js`.
- **Node types:** app code doesn't see them. Tests that use `fs`/`path` start with `/// <reference types="node" />` and `@jest-environment node`.
- **Fonts:** files carry the PostScript name (`Inter-Regular`, `SpaceGrotesk-Bold`…), so `fontFamily` is the same on both platforms. Space Grotesk has no static SemiBold. A new font requires `npx react-native-asset`, and `__tests__/fonts` checks the linking.
- **Splash:** regenerate with `npx react-native-bootsplash generate assets/brand/splash-logo.svg --platforms=android,ios --background=111316 --logo-width=96`. The generator rewrites `AndroidManifest.xml`; afterwards check the comments and the `abook://` intent-filter.
- **Android manifest:** `INTERNET` exists only in `src/debug`, and `src/release` removes the network permissions. `__tests__/native` guards the rule.
- **Committing from PowerShell 5.1:** messages with double quotes break inside a here-string. Write the message to a file and use `git commit -F <file>`. Write the file with the Write tool, not with `Set-Content`, which puts a BOM in the message.

## Pitfalls found in M1

- **Line endings:** `core.autocrlf=true` in the global Git config rewrote the working copy with CRLF on every `git switch`, and `prettier --check` failed on the whole repo. `.gitattributes` now has `* text=auto eol=lf`; don't remove `eol=lf`.
- **Reanimated 4.7 in Jest:** the official mock (`react-native-reanimated/mock`) crashes on import, because `setCSSEventHandler` throws in JSReanimated. `jest.setup.js` has a minimal manual mock; extend it when you use a new Reanimated API.
- **Lucide in Jest:** Jest resolves `lucide-react-native` to the `.mjs` build, which the RN transform skips. `moduleNameMapper` points it to `dist/cjs`. In Lucide 1.75, `MoreHorizontal` is called `Ellipsis`.
- **`StatusBar` in RN 0.88:** no longer has `backgroundColor` (edge-to-edge). The background comes from the root view, with `color.bg`.
- **Group roles:** a `radiogroup` or `tablist` container stays non-accessible (otherwise TalkBack swallows the children), so `getByRole('radiogroup')` doesn't find it. Look it up by label and check `props.accessibilityRole`.
- **The `local/max-props` rule** (≤ 7, in `eslint-rules/max-props.js`): counts the own members of `*Props` types and the destructured properties of PascalCase components. Group related props into an object (e.g. `Slider.range`, `ScreenHeader.back`).
- **Primitives don't know i18n:** they receive already-translated texts, including accessibility labels (e.g. `BookCover.accessibilityLabel`). The units for `formatBytes` / `formatDuration` come from `ro.json` → `format.*`, as a parameter.
- **UI catalog:** `abook://dev/ui` (`__DEV__` only), with all primitives. To check accessibility on the emulator: `adb shell uiautomator dump /sdcard/ui.xml` (labels, `checked`, `selected`, `enabled`, sizes).
- **Screenshots from PowerShell:** `adb exec-out screencap -p > f.png` corrupts the PNG (encoding). Use `adb shell screencap -p /sdcard/x.png` + `adb pull`.
- **`npm run check` with the emulator and Metro running** is much slower (`eslint .` ~90 s); run it in the background, with output to a file, not through a buffering pipe.

## Pitfalls found in M2

- **Storage access:** only through repositories (`src/repositories/{book,progress,settings,boot,storage,backup}`), built in `app/dependencies.ts`. Features get `AppDependencies` as the RTK thunk `extra`, never an implementation. Keys come only from `storage/keys.ts`: lint rejects `'abk:…'` / `` `abk:…` `` literals elsewhere in code.
- **Two lint rules share `no-restricted-syntax`** (hex colors and storage keys). In flat config a later block **replaces** the rule's options for the files it matches, so `eslint.config.js` has one block per file group with exactly the selectors that apply. Don't add a third block for the same rule without merging.
- **Fakes for storage tests:** `src/storage/testing` (`InMemoryKeyValueStore`, `InMemoryFileStore`): call log for write order, `failNext(op, { skip })` to crash on the n-th call. Domain samples (`BOOK_IDS`, `makeMeta`) live in `shared/domain/__fixtures__`, so feature tests may use them (`boundaries` forbids value imports from `repositories/` in features, tests included). Files under `__tests__/` are always suites, so shared test data goes in `__fixtures__/`.
- **RNFS in Jest:** `@dr.pogodin/react-native-fs` reads native constants on import and ships no mock. `jest.setup.js` has an in-memory mock (`__writeFile`, `__reset` via `jest.requireMock`).
- **Redux in Jest:** `immer`, `reselect`, `redux`, `redux-thunk` and `react-redux` are in `ESM_PACKAGES`, because Jest resolves them to their ESM builds.
- **zod in Metro:** zod 4's ESM build uses `export * as x from`, so `babel.config.js` needs `@babel/plugin-transform-export-namespace-from` (before the worklets plugin, which stays last). Jest loads zod's CJS build and **doesn't** catch this: a new dependency in the bundle must be checked on the emulator. After any Babel change, run `npm run emu -- -SkipBuild -ResetCache`. The first `npm run check` after it can fail with `EPERM` on the Jest transform cache (parallel workers on Windows); rerun it.
- **`crypto.getRandomValues`:** Hermes lacks it, so `react-native-get-random-values` is the first import in `index.js` (needed by `uuid`).
- **Boot:** `useBootstrap` runs migrations → one `getMany` snapshot → order repair → interrupted imports without their PDF `failed` (the others resume after hydration, `resumeImports`, since M3) → orphan sweep, and the navigator mounts only after it (so `BootSplash.hide` waits). A deep link that arrives **during** bootstrap is lost (a cold start with the link works); see the risk in `PLAN.md`.
- **Storage inspector:** `abook://dev/storage` (`__DEV__` only): real keys and files next to the store, and delete all. It adds no made-up books (since M4): on the emulator, test only by importing the PDFs from `C:\ModDeInvatare\Book-PDF`; what they can't cover stays in Jest. App files: `adb shell run-as com.abook ls files/books`.
- **adb from Git Bash:** prefix with `MSYS_NO_PATHCONV=1`, otherwise `/sdcard/…` becomes `C:/Program Files/Git/sdcard/…`. If `npm run emu` exits with 6 because another app is in the foreground, close that app and rerun the script.

## Pitfalls found in M3

- **Dev-only reload on the first import:** while the system picker is open, the HMR socket can drop ("Fast Refresh disconnected"). The next dynamic `import()` (the 2.4 MB WebView page) then reloads the JS (`HMRClient.js`: "Bundle Splitting – Metro disconnected"). The boot resume finishes the import, but form edits are lost and the screen closes. On the emulator, test the import screen from the second import of a session on.
- **LogBox toast:** in dev, after any `logger.warn`, "Open debugger to view warnings" covers the bottom button and takes its taps.
- **Fast Refresh and `dependencies.ts`:** `App` pins its services and store on the first render. Don't read `getAppServices()` elsewhere at render time, or the PDF host and the extractor end up on different transports ("WebView did not start").
- **Hermes `Intl`:** plural rules give `other` for every Romanian count. Use `romanianPlural` and explicit keys (`….one/few/other`), not i18next `count` plurals; `String.prototype.normalize` is avoided too.
- **Regex cost in Hermes:** on chapter-sized text, `/\S*$/` searches and `slice` per match are quadratic (650 ms per chapter). Walk from the index, or use sticky regexes.
- **Import storage order:** chunk → toc → `processedPages` (plus the form) per chapter, `ready` last. The resume relies on it. The pipeline runs only through `guarded` (`state/pipelineRunner.ts`), which queues and cleans up.
- **pdf.js 6.5** is ESM only: page and worker are inlined at build time, with a CSP that blocks the network. `react-native-webview` 14 needs `WebView<object>` under strict TS.
- **`@react-native-documents/picker`:** the `content://` URI is copied directly by RNFS `copyFile`; no `keepLocalCopy`.
- **Emulator automation:** `uiautomator dump` fails ("could not get idle state") or takes seconds while an import runs; tap by coordinates then.

## Pitfalls found in M4

- **Deep links while JS is loading** reach nobody, and `getInitialURL` reads the activity's intent: `MainActivity.onNewIntent` must keep calling `setIntent`. After JS starts, `usePendingLink` keeps the last link until the navigator mounts.
- **Deleting a book:** only through `deleteBook` (`features/book`), which first awaits `cancelImportOf`. That marks the book (`discardedBooks.ts`), so no queued import of it starts; nothing may write a book's keys after that (see `removeBookmark`).
- **Clipped labels on Android (RN 0.88):** a one-line text next to an icon can lose its last word from the second time it is shown. `Button` adds a no-break space; check other such rows by opening the screen twice.
- **FlashList 2 in Jest** needs `@shopify/flash-list/jestSetup` (in `jest.setup.js`). Screen tests over the real repositories live in `app/__tests__` with `fakeApp`.
- **`uiautomator dump`** also lists views hidden from TalkBack.

## Pitfalls found in M5

- **`AbookTts` is our own TurboModule:** Codegen from `specs/` (`codegenConfig` in `package.json`, `AbookSpecs`), Kotlin in `android/…/com/abook/tts`, registered in `MainApplication`. A spec change needs a native build. iOS (`ios/ABook/Tts/AbookTts.mm`) has never been compiled.
- **Without a voice of the language, Google TTS still reports start and done** and says nothing useful. The session never speaks before `pickVoice` found one. The emulator image has English voices only.
- **JS timers stop in the background on Android.** Nothing of the player may rely on `setTimeout` there: sleep timer and progress throttle compare `Date.now()` at sentence boundaries.
- **The player lives in a runtime per store** (`features/player/state/runtime.ts`). Android can create the screen, and so a new store, in the same process: `createPlayerListeners` calls `takeOver`, which disposes the old player. Don't add a second owner of the voice.
- **Progress writer:** a write loop that can finish synchronously must not be stored after it ran (`running ??= …`); this once stopped every save after a background flush.
- **Deleting or restarting a book** goes through `BookRelease` (`services/bookRelease`): the player stops and drains its write before the keys are removed.
- **Nested `Animated.Text` lays the paragraph out at each frame** (57 ms per frame): the highlight is a plain style.
- **Jest:** Gesture Handler 3 needs `disableRootViewCheck`; the Reanimated mock needs `useEvent` and `setGestureState`; `useSharedValue` keeps its object between renders.
- **Emulator checks:** the AsyncStorage database can be read with `adb exec-out run-as com.abook cat databases/AsyncStorage-wal`; `abook://dev/storage` counts keys. Don't touch the emulator during a timed run (a volume key once paused one), and don't edit sources while one runs (Fast Refresh may reload the app).
- **`npm run emu` from a tool call never returns** (Metro keeps its pipe): start it with `Start-Process` and read `android/build/run-android/`.

## Pitfalls found in M6

- **Neural voices** (Piper live, Kokoro prepared ahead) run in `AbookTts` through sherpa-onnx **1.13.8**, pinned: 2.x dropped espeak-ng, which Piper needs. Models and the AAR are never committed; `npm run tts:model` fetches them, and the build stops without them (`-PwithoutTtsModels` builds without). Decisions and findings: `.claude/plans/M6-neural-voice.md`.
- **The sherpa-onnx generate callback must be a named class** (`SynthCallback`, kept by R8): a Kotlin 2 lambda has no `invoke([F)` and the JNI aborts the process.
- **Two synthesis threads** (`abook-neural-live`, `abook-neural-prepare`) and one lock per model in `ModelHost.use`: never call an `OfflineTts` outside `use`. onnxruntime's worker threads inherit the creator's name, so `top -H` shows each name twice.
- **Release ABIs:** `ndk.abiFilters` on a build type is joined with React Native's `defaultConfig` filter and narrows nothing; release drops the other ABIs with `androidComponents.onVariants(withBuildType("release"))` and `packaging.jniLibs.excludes`.
- **Release builds:** `run-as` doesn't work, so the app's files are seen only in debug; on release use `logcat` (tag `AbookNeural`) and `dumpsys meminfo` / `dumpsys audio` (the app's `AudioTrack` shows `state:started` while it speaks).
- **Gradle logs written from PowerShell are UTF-16:** read them with `iconv -f utf-16` or `grep -a`.
- **The owner's phone:** never pull down or screenshot the notification shade; check the app's notification with `dumpsys notification`. Prefer checks of 1–4 minutes with an expected log line. To run on battery (Doze, "toată cartea" off the charger) use adb over Wi-Fi (`adb tcpip 5555`, then `adb connect <ip>:5555`).
- **Charging can be simulated** with `adb shell dumpsys battery unplug` / `reset`; Android 12+ refuses a foreground service started from the background, so `PrepareService` stays while unplugged and only pauses.

## Pitfalls found in M7

- **A restore re-boots the app in place.** `App` pins the services and owns a `generation` counter; `AppSession` (keyed by it) owns the store, `useBootstrap` and the navigator. Anything per store goes in the session. Services, UI providers and the PDF host live outside it, so they survive a restore. Only the first session opens the start link. Orchestration: `app/restore/restoreLibrary` (flush settings, `bookRelease.release(id, 'restarted')` + `cancelImportOf` per book, `restore`, `keepPrepared`). Decisions and findings: `.claude/plans/M7-settings-storage-backup.md`.
- **A new storage key or a new `Settings` field breaks backups unless handled.** `repositories/backup/backupKey.ts` lists every key kind and its schema, and an unknown key rejects the whole backup. A new `Settings` field needs a migration (`addSettingsField`): `settingsFromStored` fills missing fields, but backup validation is strict, so older backups must migrate, not fail.
- **The export prunes, the import refuses.** `pruneEntries` leaves out whatever `validateEntries` would refuse (logged), so an export always restores. Its test once caught a missing chapter part being treated as a missing meta.
- **Backups and files:** the version lives only in the envelope (`abk:schemaVersion` among the entries is an unknown key). A picked backup is a `content://` URI: `BackupRepository.read` copies it into the cache, then reads it. `react-native-share` serves the app's cache through its own FileProvider. The picker asks for `application/json` plus `application/octet-stream`. `InMemoryFileStore` keeps text files as strings (`addText`, `textOf`).
- **Generated audio is native-owned:** `getStorageInfo`, `setPreparedCap` (sent on `settingsHydrated` and on change), `removeAllPrepared` and `keepPrepared` in `AbookTts`. "Șterge audio generat" goes through the player (`generatedAudioClearRequested` → `restartPreparation` → `generatedAudioCleared`). Settings re-reads sizes through the `storageRevision` slice, not through `abk:settings`.
- **A paused play must not show "playing":** `isPlayOn` counts `preparing`. Kokoro progress events arrive while paused, so the bridged branch updates `preparing` only while `wantsPlay` (it used to leave the pause button stuck).
- **Reuse before writing:** UTF-8 sizes come from `shared/utils/utf8ByteLength`, and `FONT_SCALE_NAMES` / `useFontScaleName` name text sizes.
- **Emulator:** after hours with Piper and Kokoro loaded (2.4 GB) the emulator thrashes (load 40, a "system isn't responding" dialog), and `uiautomator dump` / `screencap` hang. Force-stop the app or cold boot the emulator. Taps lag while Kokoro synthesizes. After `adb uninstall` + `adb install`, the first bundle load can fail ("Unable to load script"): run `npm run emu -- -SkipBuild`. The first play on a fresh install asks for notification permission, which covers the controls.
- **Editing with `perl -0pi`:** with `|` as the delimiter, an escaped `\|` in the pattern makes an empty alternative, and the replacement lands at the top of the file. Use another delimiter, or the Edit tool.

## Pitfalls found in M8

- **Measuring in release:** launch with `npm run perf -- launch` (`--ez abookPerf true`); `AbookPerf` lines go through `console.log`, which reaches logcat (`ReactNativeJS`) in release too. The main log buffer is 256 KB and `uiautomator` dumps fill it, so stream `adb logcat -v epoch -s ReactNativeJS:I` to a file during a measurement (not `-T 1`, which caught nothing). The first launch after `adb install` can come up without markers: launch again and look for `jsStart`. Decisions, numbers and findings: `.claude/plans/M8-performance-accessibility-polish.md`.
- **`dumpsys gfxinfo com.abook reset` blocks the app's JS thread for 0.3–1.2 s**, and the final dump for ~0.1–0.2 s. `perf scroll` waits 3 s after the reset; a stall at the start or end of a run is the tool's.
- **Phone input:** every scripted tap, swipe or key first checks that ABook (or the picker it opened) is in front (`requireForeground` in `scripts/perf`): an incoming call once took the screen mid-run. The share sheet lists the owner's contacts: never tap it, dismiss with Back only when the sheet is in front. Opening a chapter from the contents starts playback.
- **Large text through RNFS blocks JS:** `writeFile` / `readFile` with `'utf8'` encode in JS (reading 5.7 MB blocked 626 ms). Go through the `FileStore` (`storage/reactNativeFsText`, 256 K pieces), build big JSON with `backupText`, and cut long loops with `createTimeSlicer` (`shared/utils`).
- **Release builds have no `run-as`:** on the phone, check storage through the Settings line ("Stocare: fișiere PDF …"). In debug, `node:sqlite` (Node 24) reads the pulled `databases/AsyncStorage{,-wal,-shm}` (table `Storage`).
- **adb over Wi-Fi** can ask for authorization again mid-run, and after an adb server restart the phone may come back on a new address: `adb mdns services`.
- **Licences:** `npm run licenses` builds the "Licențe" texts (gitignored module, hashed). A new dependency or a version bump changes the hash, and `check` regenerates it. A new notice needs a file in `assets/licenses/`, an entry in `NOTICE_FILES` and `NoticeId`, and a title in `ro.json` (`settings.licenses.*`). Licence paragraphs are reflowed for a narrow screen (`build-licenses.js` → `reflowParagraph`).
- **Accessibility checks:** `npm run a11y` audits a dump (`hitSlop` doesn't show in it, so check small targets in the code). Input injected by adb bypasses TalkBack's touch exploration, so gestures are checked by hand. An option sheet's backdrop shares the cancel label: tap the smallest matching node.
- **System text size:** `fontScale` is in `MainActivity`'s `configChanges`, and `useFontScaleRemount` remounts the navigator on the same screen. RN re-reads `fontScale` only in `onHostResume`, so a change from adb while the app is in front shows only after the next resume.
- **Mockups are 2 px per dp** (the emulator 3 px per dp): compare in dp. `sharp` (in `node_modules`) crops screenshots; there is no Python on this PC.
- **Kokoro preparation follows the voice:** a voice change calls `stopPreparation` at once; before, a paused player kept the prepare thread at 40–140% of a core.
