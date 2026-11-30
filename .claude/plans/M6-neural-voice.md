# M6 – Neural voice: Kokoro

Branch: `m6-voce-neurala`, from `dev` after M5 (`m5-player`) is merged into it. References: `PLAN.md` (M6, risks), `PROMPT.md` §6, the `tts-playback-engine` and `modular-architecture` skills, `M5-player.md`.

## Context and goal

M5 reads books with the system voice (`AbookTts` over Android `TextToSpeech`), which sounds robotic over hours of listening. M6 adds a natural, human-sounding English voice that runs fully on the device: **Kokoro-82M** (int8), with **Piper** (`en_US-lessac-medium`) as plan B, both through **sherpa-onnx**. Nothing changes for the session: one sentence per utterance, a generation token, an exact highlight. The system voice stays as the fallback.

Out of scope: the voice selector and "Ascultă o mostră" (M7); the neural voice on iOS (M8); battery and CPU over an hour in a release build (M8); the licence review before any store release (M8).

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

### M6b – Engine

#### 3. Native neural engine
- `Speaker` extracted from `SpeechEngine`, with no change in behaviour; then `ModelHost`, `SynthQueue`, `PcmPlayer`, `NeuralEngine`, the routing in `AbookTtsModule` and the spec changes (Codegen, native build). The spike code goes.
- **Tests:** `createNativeTtsEngine` maps `kind`, `model` and `waitedMs`; `__tests__/native` guards `noCompress` for `onnx` and `bin`.
- **Device:** start and done once per sentence; nothing after `stop`.

#### 4. Prefetch from the session
- `TtsEngine.prefetch`; `FakeTtsEngine` records the windows; the session sends them.
- **Tests:** the window after each sentence; at a chapter's end (only chapters in the cache); ten quick taps (the last window wins, nothing skipped or doubled); pause; voice change.

#### 5. Speed and pitch
- `PlaybackParams`, kept across sentences. Audio focus, the service, the notification and the wake lock checked unchanged with the neural voice.
- **Device:** 0.75 / 1.0 / 1.5 / 2.0 by ear; pitch 0.8–1.2.

#### 6. Fallback
- `lagMonitor`, `voiceFallback` in the snapshot and in `playerView`, the `Snackbar`, `ro.json` keys.
- **Tests:** model error on the first sentence; "behind" after N sentences; the first sentence after a seek not counted; no system voice → `voice` error; a fallback mid-chapter repeats no sentence.

### M6c – Shipping

#### 7. Disk cache *(only if step 2 requires it)*
- The next chapter synthesized in the background, compressed, size-capped, removed through `BookRelease`. Otherwise: "skipped, not needed (RTF …)".

#### 8. APK
- Release `ndk.abiFilters 'arm64-v8a'` (debug keeps `x86_64`); model assets checked at build time; release APK size before and after; licence notices (sherpa-onnx, Kokoro or Piper, the espeak-ng GPL-3 note) in an asset file.
- **Tests:** `__tests__/native` guards the release ABI filter and the gitignored model folder.

### M6d – Closing

#### 9. Phone verification
Only with Book-PDF, on the owner's phone:
- 30 minutes with the screen off on the neural voice, across chapters, at 0.75–2.0, with no audible gap; memory after 30 minutes.
- Ten quick taps; Pause / Play from the notification; a phone call.
- Model assets removed from a debug build → the notice and the system voice.

#### 10. Closing
- `modular-architecture` §10 checklist, summary of units, `PLAN.md` (M6 ✅, risks), `CLAUDE.md` (M6 pitfalls, `npm run tts:model`).

## Reused

`AbookTtsModule`, `SpeechEngine.Listener`, `SpeechFocus`, `PlaybackService`, `PlaybackNotification`, `SPEECH_AUDIO`, `createNativeTtsEngine`, `FakeTtsEngine`, `pickVoice`, `speakSentence` and the session's token, `BookRelease` (only with step 7), `Snackbar`, `playerView`, `TtsDebugScreen` / `useTtsProbe`, `BookRepository.getChapter`.

## Risks

| Risk | Step | Plan B |
| --- | --- | --- |
| Kokoro too slow on the phone | 2 | Piper; then the system voice; disk cache only if a model is close to the limit |
| APK grows by ~100–180 MB | 2, 8 | release `arm64-v8a` only; Piper (~60 MB) |
| sherpa-onnx with RN 0.88 / Gradle 9 / NDK, 16 KB alignment | 2 | vendored AAR; JNI built from source |
| sherpa-onnx AAR not on Maven | 2 | `android/app/libs` with a SHA-256 check |
| Synthesis can't be stopped mid-sentence | 3 | the generate callback's stop return; otherwise let it end and drop the result |
| Sentences over Kokoro's token limit | 3 | split at commas inside the native engine; one utterance for JS |
| Model memory on low-RAM phones | 3, 9 | release on `onTrimMemory`; fallback to the system voice |
| Pitch without a knob in Kokoro | 5 | `PlaybackParams.setPitch` |
| `npm run emu` doesn't reach the phone | 2 | plain `adb -d install` / `adb -d`, written down in step 2 |
| espeak-ng (GPL-3) | M8 | personal use only, or a licence review |

## Definition of done – M6

- [ ] On the owner's phone, a Book-PDF book plays for 30 minutes with the screen off on the neural voice, with no audible gap between sentences, at speeds 0.75–2.0.
- [ ] With the model missing or failing, playback falls back to the system voice and shows a notice.
- [ ] No sentence is skipped or doubled with prefetch on quick taps (Jest and phone).
- [ ] No model file in git; release is `arm64-v8a` only; the APK size is recorded.
- [ ] No circular or internal cross-feature imports; `npm run check` green; one commit per step.
