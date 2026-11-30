package com.abook.tts.neural

import android.content.Context
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import com.abook.tts.Speaker
import com.abook.tts.SpeechError
import com.abook.tts.SpeechListener
import com.abook.tts.Utterance

/** How far a book's preparation is: `ready` sentences on disk in a row from the first. */
class PrepareProgress(
    val bookId: String,
    val voiceId: String,
    val ready: Int,
    val readyMs: Long,
    val total: Int,
    val rtf: Double,
    /** Why the first sentence not ready couldn't be prepared; `null` while it may still be. */
    val error: SpeechError?,
)

/**
 * The neural voices (Piper, Kokoro) behind the same events as the system voice. State lives on its
 * own thread; synthesis runs on `SynthQueue`'s. `start` is reported when the audio starts, with how
 * long the sentence waited for its synthesis. A sentence prepared on disk (step 7) plays from there.
 */
class NeuralEngine(
    context: Context,
    private val listener: SpeechListener,
    private val onPrepare: (PrepareProgress) -> Unit,
) : Speaker {
  private class Pending(val utterance: Utterance, val key: SynthKey, val askedAt: Long)

  private val thread = HandlerThread("abook-neural").apply { start() }
  private val handler = Handler(thread.looper)
  private val player = PcmPlayer(handler)
  private val cache = AudioCache(context)
  private val queue =
      SynthQueue(
          context,
          cache,
          deliver = { key, result -> handler.post { onSynth(key, result) } },
          prepared = { job -> onPrepare(progressOf(job)) },
      )
  private val disk = DiskReader(cache, handler)
  private var current: Pending? = null
  /** The book of the last sentence asked for, whose prepared audio may play. */
  private var book: String? = null

  override fun speak(utterance: Utterance) {
    handler.post {
      player.stop()
      val voice = NeuralModel.parse(utterance.voiceId)
      if (voice == null) {
        current = null
        queue.want(null)
        listener.onError(utterance.id, SpeechError.MODEL)
        return@post
      }
      val key = SynthKey(voice.first, voice.second, utterance.text)
      val pending = Pending(utterance, key, SystemClock.elapsedRealtime())
      current = pending
      book = utterance.bookId
      val decoded = disk.peek(book, key)
      val bookId = book
      when {
        decoded != null -> {
          queue.want(null)
          play(decoded)
        }
        bookId != null && disk.isOnDisk(bookId, key) -> {
          queue.want(null)
          disk.read(bookId, key) { pcm -> if (current === pending) playOrSynthesize(pcm, key) }
        }
        else -> synthesize(key)
      }
    }
  }

  /** A prepared sentence that can't be read is synthesized after all. */
  private fun playOrSynthesize(pcm: Pcm?, key: SynthKey) =
      if (pcm != null) play(pcm) else synthesize(key)

  private fun synthesize(key: SynthKey) {
    val ready = queue.peek(key)
    queue.want(key)
    if (ready != null) play(ready)
  }

  /**
   * Replaces the sentences made ready ahead: decoded off disk when prepared, otherwise synthesized
   * if the voice is read live (Piper). An unknown or system voice clears them.
   */
  fun prefetch(voiceId: String?, texts: List<String>) {
    handler.post {
      val voice = NeuralModel.parse(voiceId)
      val keys = voice?.let { (model, speaker) -> texts.map { SynthKey(model, speaker, it) } }
      val live = keys.orEmpty().filter { it.model.live && !disk.isOnDisk(book, it) }
      queue.setWindow(live)
      disk.setWindow(book, keys.orEmpty())
    }
  }

  /**
   * Replaces what is prepared to disk: `texts` of `bookId`, in reading order; an unknown or system
   * voice stops preparing. Reports at once, then after each sentence.
   */
  fun prepare(bookId: String, voiceId: String?, texts: List<String>) {
    handler.post {
      val voice = NeuralModel.parse(voiceId)
      if (voice == null || voiceId == null) {
        queue.prepare(null)
        return@post
      }
      val job = PrepareJob(bookId, voiceId, texts.map { SynthKey(voice.first, voice.second, it) })
      queue.prepare(job)
      onPrepare(progressOf(job))
    }
  }

  /** Removes everything prepared for the book; `done` once it is gone. */
  fun removePrepared(bookId: String, done: () -> Unit) {
    queue.afterCurrent {
      cache.removeBook(bookId)
      done()
    }
  }

  override fun stop(done: () -> Unit) {
    handler.post {
      current = null
      queue.want(null)
      player.stop()
      done()
    }
  }

  override fun isSpeaking(result: (Boolean) -> Unit) {
    handler.post { result(current != null) }
  }

  /** Low memory: the model goes, and loads again on the next sentence. */
  fun releaseModel() {
    handler.post {
      current = null
      player.stop()
      queue.releaseModel()
    }
  }

  override fun shutdown() {
    handler.post {
      current = null
      player.stop()
      queue.shutdown()
      disk.shutdown()
      thread.quitSafely()
    }
  }

  private fun progressOf(job: PrepareJob): PrepareProgress {
    var ready = 0
    var readyMs = 0L
    for (key in job.keys) {
      val ms = cache.lengthMs(job.bookId, key) ?: break
      ready += 1
      readyMs += ms
    }
    val error = job.keys.getOrNull(ready)?.let(queue::skippedError)
    return PrepareProgress(job.bookId, job.voiceId, ready, readyMs, job.keys.size, queue.rtf, error)
  }

  private fun onSynth(key: SynthKey, result: SynthResult) {
    val pending = current
    if (pending == null || pending.key != key || player.isPlaying) return
    when (result) {
      is SynthResult.Ready -> play(result.pcm)
      is SynthResult.Failed -> {
        current = null
        listener.onError(pending.utterance.id, result.error)
      }
    }
  }

  private fun play(pcm: Pcm) {
    val pending = current ?: return
    val utterance = pending.utterance
    val started =
        player.play(pcm, utterance.rate, utterance.pitch) {
          if (current === pending) {
            current = null
            listener.onDone(utterance.id)
          }
        }
    if (!started) {
      current = null
      listener.onError(utterance.id, SpeechError.SYNTHESIS)
      return
    }
    listener.onStart(utterance.id, SystemClock.elapsedRealtime() - pending.askedAt)
  }
}
