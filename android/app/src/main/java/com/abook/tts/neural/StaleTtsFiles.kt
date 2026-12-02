package com.abook.tts.neural

import android.content.Context
import android.util.Log
import java.io.File

/**
 * Deletes everything in `files/tts/` except the espeak-ng-data copy (M8 decision 3), once per
 * install: the M6 spike copied the models there (about 245 MB on the test devices), and nothing
 * reads them since the models load straight from the APK. Started on a thread of its own when the
 * app starts, and called again by `EspeakData` before it copies, so it always runs first.
 */
object StaleTtsFiles {
  private const val PREFS = "abook-tts"
  private const val DONE = "staleFilesRemoved"
  private const val KEEP = "espeak-ng-data"
  private const val TAG = "AbookNeural"

  fun removeInBackground(context: Context) {
    val app = context.applicationContext
    Thread({ remove(app) }, "abook-tts-cleanup").start()
  }

  @Synchronized
  fun remove(context: Context) {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    if (prefs.getBoolean(DONE, false)) return
    val stale = File(context.filesDir, NeuralModel.ROOT).listFiles().orEmpty().filter { it.name != KEEP }
    val freed = stale.sumOf { bytesOf(it) }
    val failed = stale.count { !it.deleteRecursively() }
    if (stale.isNotEmpty()) Log.i(TAG, "removed ${stale.size - failed} stale files in tts/, $freed bytes")
    // A failed delete is retried at the next start
    if (failed == 0) prefs.edit().putBoolean(DONE, true).apply()
  }

  private fun bytesOf(file: File): Long = file.walkTopDown().filter { it.isFile }.sumOf { it.length() }
}
