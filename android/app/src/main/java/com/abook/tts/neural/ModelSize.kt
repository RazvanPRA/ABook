package com.abook.tts.neural

import android.content.Context
import android.content.res.AssetManager

/**
 * Bytes the neural voices take (M7 step 3): everything shipped under `assets/tts/` (both models
 * and espeak-ng-data), plus the espeak-ng-data copy `EspeakData` makes in `files/tts/` (and nothing
 * else there: the M6 spike left model copies beside it on test devices, which `StaleTtsFiles`
 * removes since M8). The assets can't change within an install, so they are counted once.
 */
object ModelSize {
  @Volatile private var shipped = -1L

  fun bytes(context: Context): Long {
    if (shipped < 0) shipped = assetBytes(context.assets, NeuralModel.ROOT)
    val copied = EspeakData.target(context)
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
