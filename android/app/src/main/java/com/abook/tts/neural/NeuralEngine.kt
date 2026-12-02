// arch-exception: the engine thread owns playback, disk reads and progress for one utterance at a time; the parts already live in SynthQueue, DiskReader, BookPreparation and PcmPlayer (M6 step 11)
package com.abook.tts.neural

import android.content.Context
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import com.abook.tts.Speaker
import com.abook.tts.SpeechError
import com.abook.tts.SpeechListener
import com.abook.tts.Utterance

/**
 * How far a book's preparation is: `ready` sentences on disk in a row from the first, or for the
 * whole book, on disk at all.
 */
class PrepareProgress(
    val bookId: String,
    val voiceId: String,
    val ready: Int,
    val readyMs: Long,
    val total: Int,
    val rtf: Double,
    /** Why the first sentence not ready couldn't be prepared; `null` while it may still be. */
    val error: SpeechError?,
    val whole: Boolean,
    /** The whole book is being prepared now (charging, or kept on battery). */
    val working: Boolean,
    /** The whole book is kept but waits: low battery, not charging (M9). */
    val lowBattery: Boolean,
    /** Sentences on disk in a row from the first, and their audio (the same as `ready` for a play). */
    val inRow: Int,
    val inRowMs: Long,
    /** The whole book's job is over: every sentence is on disk or couldn't be prepared (M9). */
    val finished: Boolean = false,
)

/** What the voices keep on the device, in bytes (`getStorageInfo`). */
class StorageSizes(val audioBytes: Long, val audioCapBytes: Long, val modelBytes: Long)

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

  private val appContext = context.applicationContext
  private val thread = HandlerThread("abook-neural").apply { start() }
  private val handler = Handler(thread.looper)
  private val player = PcmPlayer(handler)
  private val cache = AudioCache(context)
  private val queue =
      SynthQueue(
          context,
          cache,
          deliver = { key, result -> handler.post { onSynth(key, result) } },
          prepared = { job -> reportProgress(job) },
      )
  private val books = BookPreparation(context, queue) { job -> reportProgress(job) }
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
      if (!key.model.live) queue.releaseIdleLive()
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
  fun prepare(
      bookId: String,
      voiceId: String?,
      texts: List<String>,
      notice: PrepareNotice?,
      keep: Boolean,
  ) {
    handler.post {
      val voice = NeuralModel.parse(voiceId)
      val whole = notice != null
      val job =
          if (voice == null || voiceId == null) null
          else
              PrepareJob(
                  bookId,
                  voiceId,
                  texts.map { SynthKey(voice.first, voice.second, it) },
                  whole,
                  keep = whole && keep,
              )
      if (whole) {
        books.start(job, notice)
      } else {
        queue.prepare(job, whole = false)
        job?.let { onPrepare(progressOf(it)) }
      }
    }
  }

  /**
   * What of `texts` is on disk for the voice, without preparing anything (M9): the whole book's
   * counts, never `working`; `finished` when every sentence is there. `null` for a voice that isn't
   * neural. Reads the folder's index the first time: call it off the main thread.
   */
  fun preparedProgress(bookId: String, voiceId: String, texts: List<String>): PrepareProgress? {
    val (model, speaker) = NeuralModel.parse(voiceId) ?: return null
    val job = PrepareJob(bookId, voiceId, texts.map { SynthKey(model, speaker, it) }, whole = true)
    val found = progressOf(job)
    return PrepareProgress(
        bookId,
        voiceId,
        found.ready,
        found.readyMs,
        found.total,
        found.rtf,
        error = null,
        whole = true,
        working = false,
        lowBattery = false,
        inRow = found.inRow,
        inRowMs = found.inRowMs,
        finished = found.ready >= found.total,
    )
  }

  /** Loads the voice's model on the synthesis thread, when it is free; nothing for other voices. */
  fun warmUp(voiceId: String) {
    NeuralModel.parse(voiceId)?.let { (model, _) -> queue.warmUp(model) }
  }

  /** Stops preparing the whole book. */
  fun cancelWholeBook() {
    handler.post { books.start(null, null) }
  }

  /** Removes everything prepared for the book; `done` once it is gone. */
  fun removePrepared(bookId: String, done: () -> Unit) {
    handler.post { if (books.isPreparing(bookId)) books.start(null, null) }
    queue.afterCurrent {
      cache.removeBook(bookId)
      done()
    }
  }

  /** The books whose prepared audio is never removed to make room (M9 decision 3). */
  fun setKeptBooks(bookIds: List<String>) {
    cache.setKept(bookIds)
    queue.capChanged()
  }

  /** The limit for every book's prepared audio; a lower one removes the least recently played. */
  fun setPreparedCap(bytes: Long) {
    cache.capBytes = bytes
    queue.afterCurrent { cache.makeRoom(null, bytes) }
    queue.capChanged()
  }

  /**
   * Removes every book's prepared audio, once the sentence being prepared ends; `done` then. The
   * whole book stops; the play's job keeps going, and the player asks for it again (M7 decision 12).
   */
  fun removeAllPrepared(done: () -> Unit) {
    handler.post { books.start(null, null) }
    queue.afterCurrent {
      cache.removeAll()
      done()
    }
  }

  /** Removes the prepared audio of every book not in `bookIds`, once the current sentence is done. */
  fun keepPrepared(bookIds: List<String>) {
    queue.afterCurrent { cache.keepOnly(bookIds) }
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

  /** Bytes on disk (M7 step 3). Counts the audio folder on first use: call it off the main thread. */
  fun storageInfo() =
      StorageSizes(cache.bytesOnDisk(), cache.capBytes, ModelSize.bytes(appContext))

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
      books.shutdown()
      queue.shutdown()
      disk.shutdown()
      thread.quitSafely()
    }
  }

  private fun reportProgress(job: PrepareJob) {
    val hasWork = !job.whole || queue.hasWork(job)
    val progress = progressOf(job, finished = !hasWork)
    if (job.whole) handler.post { books.progressed(progress, hasWork) }
    onPrepare(progress)
  }

  private fun progressOf(job: PrepareJob, finished: Boolean = false): PrepareProgress {
    var ready = 0
    var readyMs = 0L
    var inRow = 0
    var inRowMs = 0L
    var firstMissing: SynthKey? = null
    for (key in job.keys) {
      val ms = cache.lengthMs(job.bookId, key)
      if (ms == null) {
        firstMissing = firstMissing ?: key
        // The play needs them in a row; the whole book counts them all
        if (!job.whole) break
      } else {
        ready += 1
        readyMs += ms
        if (firstMissing == null) {
          inRow += 1
          inRowMs += ms
        }
      }
    }
    val error = firstMissing?.let { queue.skippedError(job, it) }
    return PrepareProgress(
        job.bookId,
        job.voiceId,
        ready,
        readyMs,
        job.keys.size,
        queue.rtf,
        error,
        job.whole,
        job.whole && books.working,
        job.whole && books.lowBattery,
        inRow,
        inRowMs,
        finished,
    )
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
