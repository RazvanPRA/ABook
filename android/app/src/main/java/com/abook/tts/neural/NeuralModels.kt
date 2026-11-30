package com.abook.tts.neural

import android.content.res.AssetManager
import com.k2fsa.sherpa.onnx.OfflineTtsConfig
import com.k2fsa.sherpa.onnx.OfflineTtsKokoroModelConfig
import com.k2fsa.sherpa.onnx.OfflineTtsModelConfig
import com.k2fsa.sherpa.onnx.OfflineTtsVitsModelConfig

/** One voice of a model: its speaker id in the model and the name shown in Settings. */
data class NeuralSpeaker(val key: String, val sid: Int, val name: String)

/**
 * A neural model shipped in `assets/tts/<dir>/` (`npm run tts:model`). Voice ids are
 * `neural:<id>:<speaker key>`; `quality` ranks above every system voice (Piper first: it is read
 * live, Kokoro is prepared ahead from M6 step 7).
 */
enum class NeuralModel(
    val id: String,
    val dir: String,
    val modelFile: String,
    val quality: Int,
    /** Read live, with the prefetch window; otherwise only prepared ahead to disk (step 7). */
    val live: Boolean,
    val speakers: List<NeuralSpeaker>,
) {
  PIPER(
      id = "piper",
      dir = "piper-lessac-medium",
      modelFile = "en_US-lessac-medium.onnx",
      quality = 1000,
      live = true,
      speakers = listOf(NeuralSpeaker("lessac", 0, "Piper · Lessac")),
  ),
  KOKORO(
      id = "kokoro",
      dir = "kokoro-v1_0-int8",
      modelFile = "model.int8.onnx",
      quality = 900,
      live = false,
      // American speakers (M6 decision 13), by their id in voices.bin; to be chosen by ear
      speakers =
          listOf(
              NeuralSpeaker("af_heart", 3, "Kokoro · Heart"),
              NeuralSpeaker("af_bella", 2, "Kokoro · Bella"),
              NeuralSpeaker("am_michael", 16, "Kokoro · Michael"),
              NeuralSpeaker("am_fenrir", 14, "Kokoro · Fenrir"),
          ),
  );

  fun voiceId(speaker: NeuralSpeaker) = "$PREFIX$id:${speaker.key}"

  fun isShipped(assets: AssetManager): Boolean =
      runCatching { assets.list("$ROOT/$dir")?.contains(modelFile) == true }.getOrDefault(false)

  /** Model files are read from the assets; espeak-ng-data must be a real folder (`dataDir`). */
  fun config(dataDir: String): OfflineTtsConfig {
    val base = "$ROOT/$dir"
    val model =
        when (this) {
          PIPER ->
              OfflineTtsModelConfig(
                  vits =
                      OfflineTtsVitsModelConfig(
                          model = "$base/$modelFile",
                          tokens = "$base/tokens.txt",
                          dataDir = dataDir,
                      ))
          KOKORO ->
              OfflineTtsModelConfig(
                  kokoro =
                      OfflineTtsKokoroModelConfig(
                          model = "$base/$modelFile",
                          voices = "$base/voices.bin",
                          tokens = "$base/tokens.txt",
                          lexicon = "$base/lexicon-us-en.txt",
                          dataDir = dataDir,
                          lang = "en-us",
                      ))
        }
    // 2 threads: 4 are slower on a Pixel 8 Pro (M6 step 2)
    model.numThreads = 2
    model.provider = "cpu"
    return OfflineTtsConfig(model = model, maxNumSentences = 1)
  }

  companion object {
    const val PREFIX = "neural:"
    const val ROOT = "tts"

    fun isNeural(voiceId: String?) = voiceId?.startsWith(PREFIX) == true

    /** `neural:kokoro:af_heart` → the model and its speaker; `null` for an unknown id. */
    fun parse(voiceId: String?): Pair<NeuralModel, NeuralSpeaker>? {
      val parts = voiceId?.removePrefix(PREFIX)?.split(":") ?: return null
      val model = entries.firstOrNull { it.id == parts.getOrNull(0) } ?: return null
      val speaker = model.speakers.firstOrNull { it.key == parts.getOrNull(1) } ?: return null
      return model to speaker
    }
  }
}
