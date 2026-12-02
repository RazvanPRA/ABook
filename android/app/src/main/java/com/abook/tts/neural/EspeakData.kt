package com.abook.tts.neural

import android.content.Context
import java.io.File

/**
 * sherpa-onnx reads espeak-ng-data only from a real folder, so the shipped copy
 * (`assets/tts/espeak-ng-data`, shared by both models) is copied to `files/tts/` once per install
 * of the app. Called before a model loads, on either synthesis thread (one copies, the other waits).
 */
object EspeakData {
  private const val ASSET_DIR = "${NeuralModel.ROOT}/espeak-ng-data"
  private const val MARKER = ".copied"

  /** Where the copy lives, whether or not it was made yet. */
  fun target(context: Context) = File(context.filesDir, ASSET_DIR)

  @Synchronized
  fun folder(context: Context): File {
    StaleTtsFiles.remove(context)
    val target = target(context)
    val version = installedAt(context)
    val marker = File(target, MARKER)
    if (marker.exists() && marker.readText() == version) return target
    target.deleteRecursively()
    copy(context, ASSET_DIR, target)
    marker.writeText(version)
    return target
  }

  /** Changes with every install or update, when the shipped data may have changed. */
  private fun installedAt(context: Context): String =
      context.packageManager.getPackageInfo(context.packageName, 0).lastUpdateTime.toString()

  private fun copy(context: Context, asset: String, target: File) {
    val children = context.assets.list(asset).orEmpty()
    if (children.isEmpty()) {
      target.parentFile?.mkdirs()
      context.assets.open(asset).use { input -> target.outputStream().use(input::copyTo) }
      return
    }
    target.mkdirs()
    children.forEach { copy(context, "$asset/$it", File(target, it)) }
  }
}
