package com.abook.tts.neural

import android.content.res.AssetManager
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import com.facebook.react.bridge.Arguments

/** The neural voices whose model ships in this build, in the shape of the spec's `NativeVoice`. */
object NeuralVoices {
  fun addTo(voices: WritableArray, assets: AssetManager) {
    NeuralModel.entries
        .filter { it.isShipped(assets) }
        .forEach { model ->
          model.speakers.forEachIndexed { index, speaker ->
            // The first speaker of a model ranks first within it
            voices.pushMap(toMap(model, speaker, model.quality - index))
          }
        }
  }

  private fun toMap(model: NeuralModel, speaker: NeuralSpeaker, quality: Int): WritableMap =
      Arguments.createMap().apply {
        putString("id", model.voiceId(speaker))
        putString("name", speaker.name)
        putString("language", "en-US")
        putDouble("quality", quality.toDouble())
        putBoolean("network", false)
        putBoolean("installed", true)
        putString("kind", "neural")
      }
}
