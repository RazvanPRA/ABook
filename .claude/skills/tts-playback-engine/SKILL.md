---
name: tts-playback-engine
description: Player rules for the Audiobook PDF app: sentence-per-utterance TTS behind a TtsEngine interface, generation tokens, highlight, sleep timer, progress. Use for player code.
---

# TTS playback engine

Applies together with `modular-architecture` and `audiobook-storage`.

## Engine contract

`services/tts/types.ts` exposes `listVoices()`, `speak(text, { voiceId, language, rate, pitch, onStart({ waitedMs }), onDone, onError })`, `prefetch({ voiceId, texts })`, `stop()` and `isSpeaking()`. `createNativeTtsEngine` is the implementation, over the app's own TurboModule `AbookTts` (Codegen spec `specs/NativeAbookTts.ts`; Android `TextToSpeech` plus the neural voice, iOS `AVSpeechSynthesizer` with an `AVAudioSession` `playback` category). Do not use `react-native-tts`: it does not build with Gradle 9 (verified in M0). It is wired in `app/dependencies.ts`; features see only `TtsEngine`. No Expo packages. Tests use `FakeTtsEngine`, which completes utterances on demand and records the prefetch windows.

## Neural voice (M6)

- Two neural voices through sherpa-onnx's official Android library **1.13.8** (the last release with espeak-ng; 2.x can't run Piper), inside `AbookTts`, behind the same `onStart` / `onDone` / `onError` events: **Piper** `en_US-lessac-medium`, read live, and **Kokoro v1.0** int8, prepared ahead into a disk cache because it is slower than speech (RTF ~1.2 on a Pixel 8 Pro). `numThreads` 2. No third-party RN wrapper, no cloud voice.
- Kokoro never synthesizes live while playing: the next chapter is prepared while one plays, the whole book only while charging; Play waits until the prepared lead covers the chapter, and an underrun pauses with a notice instead of a gap. Cached audio is keyed by model, speaker and text, not by speed or pitch, and is removed through `BookRelease`.
- The sherpa-onnx generate callback must be a named class implementing `(FloatArray) -> Int` (its JNI looks up `invoke([F)Ljava/lang/Integer;`; a Kotlin 2 lambda aborts the process), kept by R8 in release.
- `Voice.kind` is `'system' | 'neural'`; neural ids are `neural:<model>:<speaker>` and their `quality` ranks above every system voice, so `pickVoice` prefers them. A neural voice is listed only when its model assets are present.
- `prefetch` replaces the window of sentences to synthesize ahead; texts that leave it are dropped. The system engine ignores it. The session sends the next k = 3 sentences of the loaded chapters after each `speak` (so a seek, a restart or a voice change replace it); a pause keeps it and closing the book clears it. Prefetch never decides what is spoken: tokens work as before.
- Synthesis runs at speed 1.0; rate and pitch are applied at playback (`PlaybackParams`).
- `onStart` carries `waitedMs` (speak → first audio; 0 for the system voice). Error code `model`: the model is missing or failed to load.
- Fallback (`session/fallback.ts`, `lagMonitor.ts`): on `model`, the best system voice restarts the sentence at once; when a live voice falls behind (3 sentences in a row over 700 ms waited, counting only a sentence that follows one that ended, so not the first after play, a seek, a pause or a load), the slow sentence ends and the system voice reads from the next one. Kokoro (`preparedAhead`) never falls back for waiting. It lasts until the book closes or another voice is chosen; `voiceFallback` in the snapshot is the notice, cleared like `voiceReplaced`.
- The model loads on the first neural `speak` or `prefetch`, never at startup, and is released on `invalidate` and on critical memory trim. The model files are not in git (`npm run tts:model`).

## Core model

- One sentence = one utterance. Never send a whole chapter to TTS.
- Position = `{ chapter, sentence }`; the page is derived from `sentencePages`.
- Session state: `idle | loading | playing | paused | ended | error`. Transitions only through actions (`play`, `pause`, `seekSentence(delta)`, `seekPage`, `seekChapter`, `setRate`, `setPitch`, `setSleepTimer`).
- Generation token: increment it on every `speak`; ignore `onDone` / `onError` carrying an old token. This prevents skipped or doubled sentences on fast taps.
- On `onDone`: next sentence, then the next chapter; at the end of the book, `finished: true` and state `ended`.
- Pause = `stop()` and keep the index. Resume restarts the current sentence. After more than 5 minutes paused, resume one sentence earlier.
- A rate or voice change restarts the current sentence with the new settings.
- Sleep timer: 15 min, 30 min or end of chapter. On expiry, stop at the end of the current sentence.
- Errors: retry the same sentence once, then go to `error` with a retry action.
- Voice: books are read only in `en-US` (M5). If the saved voice is missing, use the first `en-US` voice and notify. If there is none, explain how to install one from system settings. Never speak without a picked voice: an engine without one of the language still reports start and done.

## Data loading

- Load chapters on demand from the repository. Keep at most 3 in an LRU cache and prefetch the next chapter when 80% through the current one.
- Remaining time = remaining characters / measured chars-per-second (moving average over the last 20 sentences at the current rate).

## Progress

Progress is saved through `ProgressRepository` with the throttle and flush rules in `audiobook-storage`. Writes never happen from components.

## UI

- The text is a FlashList with one item per paragraph. Items are `React.memo` and re-render only when the active sentence enters or leaves them.
- Active sentence: accent at 18% opacity behind it; read sentences use `color.textRead`; a 150 ms Reanimated transition.
- Auto-scroll keeps the active sentence in the top third. A manual scroll pauses auto-scroll and shows a "Înapoi la fraza curentă" button.
- Tap a sentence to jump to it; long-press to add a bookmark with its excerpt.
- Hooks are split by concern: `usePlaybackSession`, `useActiveSentence`, `useSleepTimer`, `useRemainingTime`, `useAutoScroll`.

## Background and lifecycle

- On iOS, add `UIBackgroundModes: ["audio"]` directly in `ios/<App>/Info.plist`. Check background speech on a real device; if it stops, switch the engine implementation.
- On `AppState` -> `background` with background playback off: pause and flush progress.

## Testing

With `FakeTtsEngine`, cover the sentence chain, chapter rollover, end of book, fast-tap token safety, rate change mid-sentence, the sleep timer (fake timers), the error retry and the voice fallback.
