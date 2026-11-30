package com.abook.tts.neural

import android.content.Context
import android.util.Log
import java.io.File
import java.security.MessageDigest

/**
 * Prepared sentences of a book (M6 step 7): `files/audio/<bookId>/<model>-<speaker>/<sha1>_<ms>.m4a`,
 * one file per sentence, keyed by the text, not by speed or pitch (decision 4). The length is in
 * the name, so knowing what is ready needs no decoding. Thread-safe.
 */
class AudioCache(context: Context) {
  private val root = File(context.filesDir, "audio")
  /** Per voice folder: the text's hash → the sentence's length in ms; filled on first use. */
  private val lengths = HashMap<File, HashMap<String, Long>>()

  /** The length of `key`'s prepared audio, `null` when it isn't on disk. */
  @Synchronized
  fun lengthMs(bookId: String, key: SynthKey): Long? = index(folder(bookId, key))[hash(key.text)]

  /** The prepared audio of `key`, `null` when it is missing or can't be read (then removed). */
  fun load(bookId: String, key: SynthKey): Pcm? {
    val file = fileOf(bookId, key) ?: return null
    return try {
      val began = System.nanoTime()
      AacCodec.decode(file).also {
        touch(bookId)
        Log.d(TAG, "decoded ${it.samples.size} samples in ${(System.nanoTime() - began) / 1_000_000} ms")
      }
    } catch (error: Throwable) {
      Log.w(TAG, "unreadable ${file.name}", error)
      forget(file, key)
      null
    }
  }

  /** Stores `pcm` as `key`'s audio; `false` when it couldn't be written. */
  fun store(bookId: String, key: SynthKey, pcm: Pcm): Boolean {
    val folder = folder(bookId, key)
    val ms = pcm.samples.size * 1000L / pcm.sampleRate
    val name = "${hash(key.text)}_$ms"
    val partial = File(folder, "$name.part")
    return try {
      folder.mkdirs()
      AacCodec.encode(pcm, partial)
      check(partial.renameTo(File(folder, "$name$EXTENSION")))
      synchronized(this) { index(folder)[hash(key.text)] = ms }
      true
    } catch (error: Throwable) {
      Log.w(TAG, "couldn't store a sentence", error)
      partial.delete()
      false
    }
  }

  /** Everything prepared for the book, in every voice. */
  @Synchronized
  fun removeBook(bookId: String) {
    val book = File(root, safe(bookId))
    lengths.keys.removeAll { it.parentFile == book }
    book.deleteRecursively()
  }

  @Synchronized
  private fun fileOf(bookId: String, key: SynthKey): File? {
    val folder = folder(bookId, key)
    val ms = index(folder)[hash(key.text)] ?: return null
    return File(folder, "${hash(key.text)}_$ms$EXTENSION")
  }

  @Synchronized
  private fun forget(file: File, key: SynthKey) {
    file.delete()
    file.parentFile?.let { lengths[it]?.remove(hash(key.text)) }
  }

  /** Marks the book as just played, for least-recently-played eviction (7c). */
  private fun touch(bookId: String) {
    File(root, safe(bookId)).setLastModified(System.currentTimeMillis())
  }

  private fun folder(bookId: String, key: SynthKey) =
      File(File(root, safe(bookId)), "${key.model.id}-${key.speaker.key}")

  private fun index(folder: File): HashMap<String, Long> =
      lengths.getOrPut(folder) {
        val found = HashMap<String, Long>()
        folder.listFiles()?.forEach { file ->
          val name = file.name
          if (name.endsWith(EXTENSION)) {
            val parts = name.removeSuffix(EXTENSION).split('_')
            val ms = parts.getOrNull(1)?.toLongOrNull()
            if (parts.size == 2 && ms != null) found[parts[0]] = ms
          } else if (name.endsWith(".part")) {
            file.delete()
          }
        }
        found
      }

  private companion object {
    const val TAG = "AbookNeural"
    const val EXTENSION = ".m4a"

    fun safe(bookId: String) = bookId.replace(Regex("[^A-Za-z0-9_-]"), "_")

    fun hash(text: String): String =
        MessageDigest.getInstance("SHA-1").digest(text.toByteArray()).joinToString("") {
          "%02x".format(it)
        }
  }
}
