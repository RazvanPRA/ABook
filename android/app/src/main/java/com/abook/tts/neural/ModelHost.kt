package com.abook.tts.neural

import android.content.Context
import android.util.Log
import com.k2fsa.sherpa.onnx.OfflineTts

/**
 * The loaded model: one at a time, loaded on first use (M6 decision 14) and replaced when another
 * model is asked for. Only the synthesis thread calls it.
 */
class ModelHost(private val context: Context) {
  private var loaded: Pair<NeuralModel, OfflineTts>? = null

  /** Throws when the model's files are missing or don't load. */
  fun obtain(model: NeuralModel): OfflineTts {
    loaded?.let { (current, tts) -> if (current == model) return tts }
    release()
    check(model.isShipped(context.assets)) { "${model.dir} is not in the assets" }
    val began = System.currentTimeMillis()
    val dataDir = EspeakData.folder(context).path
    val tts = OfflineTts(context.assets, model.config(dataDir))
    Log.i(TAG, "loaded ${model.id} in ${System.currentTimeMillis() - began} ms")
    loaded = model to tts
    return tts
  }

  fun release() {
    loaded?.second?.release()
    loaded = null
  }

  private companion object {
    const val TAG = "AbookNeural"
  }
}
