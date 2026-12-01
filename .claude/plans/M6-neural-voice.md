# M6 – Neural voice: Piper and Kokoro

Branch: `m6-voce-neurala`, from `dev` after M5 (`m5-player`) is merged into it. References: `PLAN.md` (M6, risks), `PROMPT.md` §6, the `tts-playback-engine` and `modular-architecture` skills, `M5-player.md`.

## Context and goal

M5 reads books with the system voice (`AbookTts` over Android `TextToSpeech`), which sounds robotic over hours of listening. M6 adds natural, human-sounding English voices that run fully on the device, through **sherpa-onnx**. Planned as Kokoro-82M with Piper as plan B; after the step 2 spike (decisions 15–19) it ships **both**: **Piper** (`en_US-lessac-medium`) read live, and **Kokoro v1.0** (int8) prepared ahead on disk, because it is slower than speech on the owner's phone. The owner picks the engine, voice, speed and pitch in Settings and changes them from the player. Nothing changes for the session: one sentence per utterance, a generation token, an exact highlight. The system voice stays as the fallback.

Out of scope: the rest of M7's Settings (toggles, text size, storage section, backup); the neural voice on iOS (M8); battery and CPU over an hour in a release build (M8); the licence review before any store release (M8).

## Decisions

From `PLAN.md` (owner, 2026-11-30):

1. **On the device only.** Cloud voices are rejected: no `INTERNET` in release, no backend for an API key, about $50–120 per large book, and copyrighted text sent to a third party.
2. **Inside the existing `AbookTts`**, through sherpa-onnx's official Android library (Kotlin/JNI), not a third-party RN wrapper. `PlaybackService`, `SpeechFocus` and the notification are reused; only the source of the audio changes (synthesis → `AudioTrack`).
3. **The session's contract doesn't change.** `onStart` / `onDone` / `onError` stay; neural voices are listed next to the system voices with their own id prefix. `TtsEngine` gains `prefetch`, which the system engine ignores.
4. **Speed and pitch are applied at playback** (`AudioTrack` `PlaybackParams`, pitch kept); synthesis always runs at 1.0, so synthesized audio stays valid when the speed changes.
5. **Audio lives in memory, in the prefetch window.** A disk cache is built only if the spike shows the phone is slower than speech.
6. **The model ships in the APK.** Release builds are `arm64-v8a` only; debug builds keep `x86_64` for the emulator.
7. **Fallback:** if the model doesn't load, or synthesis falls behind playback, the system voice takes over and the user is told.
8. **Money: 0.** Kokoro and sherpa-onnx are Apache 2.0; espeak-ng (GPL-3) is fine for personal use and is rechecked before any store release.
9. **Hardware:** the owner's Android phone over USB for the spike and the final checks; the emulator only proves that it works.

New, from planning (to confirm at step 1):

10. **The model is not committed.** A Kokoro int8 file is ~100 MB or more, above GitHub's per-file limit. `npm run tts:model` (`scripts/fetch-tts-model.js`) downloads the pinned archive (URL and SHA-256 in the script) into the gitignored `android/app/src/main/assets/tts/<model>/` (`model.int8.onnx`, `voices.bin`, `tokens.txt`, `espeak-ng-data/`). The build stops with a clear message when the folder is missing. The app itself stays offline.
11. **Spike text comes from the device.** The dev screen reads sentences from a Book-PDF book imported on the phone (through `BookRepository`), never from fixtures: the samples are copyrighted.
12. **Voice ids are `neural:<model>:<speaker>`.** `Voice.kind: 'system' | 'neural'` is added for M7's two groups. Neural voices get a `quality` above every system voice, so `pickVoice` picks them by default with no change (no voice is saved before M7's selector).
13. **Kokoro speakers:** only the American ones (`af_*`, `am_*`), as `en-US`; 2–4 of them, chosen by ear in the spike. The first is the default.
14. **The model loads on the first neural `speak` or `prefetch`**, not at startup (M8's startup budget). It is released on `invalidate` and on `onTrimMemory(RUNNING_CRITICAL)`.

Confirmed at step 1 (10–14 stand, with one change: sherpa-onnx is fetched by the same script, see step 2). From the step 2 gate (owner, 2026-11-30):

15. **Two neural voices: Piper and Kokoro v1.0.** Kokoro fails the RTF gate on the Pixel 8 Pro (≥ 1.19), Piper passes it (0.13), and the owner wants both. Kokoro v0.19 is dropped (as slow, larger, older).
16. **sherpa-onnx 1.13.8**, the last release with espeak-ng: 2.x can't run Piper. `numThreads` 2 (4 is slower on the Tensor G3). Decision 8 stands: espeak-ng (GPL-3) is rechecked before any store release.
17. **Piper is read live** (prefetch window, decisions 3–5). **Kokoro is prepared ahead, automatically:** while a chapter plays, the next one is synthesized in the background to a disk cache; "Pregătește toată cartea" (prepare the whole book) runs only while charging. Play waits until enough is prepared to play to the chapter's end without a gap, and shows how much is ready. This replaces decision 5 for Kokoro and makes step 7 required.
18. **Engine and voice in Settings, quick changes in the player.** Settings holds the defaults: engine (Piper, live · Kokoro, prepared · system voice), the voice of that engine, speed, pitch, and "Ascultă o mostră". The player changes the same settings (no per-book voice). This pulls M7's voice section into M6 (step 8); the rest of M7 stays.
19. **The library is not a user setting.** Two sherpa-onnx versions can't live in one APK (same `.so` and class names); the version stays a build property (`-PsherpaOnnx`, default 1.13.8) for development only.

Standing: English code and docs, Romanian UI copy through `ro.json`; books only in `en-US` (M5 decision 5); on devices only the PDFs from `C:\ModDeInvatare\Book-PDF`.

## Design

### Findings that shape it

- `AbookTtsModule` sends everything to one `SpeechEngine` (`TextToSpeech` on its own `HandlerThread`) whose `Listener` has `onStart`, `onDone` and `onError(SpeechError)`. A second engine behind the **same listener**, chosen by the voice id, keeps the events, focus and service untouched.
- The session already guards every callback with its token (`session/speech.ts`, `speakSentence`) and retries a failed sentence once. Prefetch only has to follow the position; it never decides what is spoken.
- `prefetchNext` in `speech.ts` reads the next **chapter** at 80%. Sentence prefetch is a different thing: the next *k* sentences of the chapters already in the cache.
- A rate, pitch or voice change already restarts the current sentence (M5), so `PlaybackParams` can be set at the start of each sentence.
- `splitLongSentence` caps sentences at ~400 characters, which may still be over Kokoro's token limit.

### Structure

```
specs/NativeAbookTts.ts            + prefetch, NativeVoice.kind, waitedMs on start, error code model
android/…/com/abook/tts/
  Speaker.kt                       speak(Utterance), stop(done), isSpeaking, shutdown; SpeechEngine.Listener
  SpeechEngine.kt                  the system voice, now a Speaker
  neural/NeuralEngine.kt           a Speaker: window, routing of results, events
  neural/ModelHost.kt              OfflineTts config, loaded on its own thread; espeak-ng-data copied to
                                   filesDir once per model version
  neural/SynthQueue.kt             one synthesis thread; text + speaker → PCM; window keyed by text
  neural/PcmPlayer.kt              AudioTrack (float PCM, the model's rate, SPEECH_AUDIO), PlaybackParams;
                                   start at the first write, done at the playback-head marker
  neural/NeuralVoices.kt           the listed speakers → NativeVoice
src/services/tts/                  TtsEngine.prefetch, Voice.kind, TtsErrorCode 'model', FakeTtsEngine windows
src/features/player/services/
  session/speech.ts                sends the prefetch window; fallback to the system voice
  lagMonitor.ts                    pure: decides when synthesis is behind
scripts/fetch-tts-model.js         npm run tts:model
```

- `AbookTtsModule` routes `speak` by the `neural:` prefix; `stop` stops both speakers; `getVoices` merges both lists. A neural voice is listed only when its model assets are present.
- **`prefetch({ voiceId, texts })`** replaces the window. Texts outside it, other than the one playing, are dropped (and stopped through the generate callback if being synthesized). The system engine ignores it.
- **`start` carries `waitedMs`**: the time from `speak` to the first audio. The system engine reports 0.
- **Error `model`**: the model failed to load or its assets are missing.

### Rules of the session

- After each `speakSentence`, `engine.prefetch` gets the next *k* sentences (k = 3, tuned in the spike) from the loaded chapters. A seek, pause or voice change sends a new window, which cancels the old one. Tokens work as in M5.
- **`lagMonitor`:** 3 sentences in a row with `waitedMs` over the limit (~700 ms, tuned in the spike) mean "behind". The first sentence after play or a seek doesn't count.
- **Fallback:** on a `model` error or "behind", the session picks the best system voice for the rest of the session, restarts the current sentence and sets `voiceFallback: 'model' | 'slow'` in the snapshot; `PlayerScreen` shows a `Snackbar` (`ro.json`). With no system voice either, the existing `voice` error state.
- Speed and pitch: `PlaybackParams.setSpeed(rate).setPitch(pitch)` on the `AudioTrack`; synthesis at 1.0.

## Steps

Each step ends with a green `npm run check` and a separate commit; its section is completed with "**Done** (date). Findings: …".

### M6a – Gate

#### 1. Branch and plan
- This plan; `PROMPT.md` §6 (`prefetch`, error `model`, `Voice.kind`, `waitedMs`) and the engine contract of `.claude/skills/tts-playback-engine` updated; `.gitignore` gets `android/app/src/main/assets/tts/`.

**Done** (2026-11-30). Findings: the §6 interface in `PROMPT.md` was older than the code (`listVoices(language)`, no `language` in the options); it now matches `services/tts/types.ts` plus the M6 additions. The skill named a `TtsEngine.ts` / `NativeTtsEngine` that never existed; it now names `types.ts` / `createNativeTtsEngine` and has a "Neural voice (M6)" section. Decisions 10–14 stand unless the owner objects before step 2.

#### 2. Spike on the phone
- Pin a recent sherpa-onnx Android AAR built with 16 KB page alignment (check the `.so` files with `llvm-readelf -l`); Maven if published, otherwise vendored in `android/app/libs` with its SHA-256.
- `scripts/fetch-tts-model.js` for Kokoro int8 and Piper lessac.
- A throwaway `SpikeSynth` (Kotlin), reached only in debug, and a section in `abook://dev/tts`: pick an imported book, synthesize 20 sentences of mixed length; show RTF, time to first audio, peak memory (`dumpsys meminfo`) and the APK size delta. `numThreads` 1 / 2 / 4.
- On the owner's phone (`adb -d`, commands written down here) and on the emulator (works or not, no numbers).
- **Gate:** Kokoro RTF ≤ ~0.6 → Kokoro; otherwise Piper; if both fail, stop and record it in `PLAN.md`, keeping the system voice. Decide here whether step 7 is needed.

**Done** (2026-11-30). Gate decision (owner, after listening): **Piper live + Kokoro v1.0 prepared ahead, on sherpa-onnx 1.13.8**; step 7 is required (decisions 15–19). Measured:

Setup and commands:
- sherpa-onnx is **not on Maven Central or JitPack**. The AAR (`sherpa-onnx-static-link-onnxruntime-<v>.aar`, ONNX Runtime linked into one `.so` per ABI) is fetched by `npm run tts:model` into the gitignored `android/app/libs/` with its SHA-256, not committed (40 MB). `build.gradle` stops with a clear message when it is missing. arm64 and x86_64 `.so` files are 16 KB aligned (`LOAD … 0x4000`) in 2.0.3 and 1.13.8.
- Models go to the gitignored `.tts-models/<id>/` and, during the spike, are pushed to the app's `files/tts/<id>` (`npm run tts:model -- --push --serial <s>`); the APK stays model-free until step 3.
- The spike is debug-only (`android/app/src/debug/…/spike`, `DebugPackages` with an empty release twin) and runs from a link: `adb -d shell am start -W -a android.intent.action.VIEW -d "'abook://dev/tts?model=<id>&threads=<n>&sid=<speaker>&run=<any>'" com.abook`. Each run was a cold start (`am force-stop` first); rows are logged under the `AbookTtsSpike` tag. Build for the phone: `gradlew installDebug "-PreactNativeArchitectures=arm64-v8a" ["-PsherpaOnnx=1.13.8"]` (PowerShell 5.1 splits an unquoted `-P…=1.13.8` at the dot).

Findings:
- **sherpa-onnx 2.x dropped espeak-ng.** Pronunciation comes only from lexicon files. With 2.0.3, Piper and Kokoro v0.19 (no lexicon) return empty audio; only Kokoro v1.0 (`lexicon-us-en.txt`) speaks. **1.13.8** (2026-09-10) is the last release with espeak-ng; with it every model speaks.
- **The JNI callback must be a real class.** sherpa-onnx looks up `invoke([F)Ljava/lang/Integer;` on it; a Kotlin 2 lambda (invokedynamic) only has the erased bridge, and the process aborts. Step 3 also needs an R8 keep rule for it in release.
- **Threads:** the Tensor G3 is fastest at 1–2 threads; 4 threads make every model slower (Piper 0.13 → 1.28), probably work landing on the little cores.
- **Memory:** `dumpsys meminfo` TOTAL PSS was 0.9–1.45 GB after a run for every model, Piper included, which is far above the model sizes; to be explained in step 3 (debug build, Hermes dev, mapped files) before step 9.
- **Emulator** (x86_64, 1.13.8): Piper and Kokoro v1.0 load and speak; no numbers.

Pixel 8 Pro (Tensor G3, Android 17), 20 sentences of 14–397 characters from *Microservices Patterns*, RTF over the 19 warm sentences, gaps = sentences whose synthesis took longer than the previous sentence plays:

| Model | sherpa-onnx | Threads | RTF | Worst | Gaps | Load |
| --- | --- | --- | --- | --- | --- | --- |
| Kokoro v1.0 int8 | 2.0.3 | 1 | 1.19 | 1.45 | 15/19 | 1.7 s |
| Kokoro v1.0 int8 | 2.0.3 | 2 | 1.32 | 2.03 | 16/19 | 2.6 s |
| Kokoro v1.0 int8 | 2.0.3 | 4 | 1.46 | 1.73 | 18/19 | 2.1 s |
| Kokoro v1.0 int8 | 1.13.8 | 2 | 1.35 | 1.62 | 19/19 | 1.9 s |
| Kokoro v0.19 int8 | 1.13.8 | 2 | 1.47 | 1.79 | 19/19 | 1.4 s |
| Kokoro v0.19 int8 | 1.13.8 | 4 | 1.33 | 1.45 | 19/19 | 1.5 s |
| Piper lessac medium | 1.13.8 | 1 | 0.14 | 0.16 | 0/19 | 0.8 s |
| **Piper lessac medium** | **1.13.8** | **2** | **0.13** | **0.14** | **0/19** | **0.8 s** |
| Piper lessac medium | 1.13.8 | 4 | 1.28 | 1.91 | 19/19 | 1.8 s |
| Piper, Kokoro v0.19 | 2.0.3 | any | empty audio | | | |

- **Kokoro fails the gate** in every configuration (RTF ≥ 1.19, about 2× the limit): it can't keep up with playback, and a disk cache (step 7) would only help with synthesis done ahead while idle, not for continuous listening.
- **Piper passes by a wide margin** (RTF 0.13 at 2 threads, so the first audio of a 400-character sentence takes 3.2 s while the sentence before plays for 15 s); with the k = 3 prefetch window no sentence waits.
- **Size per model** (uncompressed, on top of the ~24 MB arm64 `.so`): Piper 61 MB model + 18 MB `espeak-ng-data` (100+ languages; English alone is ~1–2 MB); Kokoro v1.0 109 MB model + 27 MB voices + 6 MB lexicon (+18 MB espeak-ng-data with 1.13.8).

- **Listening:** the owner compared the three models with "Ascultă" (the same sentence: Piper 6.7 s, Kokoro v0.19 7.7 s, Kokoro v1.0 8.6 s of audio). The American female voices (Piper lessac, `af_*`) sound alike at first; the difference is intonation. Not tried: Kitten mini v0.8 (67 MB) and Supertonic 3 int8 (129 MB), newer on-device models of the same library, kept as an option if Piper tires over hours.
- **Kokoro ahead of playback:** with RTF r > 1, playing T minutes without a gap needs a lead of (r − 1) × T (r = 1.2: 6 min for a 30-minute chapter, ~5.5 h for a 27-hour book), and playback at 1.5× multiplies r by 1.5.
- **Cleanup in this step:** the AAR default is now 1.13.8 (script and Gradle); Kokoro v0.19 left the fetch script, the spike and the phone.


### M6b – Engine

#### 3. Native neural engine (Piper and Kokoro, live)
- `Speaker` extracted from `SpeechEngine`, with no change in behaviour; then `ModelHost` (one model loaded at a time, `numThreads` 2), `SynthQueue`, `PcmPlayer`, `NeuralEngine`, the routing in `AbookTtsModule` and the spec changes (Codegen, native build). Both models are listed (`neural:piper:lessac`, `neural:kokoro:<speaker>`). The JNI callback is a named class, with an R8 keep rule (step 2). The spike code goes.
- Explain the ~1 GB PSS seen in the spike before going further (step 2).
- **Tests:** `createNativeTtsEngine` maps `kind`, `model` and `waitedMs`; `__tests__/native` guards `noCompress` for `onnx` and `bin`.
- **Device:** start and done once per sentence for both models; nothing after `stop`.

**Done** (2026-11-30). Findings:
- **Structure as planned**, with `Speaker.kt` holding `Utterance`, `SpeechError` (+ `MODEL`) and `SpeechListener` (`onStart(id, waitedMs)`). `NeuralModels.kt` is the catalog: `neural:piper:lessac` (quality 1000) and `neural:kokoro:{af_heart,af_bella,am_michael,am_fenrir}` (900–897), so "Automată" picks Piper, the voice that keeps up. The Kokoro speakers are a first choice, to be confirmed by ear.
- **Assets:** `npm run tts:model` now installs into the gitignored `android/app/src/main/assets/tts/` (model files per model, one shared `espeak-ng-data`: identical in both archives) instead of pushing to the phone. Model files are read from the APK (`OfflineTts(assets, …)`, `noCompress` onnx/bin); only `espeak-ng-data` is copied to `files/tts/` once per install (`EspeakData`, keyed by `lastUpdateTime`). Gradle stops without the assets unless `-PwithoutTtsModels` (for the fallback check in step 10). The debug arm64 APK is 301 MB (step 9 trims it).
- **`SynthQueue`:** the wanted sentence first, then the window; results kept while wanted or in the window (a restarted sentence plays at once); a sentence that leaves both is stopped through the callback's 0. A failed sentence is not retried until it is wanted again, so a broken one can't loop.
- **`PcmPlayer`:** one static `AudioTrack` per sentence, `PlaybackParams` set before play (speed and pitch already apply; step 5 checks them by ear), done at the marker, with a head-position watchdog in case a device skips the marker.
- **`AbookTtsModule`:** routes by the `neural:` prefix and stops the other speaker; `stop` waits for both; `getVoices` merges both lists and still rejects with `engine` only when both are empty; `onTrimMemory(RUNNING_CRITICAL)` and `onLowMemory` release the model.
- **iOS** got the spec's `prefetch` (empty) and the `kind` / `waitedMs` fields; still never compiled.
- **Settings:** a neural voice is labelled by its name ("Piper · Lessac") and listed first; the field is now "Voce".
- **Pixel 8 Pro** (`abook://dev/tts`, Piper and Kokoro buttons): one start and one done per sentence; Stop during synthesis, right after start and mid-sentence: nothing after it. First Piper sentence 1.35 s (model 0.9 s + `espeak-ng-data` copy), then 0.4 s; Kokoro 4.2 s (model 1.5 s + slow synthesis). Switching model reloads it (Piper 0.66 s).
- **Memory, explained** (debug, `dumpsys meminfo`): the app alone is 489 MB PSS / 279 MB native heap (Hermes debug, dev bundle); Piper adds ~127 MB native, Kokoro ~285 MB. The spike's "~1 GB" was mostly the debug baseline plus the spike's own data. The release baseline is measured in M8.

#### 4. Prefetch from the session
- `TtsEngine.prefetch`; `FakeTtsEngine` records the windows; the session sends them.
- **Tests:** the window after each sentence; at a chapter's end (only chapters in the cache); ten quick taps (the last window wins, nothing skipped or doubled); pause; voice change.

**Done** (2026-11-30, after step 5). Findings:
- `TtsEngine.prefetch({ voiceId, texts })` (`PrefetchRequest`); `createNativeTtsEngine` passes a copy of the texts to `native.prefetch`; `FakeTtsEngine` records `windows` and shows the last as `window`; the `jest.setup.js` mock got `prefetch`.
- `sentencesAhead` (player service, pure): the `SENTENCES_AHEAD` = 3 texts after the position, across chapters, stopping at the first chapter not in memory (`cache.peek`, which reads nothing). `startSpeaking` sends it right after `speak`, with the voice that reads, so a seek, a restart for new settings and a voice change each replace the window; the system voice clears it natively.
- **A pause keeps the window** (unlike the first plan): stop doesn't touch it natively, so play starts at once; closing or discarding the book sends an empty window, so no PCM of a closed book stays in memory.
- **Chapter edges:** the next chapter is read at 80% of the current one, so on real chapters it is in memory long before the last three sentences. A chapter shorter than ~5 sentences is past 80% from its first sentence, and the first sentence after it may wait for its synthesis (test "at a chapter end").
- **Pixel 8 Pro**, *Microservices Patterns* with Piper (a temporary log of `waitedMs`): first sentence 3.4 s (model load + 359 characters), then 12–19 ms for each next sentence (before: the sentence's whole synthesis, ~0.4 s and more). Loading the model when the voice is chosen, before Play, is left for step 8b.
- Dev only: after a Fast Refresh of `speech.ts`, the player stayed on "Se încarcă textul" until a cold start; cause not looked into (dev only, the release build has no Fast Refresh).

#### 5. Speed and pitch
- `PlaybackParams`, kept across sentences. Audio focus, the service, the notification and the wake lock checked unchanged with the neural voice.
- **Device:** 0.75 / 1.0 / 1.5 / 2.0 by ear; pitch 0.8–1.2.

**Done** (2026-11-30, pulled before step 4 by the owner). Findings:
- **No engine change was needed:** step 3 already sets `PlaybackParams` on every sentence's track from the utterance's rate and pitch (synthesis at 1.0), and focus, the service and the wake lock live in `AbookTtsModule`, in front of both speakers.
- **`abook://dev/tts?run=<any>&voice=<id>&rate=<r>&pitch=<p>`** (`useTtsLink`) speaks the sample without tapping, and the log now shows how long it played (start → done).
- **Pixel 8 Pro, measured** (the same sentence): Piper 2.69 s at 1×, 3.60 s at 0.75× (expected 3.59), 1.78 s at 1.5× (1.79), 1.38 s at 2× (1.35); Kokoro 2.63 / 3.44 (0.75×) / 1.32 (2×). Done arrives at every speed (marker reached, not the watchdog late). Pitch 0.5–1.5 leaves the length unchanged (2.67–2.71 s): pitch and speed are independent. A new speed or pitch replays the kept PCM (start after ~80 ms, Kokoro included), so it never synthesizes again (decision 4).
- **A book with Piper** (Settings → Voce → Piper · Lessac, Play in *Microservices Patterns*): focus held by `com.abook`, `abook:playback` wake lock held, the foreground notification posted; after Pause the wake lock is released and the focus abandoned. Focus loss to another player goes through the same `SpeechFocus` → `interruption` → `stop` as in M5, and stop with the neural voice was checked in step 3.
- **By ear (owner):** speeds 0.75–2× and the pitch slider around "Normal" sound good with Piper.

#### 6. Fallback
- `lagMonitor` (Piper), `voiceFallback` in the snapshot and in `playerView`, the `Snackbar`, `ro.json` keys. A Kokoro voice never falls back for being slow: it waits for preparation (step 7); it falls back only on a `model` error.
- **Tests:** model error on the first sentence; "behind" after N sentences; the first sentence after a seek not counted; no system voice → `voice` error; a fallback mid-chapter repeats no sentence.

**Done** (2026-11-30). Findings:
- **`lagMonitor`** (pure): `LAG_LIMIT_MS` 700, `LAG_STREAK` 3; a sentence that doesn't count starts the streak over. **Counted** means the sentence follows one that ended (`core.chained`, set in `onDone`, consumed by `startSpeaking`, cleared by `silence`), which covers play, seeks, pauses, the sleep timer and chapter loads without listing them.
- **`session/fallback.ts`:** `fallBack` sets `core.fallback` and the snapshot's `voiceFallback`; from then on `ensureVoice` picks among the system voices only (`pickVoice` with no saved id). It lasts until the book closes or the saved voice changes (a new speed or pitch keeps it). `acknowledgeVoice` clears the notice, not the fallback.
- **`model`:** no retry; the system voice restarts the same sentence at once (it was never heard). **Behind:** detected at the start of the third slow sentence, which plays to its end with Piper; the system voice reads from the next one, so nothing is heard twice (unlike "restart the current sentence" in the design).
- **Which voices may fall behind:** `preparedAhead(voiceId)` in `services/tts` (`neural:kokoro:*`); JS reads the model from the id, as the dev screen already did, so no spec change. The system voice reports `waitedMs` 0 and never counts.
- **UI:** `selectVoiceNotice` (`model` / `slow` before `replaced`), `PlayerNotices` takes `voice` and maps it to `player.voiceFallback.model` / `.slow` / `player.voiceReplaced`, shown 6 s.
- `FakeTtsEngine.start(waitedMs)` / `complete(waitedMs)` start an utterance once, with the wait given.
- **Phone:** not needed for the step; the fallback without models is checked in step 10 (`-PwithoutTtsModels`).

### M6c – Kokoro prepared ahead

#### 7. Disk cache and background preparation *(required, decision 17)*
- Native: a preparation worker in the playback service synthesizes a chapter's sentences in order and encodes them (AAC through `MediaCodec`, offline) into `files/audio/<bookId>/<model>-<speaker>/` with an index of sentence offsets. Keyed by model, speaker and the text's hash; independent of speed and pitch (decision 4).
- `NeuralEngine` plays a prepared sentence from the cache when it is there; Kokoro never synthesizes a missing sentence live while playing.
- Session: while a chapter plays with Kokoro, the next one is queued for preparation. Play waits until the prepared lead covers the rest of the chapter at the measured RTF and the current speed, and the player shows "Se pregătește… X din Y min". An underrun pauses with the same notice instead of leaving a gap.
- "Pregătește toată cartea" on the book screen, run only while charging (stops when unplugged, resumes when plugged in).
- Size cap (setting, default 1 GB) with least-recently-played eviction; removed through `BookRelease` on delete or restart.
- **Tests:** lead and wait (pure); queueing the next chapter; eviction; `BookRelease` removes the audio; an underrun pauses without skipping a sentence.
- **Device:** prepare a chapter of *The Clean Coder* with Kokoro and play it through; unplugging stops "toată cartea".

Split into three commits, each with a green check:
- **7a. Native cache and preparation.** `AacCodec` (MediaCodec AAC-LC + MediaMuxer, decoded back with MediaExtractor), `AudioCache` (`files/audio/<bookId>/<model>-<speaker>/<sha1>_<ms>.m4a`, one file per sentence, so no offset index is needed and the length is read from the name), preparation jobs on `SynthQueue`'s thread after the live work, `NeuralEngine` playing a cached sentence first. Spec: `SpeakRequest.bookId`, `prepare({ bookId, voiceId, texts })`, `removePrepared(bookId)`, event `onPrepare({ bookId, voiceId, ready, readyMs, total, rtf })` (ready = sentences on disk in a row from the first). `TtsEngine` and `FakeTtsEngine` follow; the dev screen prepares and plays the sample.

  **7a done** (2026-11-30). Findings:
  - **As planned**, plus `NeuralModel.live` (Piper true, Kokoro false): the live prefetch window never synthesizes a prepared-only voice; `speak` still synthesizes one live when nothing is on disk (the sample in Settings).
  - **Preparation shares the synthesis thread** (`SynthQueue`: wanted → window → job), so one model is loaded at a time. `SynthCallback.stopped` tells a partial result apart, which is never stored. Note: with `maxNumSentences` 1 the callback comes about once per sentence, so live work waits for the sentence being prepared to finish (up to ~20 s with Kokoro); 7b doesn't speak Kokoro live while it prepares, so this only matters for a sample during a preparation.
  - **RTF** is measured over the generation alone (the first measurement included the model load: 1.73 instead of 1.04).
  - **Decoding a prepared sentence takes 260–380 ms** on the Pixel 8 Pro, even with all input queued at once: it is mostly the platform codec starting. `DiskReader` (its own thread) decodes the prefetch window ahead, as Piper synthesizes ahead: the first sentence from disk starts after ~460 ms, the next ones after 78–96 ms (live Piper: ~80 ms). Files are ~7.5 KB per second of speech (48 kbit/s), so a 27-hour book is ~730 MB.
  - **Device** (`abook://dev/tts?run=<n>&voice=neural:kokoro:af_heart&prepared=1`, "Kokoro pregătit", "Șterge pregătirea"): prepared, played from disk, removed (`files/audio` empty); Piper unchanged.
- **7b. The session waits for Kokoro.** `leadNeeded` (pure), the chapter's remaining sentences sent to `prepare`, then the next chapter; Play and an underrun wait in `loading` with "Se pregătește… X din Y min".

  **7b done** (2026-11-30). Findings:
  - **`preparationLead`** (pure): `leadNeededMs` = missing audio × (r × 1.1 × s − 1), the missing audio estimated from the characters left in the chapter at the measured ms per character (65 before any), r the measured RTF (1.3 before any); `mayPlay` asks only that the sentence be on disk when it follows the one that just ended, and the whole lead after play, a seek, a new setting or an underrun.
  - **`session/preparation.ts`:** before each sentence a Kokoro play sends `prepare` with the rest of the chapter and the next chapter if in memory (read at once, not at 80%); the last progress is shifted by the sentences moved, so the gate doesn't flash to `loading` while the fresh progress comes. Waiting is `status: 'loading'` with `preparing: { readyMs, neededMs }` in listening ms; a new progress resumes it. A preparation error (`model`, `synthesis`) lets the sentence be spoken, so the existing fallback and retry decide. Another voice, a close or a discard stop the preparation.
  - **Native:** a job resent with the same book and voice keeps the sentence being prepared (`PrepareJob.continues`), failed sentences stay skipped, the progress is the current job's, and it carries `error` (the first missing sentence's).
  - **Bugs found on the way:** a new voice or speed while waiting did nothing (`settingsChanged` only restarted in `playing`); while waiting, the button showed "Redă" and did nothing. `isPlayOn` (playing, waiting for an import, or for a voice) now drives the transport, the mini player and `togglePlayback`.
  - **UI:** "Se pregătește vocea… X din Y min" (`player.preparing`, `preparingMinutes`: ready rounded down, needed up) as a lasting notice over the text, which stays visible.
  - **Pixel 8 Pro**, *Microservices Patterns* chapter 2 with Kokoro · Heart: the notice at once (the needed lead settles once the RTF is measured: 34 → 4 → 8–9 min at first, later 30 min from a later page at 1×, with ~1.2 RTF); 8 sentences on disk after a minute. At 0.75× (r × s < 1) it started at once and played on from disk without a gap for over 2 minutes (27 sentences prepared, each next one decoded ahead). Pause while waiting works. At 1× a long chapter needs a long wait: that is decision 17, which 7c's "whole book while charging" softens.
- **7c. Whole book while charging, size cap, removal.** Book screen action, battery state, least-recently-played eviction, `BookRelease` on delete.

  **7c done** (2026-11-30). Findings:
  - **Two preparation slots** in `SynthQueue`: the play's job (sent at every sentence by the session) and the whole book's (`PrepareRequest.wholeBook`, with the notification's texts), so neither replaces the other; order: live → play → whole book, the last only while charging. The whole book's progress counts every sentence on disk (`whole: true`, plus `charging`); the session ignores it.
  - **`PrepareService`**, a foreground service of type **`specialUse`** (`FOREGROUND_SERVICE_SPECIAL_USE`, subtype property in the manifest): `dataSync` and `mediaProcessing` stop after 6 hours a day, and a 27-hour book needs ~32 hours of Kokoro. It starts when the owner taps (the app is in front: Android 12+ forbids starting one from the background, e.g. when the charger comes back), so it **stays while unplugged**, without a wake lock, with "Continuă când pui telefonul la încărcat"; while charging it holds `abook:prepare` and shows the percentage. It ends when every sentence is on disk or skipped (`hasWork`), at the size cap, on "Oprește pregătirea" or when the book is deleted. A job doesn't survive the process (tap again after a reboot).
  - **`PowerWatch`**: `ACTION_POWER_CONNECTED` / `DISCONNECTED` registered at run time, the state read from the sticky `ACTION_BATTERY_CHANGED`.
  - **Size cap** (`AudioCache.CAP_BYTES`, 1 GB, a constant until M7's storage section): before each prepared sentence the other books are removed, least recently played first (a book folder's time is touched when a sentence of it is played); when the book alone is over it, its jobs stop with the new error `storage` ("Nu mai e loc…").
  - **Removal:** the player's `BookRelease` handler removes a **deleted** book's audio; a **restart keeps it** (same text, unlike the plan's first line).
  - **Book screen:** `VoicePreparation` under the listening progress, only when the saved voice is prepared ahead and the book fully imported: hint + "Pregătește toată cartea", then "Se pregătește vocea pentru toată cartea · X%" / "X% pregătit · continuă când pui telefonul la încărcat" + "Oprește pregătirea", "Toată cartea e pregătită…", "Nu mai e loc…". `prepareWholeBook` reads every chapter and sends all sentences in order. On opening the screen the state is unknown until the next progress (up to one sentence's synthesis).
  - **Pixel 8 Pro** (*Microservices Patterns*, Kokoro · Heart): the service in front with type `specialUse` (`0x40000000`), wake lock held, notification with the percentage; `adb shell dumpsys battery unplug` → the waiting line, wake lock released, no new sentence after the one in progress; `dumpsys battery reset` → resumed with the wake lock; "Oprește pregătirea" → service, wake lock and notification gone. Not tried on the device: eviction (needs > 1 GB of audio) and the removal on delete (would delete the owner's book; covered in Jest).

#### 8a. Settings screen, system voice *(owner, 2026-11-30: done right after step 2, before step 3)*
The Settings tab was still M0's placeholder; the owner needs to set the voice now. With what already works (the system voice), following `05-setari.png`:
- "Voce" card: voice `Select` ("Automată" + the device's `en-US` voices), "Viteză implicită" slider over the player's speed steps, "Ton" slider; "Ascultă o mostră".
- "Citire" card: "Evidențiază fraza citită" and "Redare în fundal" switches (both already used by the player). "Sari peste antete…" waits until the import reads the setting; the storage section stays in M7.
- The sample is spoken by the player, the voice's only owner (M5): Settings dispatches `voiceSampleRequested` from `shared/domain` (like `playbackRequested`); the player pauses the book and speaks one English sentence with the chosen voice, speed and pitch. Settings can't import the player (the player imports Settings).
- `RATES` and `formatRate` move from the player to `shared`, used by both.
- **Tests:** voice options and labels (pure); the pitch label; the screen (select, sliders, switches change the settings; the sample dispatches the action); the player's sample listener (pauses, speaks with the settings, nothing without a voice).

**Done** (2026-11-30). Findings:
- The settings model already had everything (`voiceId`, `defaultRate`, `pitch`, `highlightSentence`, `backgroundPlayback`) and the player already restarts the sentence on a voice, speed or pitch change, so the screen only writes settings. `skipHeadersFooters` is stored but nothing reads it (the import always strips running headers), so its switch is left out until it does.
- Settings lists voices through its own `VoiceListDependencies` (`listVoices` only) and `loadVoices`; it never speaks.
- The overline section was written a third time, so `BookSection` became the shared `Section` primitive. `ScreenPlaceholder` lost its last user and was removed.
- Voice labels come from Android's ids: `en-us-x-iol-local` → "Engleză (SUA) · iol", `en-US-language` → "· standard". On the Pixel 8 Pro: "Automată" + 10 American voices.
- A FlashList act() warning shows up now and then in `LibraryScreen.test.tsx` under load (untouched here); the test passes.

#### 8b. Voice settings, neural engines (engine, voice, speed, pitch) *(decision 18, pulled forward from M7; after step 3)*
- `features/settings`: "Motor" (Piper · direct, Kokoro · pregătit, Vocea sistemului), the voice of that engine (Kokoro's American speakers, the system's `en-US` voices), speed and pitch sliders with a 500 ms debounce, "Ascultă o mostră" with the chosen engine.
- Player: speed as now, and a voice sheet that changes the same settings (no per-book voice); a change restarts the current sentence (M5).
- `Voice.kind` groups the list ("Voce naturală", "Voci de sistem"); a saved voice that is missing falls back as in M5.
- **Tests:** the settings slice and thunks; the debounce; the voice sheet; a saved Kokoro voice kept, a missing one falling back.

**Done** (2026-11-30). Findings:
- **No new setting is stored:** the engine follows from the voice (`engineOf`: a neural voice's model, read from its id by `neuralModelOf` in `services/tts`, or `system`). "Automată" is gone from the list: with no voice saved, the picker shows the best English voice, the one the player picks (`effectiveVoice`, as `pickVoice` in M5), so a missing saved voice also shows what really reads.
- **`VoicePicker`** (settings, exported): "Motor" (Piper · citește pe loc, Kokoro · pregătit dinainte, Vocea telefonului; only engines with an English voice on the device), Kokoro's hint, and "Voce" only when the engine has more than one voice. Choosing an engine saves its best voice. `VoicePickerView` is the presentational part, so the Settings section shares the hook's state (the sample stays disabled without an English voice).
- **`chooseVoice`** saves the voice and calls the new `TtsEngine.warmUp` (native: the model is loaded on the synthesis thread, after the current sentence), so the first sentence after a change no longer pays the model load (~0.7–1.8 s).
- **Player:** a fourth option button, "Voce", opens the picker in a `SheetModal` (now exported by `shared/ui`); the session already restarts the sentence on a voice change (M5).
- **No debounce:** the sliders store on release since 8a, so dragging never restarts the sentence; nothing to debounce.
- **Pixel 8 Pro:** Settings shows "Motor: Piper · citește pe loc" (nothing saved) with the three engines; choosing Kokoro shows its hint and "Voce: Kokoro · Heart" and loads the model at once (1.73 s, before any Play); the player's "Voce" sheet shows the same fields, and choosing Piper there loads it (0.67 s). The four option buttons fit one row.

#### 9. APK
- Release `ndk.abiFilters 'arm64-v8a'` (debug keeps `x86_64`); Piper and Kokoro v1.0 assets with one shared `espeak-ng-data` trimmed to English; assets checked at build time; release APK size before and after; licence notices (sherpa-onnx, Piper, Kokoro, the espeak-ng GPL-3 note) in an asset file.
- **Tests:** `__tests__/native` guards the release ABI filter and the gitignored model folder.

**Done** (2026-11-30). Findings:
- **`ndk.abiFilters` on the release build type does nothing here:** AGP joins it with the filter the React Native plugin puts in `defaultConfig` (every ABI of `reactNativeArchitectures`). Release now leaves the other ABIs out when packaging (`androidComponents.onVariants(withBuildType("release"))`, `packaging.jniLibs.excludes`); debug keeps all of them for the emulator.
- **`espeak-ng-data` trimmed to English** by `npm run tts:model` (`keepsEspeakFile`: every `*_dict` but `en_dict` goes): 18 MB → 1.2 MB. The phonemes, intonations, `lang/` and `voices/` stay (small, and espeak-ng reads them at start).
- **Release APK: 395.7 MB → 289.7 MB.** What is left is mostly the models (Kokoro 142 MB, of which `voices.bin` is 28 MB for 54 speakers while 4 are used; Piper 61 MB) and arm64's 43.5 MB of libraries. Cutting `voices.bin` to the 4 speakers would save ~26 MB but changes the speaker ids sherpa-onnx reads; left as an option for M8.
- **Licences** in `assets/licenses/NOTICES.txt` (sherpa-onnx Apache-2.0, ONNX Runtime MIT, espeak-ng GPL-3.0-or-later, Kokoro Apache-2.0 from the archive's LICENSE). **The Piper lessac voice is trained on the Lessac Blizzard 2013 dataset, licensed for research only, which excludes "voice synthesis or speech recognition products or services"** (read from the licence page, the archive's MODEL_CARD points to it). Fine for this personal app; before any public or commercial release the voice must be replaced (another Piper voice with a permissive dataset, or Kokoro only). Recorded in `NOTICES.txt` and in `PLAN.md`'s risks.
- **Pixel 8 Pro, release APK** (no Metro, no cable needed): cold start 161 ms to Settings; the sample spoke with Kokoro (model 2.1 s) and with Piper (0.8 s), both heard by the audio system (~3.5 s each). `run-as` doesn't work on a release build, so the app's files are checked only in debug.

### M6d – Closing

#### 10. Phone verification
Only with Book-PDF, on the owner's phone:
- Piper: 30 minutes with the screen off, across chapters, at 0.75–2.0, with no audible gap; memory after 30 minutes.
- Kokoro: a prepared chapter plays through with no gap; preparation of the next one runs during playback; "toată cartea" while charging.
- Ten quick taps; Pause / Play from the notification; a phone call; engine and voice changed from Settings and from the player.
- Model assets removed from a debug build → the notice and the system voice.

**Piper bridge** (added during step 10, 2026-11-30). On the phone, choosing a Kokoro voice that wasn't prepared left the player silent for minutes (2 min 16 s for Heart at page 2 of *Microservices Patterns*, 1×): every Kokoro speaker has its own cache, and the lead to the chapter's end is synthesized at RTF ≈ 1.05 before the first sentence. The owner chose "Piper first, then Kokoro":
- **Session** (`session/bridge.ts`): before each sentence of a voice prepared ahead, if the lead isn't there, the **bridge voice** (the best neural voice read live, `bridgeVoiceOf`: Piper) reads **to the chapter's end**, while Kokoro prepares **the next chapter** alone (`requestPreparation(…, nextOnly)`). At the next chapter the chosen voice takes over if its lead covers that chapter (the full lead: a sentence after the bridge is not `chained`); otherwise Piper reads that chapter too. Kokoro falling behind mid-chapter hands the rest of the chapter to Piper. Preparing the sentence Piper is reading would never get ahead (each one is dropped as Piper moves on), hence whole chapters.
- The play waits for the **first progress** before choosing, so a chapter already prepared (e.g. "toată cartea" while charging) starts in Kokoro, not Piper. A broken Piper model clears the bridge and the play waits as before; no bridge voice installed: waits as before.
- Notice while bridging: "Citește Piper până e gata vocea aleasă, de la capitolul următor: X din Y min" (`Preparing.bridged`); the status stays `playing`.
- **Native:** `SynthQueue` has two threads, `abook-neural-live` (wanted + prefetch window) and `abook-neural-prepare` (play and whole-book jobs), and `ModelHost` keeps both models loaded, one lock per model (`use`). A preparation gives way only to live work of the same model. `EspeakData.folder` is synchronized (either thread may copy it first).
- **Pixel 8 Pro, release:** switched to Bella mid-book: Piper spoke at once (model 1.8 s), the notice counted 0 → 3 min ready; Kokoro took over ~13 min later at a chapter start and played from disk, with no silence in between. Over 60 s, Piper's threads used 15 s of CPU (RTF ≈ 0.12, unchanged by Kokoro running), Kokoro's 89 s. The book's short sub-chapters (pages 15–17) each restarted the choice, so the notice's numbers moved down as well as up.
- **Memory:** both models loaded: PSS 2.06 GB (native heap 1.89 GB), against ~0.4–1 GB with one. Fine on the 12 GB phone; `onTrimMemory` still releases both.
- **Piper is freed once Kokoro takes over** (owner's choice): when a Kokoro sentence is spoken, `SynthQueue.releaseIdleLive` frees on the live thread every live model that no wanted or window sentence uses; it loads again when the bridge is needed (~1.8 s, under the notice). A pause, or reading with Piper alone, never frees it. Phone: Heart (Piper bridging) → Bella (prepared there): Kokoro spoke at once, "released piper" one sentence later; PSS settled at 1.27 GB with Kokoro preparing, against 2.06 GB with both.
- **Fixed on the phone:** changing the voice while Piper bridged kept Piper to the chapter's end even when the new Kokoro voice was prepared there; a voice change now clears the bridge, so the choice is made again.

**Idle models** (2026-12-01; `SynthQueue.kt` only).
- **Found:** with the engine on Piper, on battery, Kokoro stayed loaded and PSS grew 2.51 → 2.78 → 3.06 GB in 4 min (native heap 2.4 → 2.9 GB), against 2.06 GB with both models measured above. Likely onnxruntime's arena keeping the peak of the longest sentence; not proven. The doubled `abook-neural-li` / `-pr` threads in `top -H` are onnxruntime's workers (native threads inherit the creator's name), not a second engine.
- **Kokoro freed when idle:** a preparing thread with nothing to do for `IDLE_RELEASE_MS` (60 s) frees the models prepared ahead; they load again with the next preparation (~1.5–4.5 s, off the audio path). `warmUp` restarts the wait. Phone (first build): "released kokoro" 60 s after the prepare thread went idle. Bridging after a voice change with the next chapter not in memory yet also lets Kokoro go, harmless (reloaded when the chapter's job arrives).
- **Piper freed 2 min after its last use** (owner chose option B over "at once" and "never"): a Kokoro sentence schedules `releaseIdleLive` in `LIVE_RELEASE_MS` (120 s); it frees live models only if none was asked for or synthesized in that time. Before, Piper went one sentence after Kokoro took over, so a Kokoro voice changed soon after waited ~1.5 s for Piper to load. A pause or Piper alone still never frees it.
- Both executors are `ScheduledThreadPoolExecutor(1)` without delayed tasks after shutdown.
- **Emulator** (debug x86_64, 2026-12-01): engine Kokoro → Piper: "released kokoro" 74 s later (60 s after the sentence then synthesizing). Kokoro sentence with Piper unused (the player on the system voice): "released piper" 120 s later. While the player is paused on Piper, its prefetch window keeps Piper in use, so it stays, as intended. **Fixed there:** a Kokoro sentence synthesized live on the live thread counted as a use of Piper and put its release off; only live models count now. Not repeated on the phone (unreachable that day).
- **Testing:** the owner prefers short phone checks for now; the 30-minute Piper run is postponed. adb was switched to Wi-Fi (`adb tcpip 5555`, `192.168.0.122:5555`) so the phone could run on battery; with USB plugged in, "toată cartea" runs and Doze never starts.

**Done** (2026-12-01). The phone was unreachable for the last checks, so they ran on the emulator (debug x86_64, Book-PDF *Microservices Patterns*):
- **Ten quick taps** on "Fraza următoare": one `AudioTrack` of the app `started` afterwards, one voice speaking (no sentence doubled; skipping and doubling are also covered in Jest).
- **Pause / Play from the notification** (emulator shade, never the owner's): Pause stops the app's audio, Play starts it again.
- **A call** (`adb emu gsm call`): playback pauses and stays paused after hanging up, as decided in M5 (`onInterruption` pauses, never resumes by itself).
- **Engine and voice** changed from Settings and from the player's sheet: Piper → Kokoro (Piper bridges, notice shown) → system voice → Piper, each restarting the sentence.
- **Models missing** (model folders moved out, `-PwithoutTtsModels`): the neural voices aren't listed, so the saved Piper voice is replaced: "Vocea aleasă nu mai e pe telefon. Citește altă voce." and Google TTS reads. A listed model that fails to load (`model` fallback) is covered in Jest.
- **On the phone earlier:** Kokoro played a prepared chapter from disk after taking over, and the next chapter was prepared during playback (Piper bridge above); "toată cartea" while charging in step 7c.
- **Postponed by the owner** (short checks only for now): the 30-minute Piper run with the screen off at 0.75–2.0, and the memory after it. Step 5 measured the speeds and M5 the 15 minutes with the screen off on the system voice; the run stays open in the definition of done.

#### 11. Closing
- `modular-architecture` §10 checklist, summary of units, `PLAN.md` (M6 ✅, M7 without the voice section, risks), `CLAUDE.md` (M6 pitfalls, `npm run tts:model`).

**Done** (2026-12-01).
- **§10 checklist:** no circular or cross-feature internal imports (lint); no hard-coded strings or colours (lint); tests added with each step; `npm run check` green. `session/speech.ts` had grown to 212 lines with the bridge: voice picking and `fail` moved to `session/voice.ts`. Three Kotlin files stay over 200 lines, each with an `arch-exception` line: `SynthQueue` (one lock over both queues, the jobs and the release timers), `NeuralEngine` (the engine thread's state for one utterance; its parts already live in `SynthQueue`, `DiskReader`, `BookPreparation`, `PcmPlayer`), `AbookTtsModule` (the spec's surface).
- **New units.** Native (`com.abook.tts.neural`): `NeuralEngine`, `SynthQueue`, `ModelHost`, `NeuralModels`, `NeuralVoices`, `EspeakData`, `PcmPlayer`, `AacCodec`, `AudioCache`, `DiskReader`, `BookPreparation`, `PrepareService`, `PowerWatch`; `Speaker` extracted from `SpeechEngine`. Services: `preparedAhead` (`neuralModelOf`, `bridgeVoiceOf`). Player: `sentencesAhead`, `lagMonitor`, `preparationLead`, `preparingMinutes`, session `fallback`, `preparation`, `bridge`, `voice`; `VoiceOption`. Book: `wholeBookState`, `wholeBookThunks`, `useWholeBook`, `VoicePreparation`. Settings: `VoicePicker` / `VoicePickerView`, `useVoicePicker`, `useVoiceLabels`, `voiceOptions` (rewritten), `chooseVoice`. Shared: `SheetModal`. Scripts: `fetch-tts-model`.
- **`PLAN.md`:** M6 ✅ with the postponed 30-minute run, steps ticked, risks for memory and the run. **`CLAUDE.md`:** "Pitfalls found in M6" and `npm run tts:model` under Commands.

## Reused

`AbookTtsModule`, `SpeechEngine.Listener`, `SpeechFocus`, `PlaybackService`, `PlaybackNotification`, `SPEECH_AUDIO`, `createNativeTtsEngine`, `FakeTtsEngine`, `pickVoice`, `speakSentence` and the session's token, `BookRelease`, `Snackbar`, `playerView`, `SettingsRepository` (`voiceId`, `rate`, `pitch` already stored), `Slider`, `Select`, `MenuSheet`, `TtsDebugScreen` / `useTtsProbe`, `BookRepository.getChapter`.

## Risks

| Risk | Step | Plan B |
| --- | --- | --- |
| ~~Kokoro too slow on the phone~~ | 2 | happened (RTF ≥ 1.19): Kokoro is prepared ahead (step 7), Piper is read live |
| APK grows by ~200–250 MB (both models) | 9 | release `arm64-v8a` only; `espeak-ng-data` trimmed to English; drop Kokoro if it matters more |
| sherpa-onnx with RN 0.88 / Gradle 9 / NDK, 16 KB alignment | 2 | ✅ both 1.13.8 and 2.0.3 aligned |
| sherpa-onnx AAR not on Maven | 2 | ✅ fetched with its SHA-256 by `npm run tts:model` |
| 1.13.8 gets no more fixes (2.x dropped espeak-ng) | 3 | pinned and checked; Kokoro alone runs on 2.x if Piper is ever dropped |
| Kokoro preparation drains the battery or heats the phone | 7, 10 | "toată cartea" only while charging; the next chapter only while playing |
| Audio cache fills the storage | 7 | size cap with eviction; "Șterge audio generat" (M7 storage section) |
| Synthesis can't be stopped mid-sentence | 3 | the generate callback's stop return; otherwise let it end and drop the result |
| Sentences over Kokoro's token limit | 3 | split at commas inside the native engine; one utterance for JS |
| Model memory (~1 GB PSS seen in the spike) | 3, 10 | explain it in step 3; release on `onTrimMemory`; fallback to the system voice |
| Pitch without a knob in Kokoro | 5 | `PlaybackParams.setPitch` |
| espeak-ng (GPL-3) | M8 | personal use only, or a licence review |

## Definition of done – M6

- [ ] On the owner's phone, a Book-PDF book plays for 30 minutes with the screen off on Piper, with no audible gap between sentences, at speeds 0.75–2.0. **Postponed by the owner** (2026-12-01); speeds checked in step 5, minutes of Piper on the phone in step 10.
- [x] With Kokoro, a prepared chapter plays with no gap, the next chapter is prepared during playback, and the player shows how much is ready.
- [x] Engine, voice, speed and pitch are set in Settings and changed from the player.
- [x] With the model missing or failing, playback falls back to the system voice and shows a notice (missing: emulator; failing: Jest).
- [x] No sentence is skipped or doubled with prefetch on quick taps (Jest; the emulator in step 10, the phone in step 4).
- [x] No model or audio file in git; release is `arm64-v8a` only; the APK size is recorded (289.7 MB).
- [x] No circular or internal cross-feature imports; `npm run check` green; one commit per step.
