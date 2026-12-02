# M8 – Performance, accessibility and polish

Branch: `m8-performanta`, created from `dev` after `m7-setari-stocare` is merged into it (PR on request). References: `PLAN.md` (M8 and the risks), `PROMPT.md` §8 (targets, accessibility, *Definition of done*) and §7 (screens), `.claude/design/*.png`, the skills `modular-architecture`, `tts-playback-engine`, `audiobook-storage`, `pdf-import-pipeline`.

## Context and goal

M0–M7 built the whole app and checked it mostly on the emulator, in **debug** builds. PROMPT §8's targets apply to a **release build on a real Android phone**, and they haven't been measured there yet. M8:
- measures startup, smoothness, import, memory, backup and the neural voice in release, on the owner's phone (Pixel 8 Pro), and fixes whatever misses the targets;
- does the accessibility pass (TalkBack, enlarged font, contrast, targets);
- compares the 6 screens with the mockups, in all their states;
- closes the risks left for M8 and ticks the app's *Definition of done*.

Out of scope: **iOS** (postponed to M9, which needs a Mac: compiling `AbookTts.mm`, WKWebView + pdf.js, background playback, the neural voice on iOS); new features; a store release.

## Decisions

From the owner (2026-12-01):
1. **iOS is postponed explicitly** to a new milestone M9, which needs a Mac and an iPhone. M8 is Android only. The iOS risks in `PLAN.md` move to M9.
2. **Short measurements, extrapolated.** Battery, CPU and gaps are measured in repeated 3–4 min windows on the phone (`dumpsys batterystats`, `dumpsys cpuinfo` / `top`, `waitedMs` in logcat) and extrapolated to an hour. The 30-minute Piper run (from M6) and the 1-hour run stay **optional**, for the owner to run themselves; the plan gives the command and the expected log line.
3. **`files/tts/` is cleaned up automatically, once per install:** at native startup, everything in `files/tts/` except `espeak-ng-data` is deleted, guarded by a flag (SharedPreferences), before `EspeakData` copies anything.
4. **Licences: personal use, documented.** An in-app "Licențe" page (Settings) shows the notices (`NOTICES.txt`: sherpa-onnx, ONNX Runtime, espeak-ng GPL-3, Kokoro, Piper lessac + its research-only dataset; the fonts' OFL). `PLAN.md` records that a store release needs a review (replacing Piper lessac, GPL-3).

From planning:
5. **Measure first, fix only what misses.** Step 3 sets the baseline in release on the phone. Steps 4–7 fix only what misses a target, and each fix is measured again.
6. **Measurement tools that stay in release:** native/adb measurements (`am start -W`, `dumpsys gfxinfo … framestats`, `dumpsys meminfo`, `batterystats`) and one JS marker, a logcat line `AbookPerf` (first useful screen, import stalls > 100 ms, backup timings), active only behind a flag sent through a deep link / intent extra, never on by default. No new dependency.
7. **Book-PDF only on the device.** What it can't cover (200 books, scanned / protected / corrupt) stays in Jest and is reported as not verified on a device. A larger library on the phone comes only from re-importing the two books ("Păstrează ambele").
8. **Short phone checks (1–4 min)** with an expected log line, as in M6/M7. Never pull down the notification shade on the phone (`dumpsys notification`).

Targets (PROMPT §8): startup < 1.5 s to the first useful screen; 60 fps (janky frames < 5%) scrolling the library and the player text; no JS stall > 100 ms while importing `Microservices-Patterns.pdf`; ≤ 3 chapters in memory and the PDF never fully in JS; backup export / restore without a frozen UI (progress shown if > 1 s).

## Design (expected)

```
.claude/scripts/perf-*.ps1           startup (am start -W ×10), gfxinfo, meminfo, batterystats windows → android/build/perf/
src/shared/utils/perfLog.ts          AbookPerf marker (off by default, flag from abook://dev/perf or an intent extra)
src/app/                             first-useful-screen marker; deferred post-boot work (if step 4 needs it)
src/repositories/backup/             export: structure + key checks only; import: validation in batches with a yield
src/features/settings/               backup progress; "Licențe" page (LicensesScreen or a section)
android/…/tts/neural/StaleTtsFiles.kt  one-time clean-up of files/tts/ (decision 3)
scripts/a11y-audit.js                parses `uiautomator dump`: clickable with no label, target < 48 dp, missing state
```

The exact units are settled in each step, after the measurements.

## Steps

Each step ends with a green `npm run check` and its own commit. Its section here gets "**Done** (date). Findings: …".

### M8a – Measurement

#### 1. Branch and plan
- Branch from `dev` (with M7 merged). This plan, the `PLAN.md` pointer, iOS moved to M9 in `PLAN.md` (milestone + risks), the decisions above.

**Done** (2026-12-01). Findings: M7 was already merged into `origin/dev` (PR #10); local `dev` was 11 commits behind and was fast-forwarded before branching. `PLAN.md` now has an M9 – iOS section (compiling `AbookTts.mm`, WKWebView + pdf.js, background playback, the neural voice on iOS, VoiceOver), and the three iOS risks point to M9. The M8 section keeps only Android work: TalkBack (VoiceOver moved to M9), and battery measured in short windows. Python isn't installed on this PC, so edit with the Edit tool or Node scripts.

#### 2. Measurement tools
- `perfLog` + the first-useful-screen marker (Library rendered with data, or the empty state); the import stall ticker from M3 (16 ms, logs only stalls > 100 ms) moved behind the flag.
- `perf-*.ps1` scripts: cold startup ×10 (median, p90), `gfxinfo` reset → scroll by `adb shell input swipe` → janky frames, `meminfo` during playback, `batterystats` reset → window → per-uid estimate. Results in `android/build/perf/` (gitignored).
- Release build on the phone (arm64, debug signing, as in M6).
- **Tests:** the marker is off by default and logs once; the scripts' parsing (pure JS functions, if any).

**Done** (2026-12-01), except installing on the phone (it wasn't connected; see below). Findings:
- **Flag: an intent extra only, no deep link.** `MainActivity` overrides `getLaunchOptions` and turns `--ez abookPerf true` into the `perf` initial prop of `App`. JS has it on the first render, with nothing async, so `jsStart` is the first marker. A deep link would arrive after the start being measured, and it would also need a route.
- **Units:** `shared/utils/perfLog` (`createPerfLog(write)`, `enable`, `mark`, `markOnce`; one line `AbookPerf <event> k=v…` through `console.log`, which reaches logcat under `ReactNativeJS` in release too; `logger` stays silent there) and `shared/utils/stallMeter` (pure). In `app/perf/`: `usePerfLaunch` turns the log on during the first render and marks `jsStart`; `useStallTicker` (16 ms, logs `stall ms=…` over 100 ms) runs only in the foreground and restarts when the app comes back, because JS timers stop in the background. `AppSession.onReady` marks `firstScreen` once: the navigator mounts only after hydration, so this is the Library with its data, the empty state, or a linked screen. `noteWait` (player) marks `wait ms=…` for every counted sentence that waited for its audio, for any voice. Those are the gaps of step 7: `waitedMs` is never logged natively.
- **The M3 stall ticker no longer existed** (it was temporary). Only `app/dev/pdf/JsTicker` (50 ms, dev screen) is left, and it stays.
- **The scripts are Node, not `.ps1`:** `scripts/perf.js` (`npm run perf -- launch | startup | scroll | memory | battery`, with `--serial`, `--label`) plus `scripts/perf/{adb,commands,battery,parsers}.js`, so the parsing is tested in Jest like the other `scripts/`. Results are JSON files in `android/build/perf/`.
  - `startup`: cold ×runs, taking `am start -W` and logcat (the system's `Start proc …:com.abook/` → `jsStart` / `firstScreen`, plus `Displayed`), then warm ×runs.
  - `scroll`: `gfxinfo reset`, then swipes on the open screen (down, then up), then janky % and p50–p99.
  - `memory`: `meminfo` samples.
  - `battery`: a `batterystats --reset` window (`--unplug` simulates battery); reports the app uid's estimated mAh, CPU ticks from `/proc/<pid>/stat` (% of one core), PSS at the start and end, and the `wait` lines streamed from logcat. It extrapolates mAh and battery % to an hour.
- **Checked on the emulator (debug, so the numbers mean nothing):** every command ran against real output. The real `batterystats` line is `UID u0a232: 0.00267`, with no per-part breakdown on the emulator, so `cpuMAh` is null there. The battery %/hour was rounded to 0.1 and showed 0, so it now keeps two decimals. `stall` lines reach logcat (debug JS: 100–390 ms while swiping).
- **Release build:** `gradlew assembleRelease` (JDK 17) succeeded; the APK is 303,831,723 B (289.8 MB, as in M6). **For step 3:** besides `arm64-v8a` (20 libs, 45.6 MB), the APK still carries React Native's 6 core libraries for `armeabi-v7a`, `x86` and `x86_64` (33 MB uncompressed). The `jniLibs.excludes` of M6 don't catch them. Install: `MSYS_NO_PATHCONV=1 adb -d install -r android/app/build/outputs/apk/release/app-release.apk` (same debug key, so the data stays). The phone wasn't connected, so installing and checking `AbookPerf` in release (that `console.log` reaches logcat there) move to the start of step 3.
- **Tests:** `perfLog` (off by default, `markOnce`, nothing used up while off; the app-wide log is off), `stallMeter`, `usePerfLaunch` / `useStallTicker` (fake timers; nothing in the background; no stall after coming back; stops on unmount), `App` with and without `perf` (`jsStart`, then `firstScreen`, and nothing on a normal launch), the `wait` marker, the `MainActivity` extra (`__tests__/native`), and the script parsers on sample outputs (`__tests__/scripts/perf.test.ts`).

#### 3. Baseline on the phone (release)
- Startup (cold / warm), library scroll (the books on the phone, re-imported up to ~10), player text scroll (a long chapter of *Microservices Patterns*), importing the 522-page book (stalls, total time), memory while playing (Piper, Kokoro, system; chapters in the cache), backup export and import (5–6 MB), release APK size.
- **Result:** a table "measured / target / OK?" in this plan. It decides which of steps 4–7 have work.

**Done** (2026-12-02), except the backup import timing and the battery windows (both below). Pixel 8 Pro over adb Wi-Fi (`192.168.0.122:5555`, later `192.168.1.4:5555`; Windows didn't see it on USB). Release APK from step 2 plus the `import` marker below, launched with `npm run perf -- launch`. The battery was at 10–12% and charging, so the battery / CPU windows move to step 7, as planned. Raw results are in `android/build/perf/*.json`.

| What | Measured (release, phone) | Target | OK? |
| --- | --- | --- | --- |
| Cold start → `firstScreen` (×10) | median 325 ms, p90 334 ms (`am start` TotalTime 153 ms; `jsStart` 152 ms) | < 1.5 s | ✅ |
| Warm start (×10) | median 35 ms (HOT) | — | ✅ |
| Library scroll, 10 books (×2, 8 swipes each way) | 0 janky of ~1,560 frames, p99 8–9 ms; after a cold start 0.13% janky, p99 10 ms | janky < 5% | ✅ |
| JS during the first library scroll | one stall of 301 ms at the first swipe after a cold start (116–420 ms in another first run); none after | no stall > 100 ms | ❌ step 6 |
| Import, 522 p. (*Microservices Patterns*) | first chapter 2.6–2.8 s; whole 9.3 s (`import` marker) | — | ✅ |
| Import, 244 p. (*The Clean Coder*) | first chapter 2.8 s; whole 6.3–6.6 s | — | ✅ |
| JS stalls while importing | 5–6 stalls of 101–203 ms per import; 338 ms once (first import of the session, around the pick / duplicate check) | none > 100 ms | ❌ step 6 |
| Player text scroll (ch. 3, 45 pages; ×2) | 0.25% janky of ~400 frames, p99 10–13 ms | janky < 5% | ✅ |
| JS while scrolling the player text | 904 ms at the first swipe (303 ms at the next run's), plus 131–193 ms ones; 178 / 193 ms in an earlier try | no stall > 100 ms | ❌ step 6 |
| Memory, player open and paused | 174 MB PSS (Java 8 MB, native 33 MB) | — | recorded |
| Memory, system voice playing (~1 min) | 217–224 MB PSS for the app (Google TTS speaks in its own process) | — | recorded |
| Memory, Piper playing (~1 min) | 443–667 MB PSS; model loaded in 945 ms; counted waits 13–25 ms | — | recorded |
| Memory, Kokoro playing (~1 min, Piper reading while Kokoro prepares) | 1.05–1.24 GB PSS; waits 10–22 ms | — | recorded (M6: ~1 GB with one model) |
| JS while playing | one stall of 122 ms (Piper) and one of 107 ms (Kokoro) in ~1 min each | no stall > 100 ms | ⚠ step 6 |
| Chapters in memory | not visible from outside in a release build | ≤ 3 | step 6 (counter) |
| Backup export, 10 books | tap → share sheet 4.27 s; **one JS stall of 3,734 ms** (frozen UI) | no frozen UI | ❌ step 5 |
| Backup import | not measured: needs a backup file in `Download` (see below) | no frozen UI | step 5 |
| Release APK | 303,831,879 B (289.8 MB); ~33 MB of RN libraries for 3 unused ABIs (step 2) | — | recorded |

Findings:
- **`console.log` reaches logcat in release** (`ReactNativeJS`): the markers work without native code.
- **The import marker:** step 2 gave no total import time, because the book is ready before the UI can be polled (renaming and navigating take longer). `continueBook` now logs `AbookPerf import pages=… from=… ms=…` (the context's clock, from opening the copy to `ready`), with a test.
- **The logcat main buffer is 256 KB** and `uiautomator` dumps fill it within minutes, so lines read afterwards with `logcat -d` were lost. Stream `adb logcat -v epoch -s ReactNativeJS:I` to a file during a measurement (it replays the buffer first, so compare times with the phone's `date +%s`).
- **The system picker** opens on "Recent" and its search covers only Recent. Open "Downloads" from the drawer once and it remembers it. *The Clean Coder* isn't in Recent.
- **Opening a chapter from the contents starts playback** (the player plays on open); it was paused after ~3 s. Measurements that must stay silent open the player and pause at once.
- **adb over Wi-Fi asked for authorization again** mid-run ("device still authorizing", then `unauthorized`). After an adb server restart the phone also came back on a new address (DHCP): `adb mdns services` shows it.
- **Memory is measured with media muted** (`cmd media_session volume --stream 3 --set 0`, restored after): the voice runs the same at volume 0. The system voice's track belongs to `com.google.android.tts`, not the app.
- **The share sheet lists the owner's contacts as direct targets.** Never drive it by taps on the phone. The backup was not shared (dismissed with Back), so the import timing needs a backup the owner saves to `Download` (or one exported on the emulator). Measure it at the start of step 5, before the fix.
- **Steps with work:** 4 (startup), **none**. 5 (backup), **yes**: a 3.7 s freeze on export. 6, **yes**: JS stalls over 100 ms while importing (101–338 ms), at the first library scroll (~300 ms) and at the first player text scroll (up to 904 ms); frames stay smooth everywhere, so the work is on the JS thread, not in rendering. 7: the measurements only (battery once the phone is charged) and the `files/tts/` clean-up.
- **Left on the phone:** 10 books (re-imports of the two Book-PDF files, some titled "MP perf N" / "CC perf N"), for the later scroll checks; the voice is back on the system voice, as before the measurements.

### M8b – Performance fixes

#### 4. Startup
- Only if > 1.5 s: delay the post-boot work (`listVoices`, `storageInfo`, `keepPrepared`, `setPreparedCap`) until after the first frame, check that boot stays at a single `getMany` (PROMPT §8), lazy screens / modules not needed for the Library (the WebView page is already on demand).
- **Tests:** the boot order (deferred work runs after hydration, not before); measured again.

**Not needed** (2026-12-02): step 3 measured a cold start of 325 ms (p90 334 ms) to the first useful screen in release on the phone, well under 1.5 s. Nothing changed.

#### 5. Backup without a frozen UI (M7 risk)
- Export: structure and key checks only (`backupKey` + the parts manifest), with the full schemas kept for import. Import: `validateEntries` in batches with `await` between them. A progress line ("Se verifică backup-ul…") in `BackupSection` / `BackupImport`.
- **Tests:** export prunes the same things as before (except invalid values, which import still refuses); validation in batches gives the same result as in one pass; an invalid backup still writes nothing (call log).

**Done** (2026-12-02). Pixel 8 Pro, release, `AbookPerf` markers, 10-book library (export, 8.9 MB) and the M7 test backup (9 books, 5.7 MB, pushed to `Download` and deleted after; the restore was cancelled at the dialog each time):

| | Before | After | Target |
| --- | --- | --- | --- |
| Export: longest JS stall | 3,734 ms (one block) | 103 ms | no frozen UI |
| Export: tap → share sheet | 4.27 s | ~3.3 s (read 373 ms, check 265 ms, build + write the rest), UI live | progress if > 1 s ✅ |
| Import read: longest JS stall | 773 ms | none over 100 ms | no frozen UI ✅ |
| Import read: pick → dialog | ~1.6 s | ~1.6 s (load 832 ms, check 231 ms) | progress if > 1 s ✅ |

Findings:
- **The plan's design changed: the value checks stay on export, in slices.** `createTimeSlicer` (`shared/utils`) pauses with `setTimeout(0)` after each unit once ~50 ms of work went by. `validateEntries` is split: `isValidEntry` (`entryValue.ts`, JSON + schema per entry, the costly part, sliced) and `checkStructure` (order, metas, orphans, parts; cheap, one pass). `pruneEntries` drops the invalid values first, in slices, then runs the structure rounds. So an export still always restores, and nothing goes through that import would refuse (the plan's Risk 3 doesn't arise). `checkBackup` and `pruneEntries` are async.
- **The check wasn't the whole freeze.** With the slicing alone, export still blocked for 2,158 ms. That was `JSON.stringify` of 8.9 MB plus RNFS `writeFile(…, 'utf8')`, which encodes in JS with the `buffer` package. Reading had the same problem: `readFile` blocked 626 ms for 5.7 MB. Fixes:
  - `backupText` builds the same JSON one entry at a time, with slices (a test checks it's identical to `JSON.stringify`).
  - The RNFS `FileStore` moves text in 256 K pieces (`storage/reactNativeFsText.ts`, `textChunks.ts`): `writeFile` + `appendFile` without splitting a surrogate pair; `read(…, 'utf8')` windows that end on a whole UTF-8 character (`incompleteTail` on the window's last 3 bytes). Each piece is a native call, so the JS thread runs between pieces.
  - `FileStore.readText` now takes a path only (its one caller reads the cache copy).
- **The import's `JSON.parse` of the whole file stays one block.** It's inside the 231 ms check and stayed under the stall limit here.
- **Progress:** `BackupStatus` shows "Se pregătește backup-ul…", "Se verifică backup-ul…" and "Se restaurează biblioteca…" under the buttons (polite live region). The last two texts existed in `ro.json` since M7 but were never shown.
- **Timing markers:** `AbookPerf backupExport entries=… bytes=… readMs=… checkMs=… ms=…` and `backupRead bytes=… loadMs=… checkMs=… ok=…` (`createLocalBackupRepository(stores, timing)`; the timing's clock and pause are injectable for tests).
- **On the phone:**
  - **An incoming call took the screen during a scripted export, and the script's swipes may have answered it.** Every input now checks first that ABook (or the picker it opened) is in front: `requireForeground` in `scripts/perf` (`scroll`, warm `startup`), and the same guard in the scratch scripts. Back is sent to the share sheet only when the sheet itself is in front.
  - The confirmation dialog's "Renunță" has two nodes (backdrop and button). Tap the button's text node, at y 1425, and only once the dialog's buttons are on screen.
  - The owner's backup "saved to Downloads" never reached `/sdcard` (probably Drive), so the M7 test backup was used.
- **Tests:** the slicer (budget, pause, default yield); export pruning identical to the one-key-per-round algorithm before M8 for 8 kinds of damage; the sliced import verdict equal to one pass; real pauses on export and import; a bad backup checked in slices writes nothing (call log); the timing markers; `backupText` equal to `JSON.stringify`; the status lines (export, check, restore) and the live region; `textCut` / `incompleteTail`; the FileStore contract run again with 4-unit pieces (2-, 3- and 4-byte characters across cuts); the perf scripts' foreground guard.

#### 6. Import, scroll and memory
- Fixes only for what step 3 found: stalls > 100 ms (cleanup / segmentation in smaller batches), janky frames in the library or the player (memoization, `getItemType`, stable callbacks), memory (≤ 3 chapters, checked with a counter in the cache).
- **Highlight (M5 risk):** an animated or rounded highlight is tried (overlay from `onTextLayout`) **only if** it stays ≤ 16 ms a frame on the phone. Otherwise the risk is closed as "plain styles kept".
- **Tests:** the LRU cache never holds more than 3 chapters; the memoization comparators.

**Done** (2026-12-02), with three items left to the owner (below). Pixel 8 Pro, release builds, `AbookPerf` markers. To find causes, two temporary builds logged how long each suspect phase took (rows, paragraphs, chapter cleanup and save, page messages, the start of an import). Those marks were removed before the commit.

| | Step 3 | Now | Target |
| --- | --- | --- | --- |
| Library scroll (first swipes after a cold start) | stall 301 ms (116–420) | none while swiping; 0% janky, p99 8 ms | no stall > 100 ms ✅ |
| Player text scroll (ch. 3) | stall 904 ms (303, 131–193) | none while swiping; 0.15% janky, p99 9 ms | ✅ |
| Import 522 p.: stalls during extraction | 5–9 per import, 101–130 ms | one, 104 ms (the dense index chapter) | none > 100 ms ⚠ |
| Import: pick → duplicate check | 147 ms | 131 ms | ⚠ owner |
| Import: the PDF WebView starts (first import of a session) | 190–338 ms | 235 ms | ❌ owner |
| Import: first PDF chunk sent | — | 104 ms | ⚠ |
| Chapters in memory | not visible | ≤ 3 by construction, tested; `AbookPerf chapters inMemory=…` marker | ≤ 3 ✅ |

Findings:
- **The first-scroll stalls of step 3 were caused by the measurement.** `dumpsys gfxinfo com.abook reset` alone, with no touch, blocks the app's JS thread for 0.26–1.15 s, and so does the final `gfxinfo` dump (~100–230 ms). `perf scroll` swiped right after the reset. Without it, swiping caused no stall: Library rows mount in 2–7 ms, player paragraphs in 5–13 ms. `perf scroll` now waits 3 s after the reset; stalls in the first 3 s and at the end of a run are the tool's.
- **Import, per chapter:** cleanup and segmentation (`buildChapterChunk` 44–73 ms; the other stages ~10 ms) plus the save's synchronous part (zod check, split, serialize: 10–15 ms) ran in one task with the last page message and the progress re-render, 101–130 ms. Fixes:
  - `saveChapter` reads the stored part count first, so the native read splits the save from the build. Same writes; a test checks the read comes before the chunk is checked.
  - A chapter of `OWN_TASK_PAGES` (16) pages or more gets a `yieldToJs` before its text is built. Shorter chapters keep their tasks, so the resume and cancel tests, which stop an import at a given yield, are unchanged.
- **Page messages are cheap:** 119 messages, 27 ms of JSON and 243 ms of zod in total, at most 22 ms each. The PDF goes to the WebView in 11 chunks of 512 KB, each read (55–89 ms) and sent (44–76 ms) in its own task.
- **The fingerprint** (SHA-256 of the first 64 KB, in JS) is now hashed in 8 KB pieces with a `TimeSlice`, with the same result (tested against the one-shot hash, so books imported before still match). The stall at the pick only went from 147 to 131 ms, so the rest of that block is elsewhere (reading the head through RNFS base64, listing 15 metas, the duplicate dialog's render); not looked into further.
- **The WebView start (235 ms) is the 2.4 MB page passed as a prop.** `react-native-webview` passes `source={{ html }}` both as `source` and `newSource`, and both cross to native. The fix is M3's plan B: the page as an Android asset loaded by URL. It changes how pdf.js loads (file:// origin, blob workers; iOS in M9), so it is left to the owner.
- **The dense index chapter** (19 pages, 73 ms to build) still makes one 104 ms stall in its own task. Going lower means splitting `buildChapterChunk` itself.
- **Chapters in memory:** `chapterCache` already capped at `CACHED_CHAPTERS` = 3. A 200-step random walk of reads and prefetches never holds more than 3, and the cache marks `chapters inMemory=… chapter=…` once per new chapter. Not exercised on the phone: crossing chapters there means playing them (opening a chapter starts playback).
- **Highlight (M5 risk): closed, plain styles kept.** Paragraphs render in 5–13 ms and the player text scrolls at p99 9 ms. An animated or rounded overlay would add per-frame work for no measured need.
- **On the phone:**
  - A `perf launch` right after `adb install` twice came up without the markers. Launch again and check for `jsStart`.
  - `logcat -T 1` captured nothing here; stream without `-T` (it replays the buffer, so filter by the phone's `date +%s`).
  - The library now has 15 test books ("MP perf 3–13", "CC perf 1, 4–6").

**6a. The WebView page as an Android asset** (owner's choice (a), 2026-12-02). Done:
- `scripts/build-pdf-webview.js` also writes the page to `android/app/src/main/assets/pdf-webview.html` (gitignored; the Gradle build stops without it, like the TTS models). `loadPdfWebViewSource` replaces `loadPdfWebViewHtml`: `.android.ts` returns `{ uri: 'file:///android_asset/pdf-webview.html' }`, and the base file `{ html }` from the generated module (iOS, Jest). Metro takes the `.android.ts` file, so the Android JS bundle no longer carries the page: the release APK is 1.65 MB smaller (302.2 MB).
- **pdf.js runs the same from the asset:** same CSP, the same blob-URL `import()` and fake worker. On the phone, *Microservices Patterns* imported whole: 522 pages in 9.8 s.
- **Stalls for the whole import:** 102 ms at the pick, **159 ms** when the WebView starts (it was 235), none during extraction. The 159 ms coincides with Chromium's own start in the app process (its log lines appear at the same moment). It happens once per session, at the first import; pre-starting the WebView would only move it to app start, so it stays.
- **Tests:** the asset is the same page as the module and up to date; the Android source is the asset URL; the host passes `{ uri }` to the WebView as it is.

#### 7. Neural voice in release + the `files/tts/` clean-up
- Windows of 3–4 min each: Piper, Kokoro (prepared chapter), system, at 1.0× and 2.0×, screen off: CPU %, the battery estimate per window, `waitedMs` > 0 between sentences (gaps), PSS memory at the start and end. Extrapolated to an hour, in a table. The optional 30-min / 1-h command is in this plan.
- `StaleTtsFiles` (decision 3): runs before `EspeakData`, deletes everything under `files/tts/` except `espeak-ng-data`, then sets the flag. `ModelSize` unchanged.
- **Checks:** emulator: the 245 MB disappear after the first start, `espeak-ng-data` stays, Piper speaks; logcat line `AbookNeural` with the freed size.

**Done** (2026-12-02). Findings:
- **`StaleTtsFiles`:** started on a thread of its own (`abook-tts-cleanup`) from `MainApplication.onCreate`, and called again first thing in `EspeakData.folder` (both `@Synchronized`), so it always runs before a copy and never on the main thread. Flag `staleFilesRemoved` in the `abook-tts` SharedPreferences, set only when every delete succeeded (a failure retries at the next start). The emulator no longer had the spike's 245 MB (reinstalled since M6), so 25 MB of stand-in files were planted with `run-as`: the first start logged `removed 2 stale files in tts/, 26214400 bytes`, only `espeak-ng-data` stayed, the flag was set, and a second start removed nothing. The phone never ran the spike: nothing to remove there, the flag is set silently.
- **Windows on the phone** (release, unplugged, 58 → 50%, 3 min each, `npm run perf -- battery`). The phone has a secure lock screen, so instead of the screen off the app played **in the background** (Home): no UI rendering, and the screen's power is never counted in the app's estimate. Book *MP perf 3*, chapter 3 / 10 (*Microservices Patterns*).

  | Window | CPU (% of one core) | Battery estimate | % of battery / h | PSS start → end | Waits before a sentence (n, median / p90 / max) |
  | --- | --- | --- | --- | --- | --- |
  | System voice 1.0× | app 3.3 | app 1.3 mAh/h + Google TTS 81 mAh/h | **≈ 1.7** | 142 → 147 MB | none (`waitedMs` is 0 for the system voice) |
  | System voice 2.0× | app 5.2 | app 2.3 mAh/h + Google TTS 81 mAh/h | **≈ 1.8** | 148 → 147 MB | none |
  | Piper 1.0× | 30.1 | 79 mAh/h | **1.7** | 696 → 710 MB | 81, 39 / 50 / 54 ms |
  | Piper 2.0× | 65.1 | 180 mAh/h | **3.8** | 600 → 696 MB (model load) | 58, 39 / 48 / 53 ms |
  | Kokoro 1.0×, chapter not prepared (Piper bridges, Kokoro prepares the next chapter) | 173.9 | 594 mAh/h | **12.6** | 1.38 → 1.61 GB | 39, 39 / 75 / 76 ms |
  | Kokoro preparing while paused | 139.9 | 396 mAh/h | **8.4** | 1.60 → 1.61 GB | — |

  Capacity 4720 mAh. For the system voice the audio is charged to Google TTS (its `audio=` part is 3.8 mAh per 3 min, the same at both speeds), so the two apps are added. Extrapolated: an hour of Piper costs about 2% of the battery at 1.0× and 4% at 2.0×, the system voice about 2%, and Kokoro about 13% while it prepares (every chapter is prepared once; the cached audio then plays without it).
- **Not isolated: Kokoro playing an already-prepared chapter.** In Kokoro mode Piper reads the current chapter while Kokoro prepares the next one, so prepared audio only plays from the next chapter on, which would mean waiting for a whole chapter to prepare. Its cost is decoding AAC plus the audio output, which is expected to be near the system voice. Not measured on the device.
- **No gaps:** every neural sentence waits 7–76 ms before its audio starts, the same at 1.0× and 2.0×, so it isn't synthesis falling behind (that would grow at 2.0×). It matches `PcmPlayer` creating a new `AudioTrack` per sentence (`dumpsys audio` shows a new player for each). It is too short to hear and well under the 700 ms fallback limit, so it stays. Reusing one `AudioTrack` is the fix if a gap is ever reported.
- **Bug fixed: Kokoro kept preparing after another voice was chosen while paused.** `settingsChanged` only reset the voice; the preparation stopped at the next sentence spoken, so a paused player kept the prepare thread at 40–140% of a core indefinitely. It now calls `stopPreparation` as soon as the voice changes; a play asks again if the new voice prepares ahead. On the phone, after the fix, the prepare thread went to 0% within 3 s of the switch. Test: `preparation.test.ts` "another voice chosen while paused stops it at once".
- **Tool fix:** `parseBatteryUse` read `cpu=` only on the `UID` line; Android 16 puts the parts on the next line, and adb ends lines with `\r\n` (JS `.` doesn't match `\r`). Both are covered by a test now.
- **Release APK:** 302.2 MB (arm64 only, both models uncompressed).
- **Optional long run (owner):** launch with the markers (`npm run perf -- launch --serial <ip>:5555`), start Piper, turn the screen off, then `npm run perf -- battery --serial <ip>:5555 --minutes 30 --label piper-30min`. Expected: the JSON in `android/build/perf/`, `samePid: true`, `AbookPerf wait ms=…` lines under 100 ms in `adb logcat -s ReactNativeJS:I`.

### M8c – Accessibility

#### 8. Audit
- TalkBack on the emulator, every screen and state: `uiautomator dump` + `scripts/a11y-audit.js` (a clickable without `content-desc`, a target < 48 dp, `checked` / `selected` missing on toggles and tabs). Open each screen twice (clipped labels, M4 pitfall).
- Font scale 1.3 and 2.0 (`adb shell settings put system font_scale …`): nothing clipped or overlapping; headers capped at 1.4×.
- Contrast: the M1 test is extended to every token pair actually used (text / textMuted / textRead / accent on bg, surface, surfaceRaised; the danger and success pairs).
- **The current sentence announced only on request** (PROMPT §8): no live region on the player text; an accessibility action (e.g. "Citește fraza curentă" → `AccessibilityInfo.announceForAccessibility`) on the player header, if it doesn't exist.
- **Result:** a list of findings per screen in this plan.

**Done** (2026-12-02). Debug build on the emulator (density 480, 3 px per dp), Book-PDF books only. Tool: `npm run a11y -- --label <screen> [--serial X]` (`scripts/a11y-audit.js`, rules in `scripts/a11y/audit.js`, tested in `__tests__/scripts/a11yAudit.test.ts`): a control (clickable, checkable, or a control class) with nothing to read, a target under PROMPT's 44 (`small-target`) or under Android's 48 dp (`under-48`), a toggle that isn't checkable. It skips controls cut by a scroll view's edge and the system's nodes. `hitSlop` doesn't show in a dump, so every small target was checked against the code. Results in `android/build/a11y/`.

Screens audited: Library (books, "Terminate" empty, search without results, with the mini player), Book (started, not started, ⋯ menu, delete confirmation), Player (playing, paused; speed, voice, sleep and text-size sheets), Settings (all sections, including a PDF row), Import (start, duplicate notice, running, ready). Font scale 2.0 screenshotted on Library, Book, Player and Settings.

What passes:
- **Labels:** no control without a label on any screen. Icon buttons, the cover, the storage bar ("Stocare: fișiere PDF …, text …, audio generat …, modele de voce …"), the TOC rows ("preface, paginile 19–21, ascultat"), import steps ("Extragere text, în curs, pagina 0 din 244") and the selects ("Motor, Kokoro · pregătit dinainte") read in full.
- **States:** tabs have `selected`; filters and text sizes are checkable radio buttons; switches are checkable; the option sheets mark the current option `selected`. No `no-state` finding.
- **PROMPT's 44 pt target:** met everywhere. The only targets under 44 are the chips (32 dp) and switches (28 dp), which `hitSlop` brings to 44, and the player's sentences (inline text, exempt).
- **Modals:** the ⋯ menu and the confirmations hide the screen behind them from TalkBack.
- **No live region on the player text** (PROMPT §8); notices, "no results", backup status and the snackbar are polite live regions.
- **Contrast:** every text color reaches 4.5:1 on `bg`, `surface`, `surfaceRaised` and `tabBar` (lowest: `textRead` on `surfaceRaised`, 4.53); `text` on `highlight` 10.1. Controls reach 3:1 with `accent` (≥ 7.7) and the off switch's thumb (`textMuted` on `border`, 5.4). The contrast test covers these pairs now (54 cases).
- **Font scale 2.0:** headers capped, long titles end in "…", nothing clipped or overlapping on the four screens.

Findings for step 9, most important first:
1. **The current sentence can't be asked for** (PROMPT §8: announced only on request). The paragraphs have "read from here" and "bookmark" actions, nothing announces the current sentence. Add an accessibility action on the player header that calls `announceForAccessibility` with it.
2. **The end of an import isn't announced.** The steps change to "gata" silently; a TalkBack user doesn't learn the book is ready. Announce it (live region or `announceForAccessibility`) once.
3. **Changing the system text size restarts the app's UI.** `fontScale` is missing from `MainActivity`'s `configChanges`, so the activity is recreated, React starts a new root and the user lands on the Library (seen three times in logcat). Add it, and check the text rescales live.
4. **Buttons don't grow at 2.0×.** `Button` has `minHeight` 44 and no vertical padding, so at 2.0× the label fills the secondary, ghost and danger buttons edge to edge ("Pregătește toată cartea", "Exportă backup", "Importă backup", "Șterge audio generat"). Add vertical padding.
5. **The sheet backdrop is a second cancel button.** Each `SheetModal` backdrop is a full-screen button labelled with the cancel text ("Renunță", "Închide"), so TalkBack lists the cancel twice, the first covering the screen. Hide the backdrop from accessibility (Back and the real button remain).
6. **The page slider reads "Pagina, Pagina 2".** Label "Pagina", value "2 din 244".
7. **To check with TalkBack on the phone:** the dump shows some sentences as separate clickable nodes (React Native's clickable spans) although the paragraph is meant to be one text with actions.
8. **Owner's decision: 44 or 48 dp.** PROMPT asks 44 pt and the code uses `size.touchTarget = 44`; Android's guideline is 48 dp. Under 48: the icon buttons (back, settings, ⋯, bookmark, the four seek buttons, mini-player play), buttons, text fields, sliders, option rows and TOC rows (44–46 dp). Raising `touchTarget` to 48 changes the layout of every screen (step 10 compares with the mockups).
9. **Minor:** the slider's empty track and the text field outline use `border` (1.3–1.5:1); WCAG 1.4.11 asks 3:1 only when the outline is what identifies the control, and both have a thumb / label. The header's settings button and the Settings tab are both "Setări". At 2.0× the icons of the "Voce" and "Somn" tiles touch their top edge.

Not verified here: the empty library (it would mean deleting every book), scanned / protected / corrupt PDFs (Jest only, decision 7), real TalkBack gestures (step 9, on the phone), 1.3× separately (the change reloads the UI, finding 3; 2.0× is clean).

**Pitfall (automation):** a sheet's backdrop shares the cancel button's label, so tapping by label must pick the smallest matching node. Tapping the first match hit the screen's center, which was the "Șterge" button: one emulator test copy of *Microservices Patterns* was deleted (like the restore dialog in step 5).

#### 9. Accessibility fixes
- The findings from step 8, each with a test (role / state / label / `maxFontSizeMultiplier`).
- A short TalkBack check on the phone (1–4 min): Library → book → play → pause, by gestures.

**Done** (2026-12-02), on the emulator (debug build, TalkBack 17, *The Clean Coder*). Per finding:
1. **Current sentence:** `ScreenHeader` takes `titleAction` (label + handler) and puts it on the compact title as an accessibility action. The player passes "Citește fraza curentă", and `useAnnounceSentence` announces the current sentence, or "Textul nu s-a încărcat încă". Tests: `ScreenHeader.test`, `app/__tests__/playerAccessibility.test`.
2. **Import ready:** `useAnnounceReady` announces "Importul s-a terminat. Cartea e gata de ascultat." once, when the phase becomes `ready` (not on failure). Test: `importAnnounce.test`.
3. **System text size:** `fontScale` is in `MainActivity`'s `configChanges` (guarded by `native-config.test`), so the activity isn't recreated. Mounted text isn't measured again, though, so `useFontScaleRemount` changes the `NavigationContainer`'s key with the font scale and gives it the last navigation state as `initialState`: the user stays on the same screen, at the new size. Scroll positions and text being typed are lost. **RN pitfall:** `DeviceInfoModule` re-reads `fontScale` only in `onHostResume`, so a change made while the app stays in front (e.g. from adb) reaches JS only at the next resume. The realistic flow (Settings → back to the app) works: checked on Library, Book, Player and Settings at 1.0 ↔ 2.0.
4. **Buttons at 2.0×:** `md` has `paddingVertical: space.xs` and `lg` has `space.sm`. At 1.0× the height stays 44/52.
5. **Backdrop:** `SheetModal.closeLabel` is optional. Without it, the backdrop is hidden from accessibility (it still closes on tap). `ConfirmDialog` passes none, so TalkBack lists "Renunță" once. Option sheets keep a labelled backdrop: they have no other close button besides Back.
6. **Page slider:** the value is "18 din 244", so TalkBack reads "Pagina, 18 din 244" (checked in the dump).
7. **Sentences as nodes:** each paragraph is one focusable text, and each sentence is a clickable span (`Button` in the dump). TalkBack can step sentence by sentence, and a double tap jumps there. That is useful for a reader, so it stays. A span's bounds cover only its first line, and spans of a paragraph scrolled half out of view lie outside the list. That is RN behaviour and harmless.
8. **44 dp kept** (owner's decision). Android's 48 is not adopted.
9. **Not fixed** (minor; the outlines have a thumb or label, and the two "Setări" lead to the same place).

Not verified: real TalkBack gestures. On the emulator, input injected by adb bypasses TalkBack's touch exploration (two swipes reached the player as plain swipes and moved it two sentences). Keyboard navigation (Alt+→) moved through Settings but stuck on the player's back button. The phone check (Library → book → play → pause, by gestures, 1–4 min) is left to the owner. TalkBack was turned off on the emulator afterwards.

### M8d – Polish and closing

#### 10. Mockup comparison
- Screenshots on the emulator (`adb shell screencap` + `adb pull`) for the 6 screens and every state in the PROMPT §7 table, next to `01–05-*.png`. The Library with books has no mockup: it is checked against the components (card, `ProgressBar`, `BookCover`). Differences in spacing, typography, colors and texts are listed, fixed in batches, and screenshotted again.
- States Book-PDF can't produce on the device (scanned, protected, corrupt, 200 books) are checked through the screen tests and noted as such.

**Done** (2026-12-02), on the emulator (debug, 448 dp wide), with *The Clean Coder*. The mockups are drawn at 2 px per dp (the large button is 106 px = 53 dp, the play button 156 px = 78 dp), so sizes were compared in dp.

Screenshotted: Library (books, mini player, end of the list above the FAB), Import (start, duplicate notice, running), Book (started, not started, ⋯ menu, delete confirmation), Player (paused), Settings. The empty library was checked against the code: texts word for word, `EmptyState` with the same parts in the same order. Emptying the emulator's library to see it is not worth the risk. Through screen tests only: loading skeletons, no search results, scanned / protected / corrupt PDFs, per-step import errors, failed book, player without a book / loading / voice error / end of book, no English voice.

Fixed (each now matches its mockup):
1. **Settings tab icon:** Lucide's `SlidersHorizontal` has ticks, the mockups have knobs. The new `sliders-knobs` icon is made with `createLucideIcon` on Lucide's grid.
2. **Import header:** with a back button the title is `type.title` (22), not `display` (28); tab titles stay `display`.
3. **Import steps:** rows 48 dp apart instead of 60, with 8 dp more under "PROCESARE LOCALĂ". The "PDF" badge is `overline` (12/600), as bold as the mockup's.
4. **Book cover:** `coverLg` is 144 × 200, not 160 × 220.
5. **Table of contents:** rows are 60 dp (mockup 59), not 46; unheard chapters show a small rounded square (`square`), not a circle. The unused `circle` icon is gone.
6. **Settings voice card:** dividers between the selects, the speed slider and the pitch slider, as between the reading toggles.

Differences kept:
- **Agreed earlier:** no "Limba vocii" field at import (en-US only), the stacked engine and voice selects, "Pregătește toată cartea" on the Book screen, the player's "Voce" tile (M6), "Anulează importul" (the cancellation state). Also the Library header's settings button (PROMPT §7), which the empty-library mockup lacks.
- **Required by the 44 dp touch target:** a slider row is 70 dp (label 22 + 4 + touch target 44); the mockup's is about 60.
- **Minor, left as is:** the cover's soft shadow (barely visible on `bg`), the play button's amber glow, chips 31 dp tall (mockup 27).
- **Android behaviour:** a long title in the import form shows its end, because the cursor is placed after the prefilled text.

**Pitfall (automation):** the screenshots compare to the mockups only after converting to dp (emulator 3 px per dp, mockups 2). `sharp` (already in `node_modules`) crops and enlarges details; there is no Python on this PC.

#### 11. Licences and device risks
- The "Licențe" page (decision 4): Settings row → a screen with the notices. The text comes from one source (`assets/licenses/`), available to JS without native reads (e.g. a module generated at build time, checked by a test like the PDF WebView page).
- On the phone, with Book-PDF: two interrupted imports (kill during both, relaunch → both resume), "Reia importul" on a `failed` book, deleting a book frees all its space (PDF + keys + generated audio).
- **Tests:** the page renders every notice; the generated module isn't stale.

**Done** (2026-12-02).

**The "Licențe" page.** Settings → "Despre" → "Licențe" (also `abook://licenses`) opens a screen with three sections: *Voci* (the voices' notices: sherpa-onnx, Kokoro, Piper lessac and its research-only dataset, espeak-ng GPL-3), *Fonturi* (Inter and Space Grotesk, OFL) and *Biblioteci* (every direct dependency with its version, licence and the licence text it ships). About 40 KB of text, so the cards are a `SectionList`.
- One source: `assets/licenses/` (the old `android/…/assets/licenses/NOTICES.txt` became `voices.txt`; nothing native read it). `scripts/build-licenses.js` (`npm run licenses`, on postinstall and at the start of `check`) writes the gitignored module `src/features/settings/model/generated/licenses.ts`, with a hash of every input. A test fails when the module is stale.
- Licence files are wrapped at ~72 columns, which breaks mid-sentence on a phone, so the script joins the lines of a paragraph. List items (`1.`, `(a)`, `-`), rules, and a change between capitals and ordinary text start a new line. Hanging indents under a list item join it. Kept indentation is capped at 2 spaces, so Apache's centred header doesn't drift.
- Only `@react-native-async-storage/async-storage` ships no licence file: the card says "Pachetul nu include textul licenței."
- Transitive JS dependencies aren't listed (see `PLAN.md`, store release).

**Interrupted imports.**
- *Emulator* (debug): a Microservices copy was killed mid-import. On relaunch it resumed, and a Clean Coder copy was started while it ran. Both were killed again, and on the second relaunch both finished (`ready`; Microservices with chapters through the index, pp. 503–521, and 522 pages).
- *Phone* (Pixel 8 Pro, release, on battery): a Microservices copy was force-stopped right after extraction. On relaunch it resumed, and a Clean Coder copy was started during the resume and force-stopped 1.5 s later. After relaunch both were in the library as "Neînceput", with no import bar. Their full tables of contents were there (244 and 522 pages).

**Deleting frees everything.**
- *Emulator:* deleting both copies took the store from 263 to 213 keys (the copies had 26 and 24 keys, and 0 were left) and `books/` from 3 PDFs to 1. In Settings, PDFs went from 17.5 to 6.1 MB and text from 6.2 to 4.6 MB.
- *Phone:* `run-as` doesn't work in release, so the check used the Settings line. Before the imports it read: PDFs 100 MB, text 17.5 MB, generated audio 36.4 MB, voice models 203.4 MB. After deleting both copies (the dialogs said 6.1 and 5.4 MB) it was the same, to the decimal. The copies had no generated audio; the native `keepPrepared` path for a book with audio was covered on the emulator in M7.

**Not producible on a device.** "Reia importul" belongs to the stall banner of a `processing` book (the import stopped advancing in the foreground). "Reîncearcă" on a failed book is shown only for `failure: null`, which only data from before migration 003 can have. Book-PDF imports neither stall nor fail, so both stay covered by Jest (M4 screen tests, `useBootstrap`).

#### 12. Closing
- `modular-architecture` §10 checklist, summary of units by layer, PROMPT's *Definition of done* ticked (with where each item was seen), `PLAN.md` (M8 ✅, the closed risks, M9 iOS), `CLAUDE.md` ("Pitfalls found in M8").

**Done** (2026-12-02).
- **`modular-architecture` §10:** every TypeScript file and script M8 added or changed is within its limits. `useImportScreen` was at 84 lines (81 before M8, 84 with `useAnnounceReady`): the close-after-submit effect moved to `useCloseOnSubmit` (tested), and the hook is at 78. No new `arch-exception`; the three Kotlin ones from M6 stay. No cross-feature internal imports (lint), no hard-coded strings or colors (lint, i18n).
- **Units by layer** (details in each step):
  - **app:** `app/perf/usePerfLaunch`, `useStallTicker` (the `AbookPerf` markers), `navigation/useFontScaleRemount`, the `Licenses` route.
  - **features:** import `useAnnounceReady`, `useCloseOnSubmit`; player `useAnnounceSentence`; settings `BackupStatus`, `AboutSection`, `LicenseCard`, `useLicenseSections`, `LicensesScreen`, `model/licenses`.
  - **services:** `pdf/webview/loadPdfWebViewSource` (+ `.android`, the page as an asset), `pdfWebViewSource`.
  - **repositories:** `backup/entryValue` (`isValidEntry`), `backupText` (sliced JSON), sliced `checkBackup` / `pruneEntries`, timing markers.
  - **storage:** `reactNativeFsText`, `textChunks` (text in 256 K pieces).
  - **shared:** `utils/perfLog`, `stallMeter`, `timeSlicer`; `ScreenHeader.titleAction`, `SheetModal.closeLabel` optional, `Button` padding, the `sliders-knobs` and `square` icons, `size.coverLg` / `chapterRowContent`.
  - **native:** `StaleTtsFiles`; `MainActivity` (`abookPerf` launch option, `fontScale` in `configChanges`); Kokoro preparation stopped on a voice change.
  - **scripts:** `perf` (+ `perf/{adb,commands,battery,parsers}`), `a11y-audit` (+ `a11y/audit`), `build-licenses`; `build-pdf-webview` also writes the Android asset.
- **Reused:** `Section`, `Card`, `ListRow`, `ScreenHeader`, `AppText`, `createTimeSlicer` for both the backup and the fingerprint, the `chapterCache` LRU, `validateEntries` / `pruneEntries` / `backupKey`, the PDF WebView page's generate-and-hash pattern for the licences.
- **PROMPT's *Definition of done*:** all six ticked, each with where it was seen (`PROMPT.md` §8).
- **`PLAN.md`:** M8 ✅ with its result; the risks closed in M8 (backup speed, highlight, stale `files/tts/`, interrupted imports, the WebView page as an asset) marked. iOS stays in M9.
- **Left open, for the owner:** the TalkBack gestures on the phone (step 9), the 30-minute / 1-hour runs (step 7), Kokoro playing an already prepared chapter (step 7), the one-off stalls of 102–159 ms per session (step 6a).

#### 13. App icon (after closing)
- The app still had React Native's default Android icon. The owner chose, from four concepts (open book + waves, headphones + book, PDF page + waveform, book + play), **headphones around a book**, in `color.accent` on `color.bg`.

**Done** (2026-12-02).
- One source: `assets/brand/app-icon.svg` (the motif on the 108 dp adaptive canvas, inside the safe circle). `scripts/build-app-icon.js` (`npm run icon`) renders it with sharp, which `react-native-bootsplash` already brings: an Android 8+ adaptive icon (`mipmap-anydpi-v26`, background `@color/ic_launcher_background` = `color.bg`, foreground PNG and a **monochrome** layer for themed icons on Android 13+, whose alpha follows the motif's brightness so the book's details stay visible), the legacy `ic_launcher` / `ic_launcher_round` PNGs for Android 7, `ic_launcher-playstore.png` (512 px) and the iOS AppIcon set (opaque, with filenames in `Contents.json`). The PNGs are committed. Unlike the licences, they are not rebuilt in `check`, because rendered bytes can change with a sharp version.
- `__tests__/native/app-icon.test.ts` guards the adaptive XML, the background token and the size of every PNG (Android densities, Play Store, every iOS slot).
- *Emulator:* the debug APK lists `res/mipmap-anydpi-v26/ic_launcher.xml` as the app icon (`aapt2 dump badging`), and "Audiobook PDF" shows the new icon in the app list. The default icon still in the emulator's hotseat belongs to another app.

## Reused

The M3 stall ticker, `readStorageStats` / `readUsage` (batching), `validateEntries` / `pruneEntries` / `backupKey`, `settingsWriter`, `useBootstrap` (boot order), the player's LRU cache, `EspeakData` / `ModelSize`, the M1 contrast test, `uiautomator dump` (M1), `run-android.ps1` and its logs, `dumpsys` / `logcat AbookNeural` (M6), `Section`, `Card`, `ListRow`, `ScreenHeader`.

## Risks

| Risk | Step | Plan B |
| --- | --- | --- |
| The phone isn't connected when a measurement is due | 3, 7, 9, 11 | measure on the emulator what doesn't depend on the CPU (memory, chapter count, stalls relative to debug), mark the phone's targets "not measured" |
| Release startup > 1.5 s because of the native init (sherpa-onnx, fonts, splash) | 4 | load native libraries lazily (on the first play); measure `Application.onCreate` separately |
| Faster backup checks let an invalid value through on export | 5 | import keeps the full checks, so the backup is refused with a clear message, never written half-way |
| 3–4 min windows hide a slow leak (memory, onnxruntime arenas) | 7 | PSS at the start and end of each window; the optional 30-min run |
| The clean-up deletes something the code still needs | 7 | an explicit allow-list (`espeak-ng-data`); the emulator check that Piper and Kokoro still speak |
| The mockup comparison opens big UI changes | 10 | only gaps in tokens, spacing and texts; anything bigger goes to the owner |

## Definition of done – M8

- [x] Release on the phone: startup < 1.5 s, library and player scroll at 60 fps, no JS stall > 100 ms while importing the 522-page book, ≤ 3 chapters in memory. *(steps 3–6; startup 325 ms, scroll 0% janky, ≤ 3 chapters tested. Not fully met: one-off stalls of 102 ms at the pick and 159 ms when the WebView starts, once per session, and 104 ms on the dense index chapter in the step 6 build. None was seen during extraction after 6a.)*
- [x] Backup export and import show progress and don't freeze the UI. *(step 5)*
- [x] Battery / CPU / gaps for Piper, Kokoro and the system voice measured in short windows and extrapolated; release APK size recorded. *(step 7; Kokoro playing a prepared chapter not isolated)*
- [x] `files/tts/` holds only `espeak-ng-data` after the first start. *(step 7)*
- [x] TalkBack, font 2.0× and contrast pass on every screen; the current sentence is announced only on request. *(steps 8–9, emulator; real TalkBack gestures on the phone are left to the owner)*
- [x] The 6 screens match the mockups in all their states (or the differences are agreed with the owner). *(step 10; differences agreed 2026-12-02)*
- [x] The "Licențe" page exists; `PLAN.md` records what a store release would need. *(step 11)*
- [x] PROMPT's *Definition of done* ticked; iOS moved to M9; `npm run check` green; one commit per step. *(step 12)*

## Verification (per step)

- `npm run check` green before each commit (in the background with output to a file if the emulator runs).
- Emulator: `npm run emu` started with `Start-Process`, logs in `android/build/run-android/`.
- Phone: a release build installed by adb (or adb over Wi-Fi for windows on battery), `perf-*.ps1` scripts, logcat `AbookPerf` / `AbookNeural`, checks of 1–4 min with an expected log line; Book-PDF only.
