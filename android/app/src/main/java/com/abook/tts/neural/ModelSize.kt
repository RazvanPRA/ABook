package com.abook.tts.neural

import android.content.Context
import android.content.res.AssetManager
import java.io.File

/**
 * Bytes the neural voices take (M7 step 3): everything shipped under `assets/tts/` (both models
 * and espeak-ng-data), plus the espeak-ng-data copy in `files/tts/` (`EspeakData`). The assets
 * can't change within an install, so they are counted once.
 */
object ModelSize {
  @Volatile private var shipped = -1L

  fun bytes(context: Context): Long {
    if (shipped < 0) shipped = assetBytes(context.assets, NeuralModel.ROOT)
    val copied = File(context.filesDir, NeuralModel.ROOT)
    return shipped + copied.walkTopDown().filter { it.isFile }.sumOf { it.length() }
  }

  /** A folder's files, recursively; `available()` gives an asset's full length, compressed or not. */
  private fun assetBytes(assets: AssetManager, path: String): Long {
    val children = runCatching { assets.list(path) }.getOrNull().orEmpty()
    if (children.isEmpty()) {
      return runCatching { assets.open(path).use { it.available().toLong() } }.getOrDefault(0L)
    }
    return children.sumOf { assetBytes(assets, "$path/$it") }
  }
}
