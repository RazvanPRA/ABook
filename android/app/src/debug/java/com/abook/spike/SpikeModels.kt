package com.abook.spike

import com.k2fsa.sherpa.onnx.OfflineTtsConfig
import com.k2fsa.sherpa.onnx.OfflineTtsKokoroModelConfig
import com.k2fsa.sherpa.onnx.OfflineTtsModelConfig
import com.k2fsa.sherpa.onnx.OfflineTtsVitsModelConfig
import java.io.File

/**
 * M6 step 2 spike, debug only: the models `npm run tts:model -- --push` copied into `files/tts/`.
 * Kokoro has `voices.bin`; anything else with one `.onnx` is a Piper (VITS) model.
 */
object SpikeModels {
  fun root(filesDir: File) = File(filesDir, "tts")

  fun list(filesDir: File): List<String> =
      root(filesDir).listFiles { file -> file.isDirectory }?.map { it.name }?.sorted().orEmpty()

  fun config(dir: File, numThreads: Int): OfflineTtsConfig {
    val espeak = File(dir, "espeak-ng-data").path
    val tokens = File(dir, "tokens.txt").path
    val model =
        if (File(dir, "voices.bin").exists()) {
          val lexicon = File(dir, "lexicon-us-en.txt")
          OfflineTtsModelConfig(
              kokoro =
                  OfflineTtsKokoroModelConfig(
                      model = File(dir, "model.int8.onnx").path,
                      voices = File(dir, "voices.bin").path,
                      tokens = tokens,
                      dataDir = espeak,
                      lexicon = if (lexicon.exists()) lexicon.path else "",
                      lang = if (lexicon.exists()) "en-us" else "",
                  ))
        } else {
          val onnx =
              dir.listFiles { file -> file.extension == "onnx" }?.firstOrNull()
                  ?: error("No .onnx model in ${dir.name}")
          OfflineTtsModelConfig(
              vits = OfflineTtsVitsModelConfig(model = onnx.path, tokens = tokens, dataDir = espeak))
        }
    model.numThreads = numThreads
    model.provider = "cpu"
    return OfflineTtsConfig(model = model, maxNumSentences = 1)
  }
}
