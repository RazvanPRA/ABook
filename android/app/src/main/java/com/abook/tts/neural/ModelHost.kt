package com.abook.tts.neural

import android.content.Context
import android.util.Log
import com.k2fsa.sherpa.onnx.OfflineTts

/**
 * The loaded models, each loaded on first use (M6 decision 14). Piper and Kokoro may both stay
 * loaded: Piper reads live while Kokoro is prepared (step 10). A model is used by one thread at a
 * time: `use` holds its lock while loading and synthesizing.
 */
class ModelHost(private val context: Context) {
  private val loaded = HashMap<NeuralModel, OfflineTts>()
  private val locks = NeuralModel.entries.associateWith { Any() }

  /** Runs `block` with `model` loaded; throws when the model's files are missing or don't load. */
  fun <T> use(model: NeuralModel, block: (OfflineTts) -> T): T =
      synchronized(lockOf(model)) { block(obtain(model)) }

  private fun obtain(model: NeuralModel): OfflineTts {
    synchronized(loaded) { loaded[model] }?.let { return it }
    check(model.isShipped(context.assets)) { "${model.dir} is not in the assets" }
    val began = System.currentTimeMillis()
    val dataDir = EspeakData.folder(context).path
    val tts = OfflineTts(context.assets, model.config(dataDir))
    Log.i(TAG, "loaded ${model.id} in ${System.currentTimeMillis() - began} ms")
    synchronized(loaded) { loaded[model] = tts }
    return tts
  }

  /** Frees every model, each once no thread uses it. */
  fun release() = NeuralModel.entries.forEach { release(it) }

  /** Frees `model` once no thread uses it; nothing if it isn't loaded. */
  fun release(model: NeuralModel) {
    synchronized(lockOf(model)) {
      synchronized(loaded) { loaded.remove(model) }
          ?.let {
            it.release()
            Log.i(TAG, "released ${model.id}")
          }
    }
  }

  private fun lockOf(model: NeuralModel) = locks.getValue(model)

  private companion object {
    const val TAG = "AbookNeural"
  }
}
