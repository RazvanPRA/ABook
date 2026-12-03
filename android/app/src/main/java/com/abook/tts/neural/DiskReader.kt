package com.abook.tts.neural

import android.os.Handler
import java.util.concurrent.Executors

/**
 * Reads prepared sentences off disk on its own thread, so neither the voice's thread nor synthesis
 * waits for it: decoding takes ~0.4 s on a Pixel 8 Pro, mostly the codec starting. The prefetch
 * window of a book is decoded ahead, like Piper synthesizes ahead. Called on `handler`'s thread,
 * and answers there.
 */
class DiskReader(private val cache: AudioCache, private val handler: Handler) {
  private val executor = Executors.newSingleThreadExecutor { Thread(it, "abook-neural-disk") }
  private var book: String? = null
  private var window: List<SynthKey> = emptyList()
  private val decoded = HashMap<SynthKey, Pcm>()
  private val reading = HashSet<SynthKey>()

  fun isOnDisk(bookId: String?, key: SynthKey) =
      bookId != null && cache.lengthMs(bookId, key) != null

  /** The decoded audio of a window sentence, if it is ready. */
  fun peek(bookId: String?, key: SynthKey): Pcm? = if (bookId == book) decoded[key] else null

  /** Replaces the sentences decoded ahead; the others are dropped. */
  fun setWindow(bookId: String?, keys: List<SynthKey>) {
    if (bookId != book) decoded.clear()
    book = bookId
    window = if (bookId == null) emptyList() else keys
    decoded.keys.retainAll(window.toSet())
    window.filter { it !in decoded && it !in reading && isOnDisk(bookId, it) }.forEach { key ->
      reading.add(key)
      read(bookId ?: return, key) { pcm ->
        reading.remove(key)
        if (pcm != null && book == bookId && key in window) decoded[key] = pcm
      }
    }
  }

  /** Decodes one sentence now; `done` gets `null` when it can't be read. */
  fun read(bookId: String, key: SynthKey, done: (Pcm?) -> Unit) {
    executor.execute {
      val pcm = cache.load(bookId, key)
      handler.post { done(pcm) }
    }
  }

  fun shutdown() {
    decoded.clear()
    executor.shutdown()
  }
}
