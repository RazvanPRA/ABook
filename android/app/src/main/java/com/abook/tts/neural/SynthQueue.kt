package com.abook.tts.neural

import android.content.Context
import android.os.SystemClock
import android.util.Log
import com.abook.tts.SpeechError
import java.util.concurrent.Executors

/** A sentence to synthesize with one voice. */
data class SynthKey(val model: NeuralModel, val speaker: NeuralSpeaker, val text: String)

/** Synthesized audio: mono float PCM at the model's rate, always at speed 1.0 (decision 4). */
class Pcm(val samples: FloatArray, val sampleRate: Int)

sealed interface SynthResult {
  /** `synthMs`: the synthesis alone, without loading the model. */
  class Ready(val pcm: Pcm, val synthMs: Long = 0) : SynthResult

  class Failed(val error: SpeechError) : SynthResult
}

/** Sentences of a book to have on disk, in reading order (M6 step 7). */
class PrepareJob(
    val bookId: String,
    val voiceId: String,
    val keys: List<SynthKey>,
    /** The whole book, prepared only while charging; otherwise what the play needs next. */
    val whole: Boolean = false,
) {
  private val keySet by lazy { keys.toHashSet() }

  /** The session sends a new job at each sentence: a sentence still in it keeps being prepared. */
  fun continues(other: PrepareJob?, key: SynthKey) =
      other != null && other.bookId == bookId && other.voiceId == voiceId && key in other.keySet
}

/**
 * One synthesis thread. The `wanted` sentence (the one waiting to be spoken) goes first, then the
 * prefetch window in order, then the play's preparation job, then (only while charging) the whole
 * book's. Live results are kept while their sentence is
 * wanted or in the window, so a restarted sentence plays at once; a sentence that leaves both is
 * stopped and dropped. Prepared sentences go to `cache`; live work stops a preparation midway.
 */
class SynthQueue(
    context: Context,
    private val cache: AudioCache,
    private val deliver: (SynthKey, SynthResult) -> Unit,
    /** After each prepared sentence, with the job current then. */
    private val prepared: (PrepareJob) -> Unit,
) {
  private sealed interface Task {
    class Live(val key: SynthKey) : Task

    class Prepare(val job: PrepareJob, val key: SynthKey) : Task
  }

  private val executor = Executors.newSingleThreadExecutor { Thread(it, "abook-neural-synth") }
  private val host = ModelHost(context)
  private val lock = Any()
  private var wanted: SynthKey? = null
  private var window: List<SynthKey> = emptyList()
  private val ready = HashMap<SynthKey, Pcm>()
  /** Failed sentences are not tried again until they are wanted again (the session retries once). */
  private val failed = HashSet<SynthKey>()
  private var job: PrepareJob? = null
  private var bookJob: PrepareJob? = null
  /** Sentences that couldn't be prepared, and why, per slot; skipped until another book or voice. */
  private val skipped = HashMap<SynthKey, SpeechError>()
  private val bookSkipped = HashMap<SynthKey, SpeechError>()
  /** Books that would go over the size cap even after eviction; asked again by the next job. */
  private val full = HashSet<String>()
  private var charging = false
  private var running: Task? = null
  /** Synthesis time over audio length of the prepared sentences, averaged; 0 before the first. */
  @Volatile var rtf = 0.0
    private set

  /** The finished audio of `key`, if any; it stays until `key` is neither wanted nor in the window. */
  fun peek(key: SynthKey): Pcm? = synchronized(lock) { ready[key] }

  /** `null`: nothing waits to be spoken. */
  fun want(key: SynthKey?) {
    synchronized(lock) {
      wanted = key
      key?.let(failed::remove)
      evict()
    }
    pump()
  }

  fun setWindow(keys: List<SynthKey>) {
    synchronized(lock) {
      window = keys
      evict()
    }
    pump()
  }

  /** Replaces the play's (or with `whole`, the whole book's) preparation job; `null` stops it. */
  fun prepare(next: PrepareJob?, whole: Boolean) {
    synchronized(lock) {
      val before = if (whole) bookJob else job
      // Sentences that failed stay skipped while the same book and voice are prepared
      if (before?.bookId != next?.bookId || before?.voiceId != next?.voiceId) {
        (if (whole) bookSkipped else skipped).clear()
      }
      if (whole) bookJob = next else job = next
      full.clear()
    }
    pump()
  }

  /** The whole book is prepared only while this is true. */
  fun setCharging(on: Boolean) {
    synchronized(lock) { charging = on }
    pump()
  }

  /** Why `key` couldn't be prepared in `job`'s slot, `null` if it wasn't tried or worked. */
  fun skippedError(job: PrepareJob, key: SynthKey): SpeechError? =
      synchronized(lock) {
        if (job.bookId in full) SpeechError.STORAGE else skippedOf(job)[key]
      }

  /** Some sentence of `job` may still be prepared. */
  fun hasWork(job: PrepareJob): Boolean =
      synchronized(lock) {
        slotOf(job) === job &&
            job.bookId !in full &&
            job.keys.any { it !in skippedOf(job) && cache.lengthMs(job.bookId, it) == null }
      }

  private fun skippedOf(job: PrepareJob) = if (job.whole) bookSkipped else skipped

  private fun slotOf(job: PrepareJob) = if (job.whole) bookJob else this.job

  /** Loads `model` after the current sentence; a failure shows when it is used. */
  fun warmUp(model: NeuralModel) = executor.execute { runCatching { host.obtain(model) } }

  /** Runs on the synthesis thread after the current sentence, so no write races a removal. */
  fun afterCurrent(block: () -> Unit) = executor.execute(block)

  /** Frees the model (low memory, or the module goes away); it loads again on the next request. */
  fun releaseModel() {
    synchronized(lock) {
      wanted = null
      window = emptyList()
      ready.clear()
      failed.clear()
      job = null
      bookJob = null
    }
    executor.execute { host.release() }
  }

  fun shutdown() {
    releaseModel()
    executor.shutdown()
  }

  private fun isNeeded(key: SynthKey) = key == wanted || key in window

  private fun evict() {
    ready.keys.retainAll(::isNeeded)
    failed.retainAll(::isNeeded)
  }

  private fun nextLive(): SynthKey? =
      listOfNotNull(wanted).plus(window).firstOrNull { it !in ready && it !in failed }

  private fun nextTask(): Task? {
    nextLive()?.let {
      return Task.Live(it)
    }
    return listOfNotNull(job, bookJob.takeIf { charging })
        .firstNotNullOfOrNull { current ->
          if (current.bookId in full) return@firstNotNullOfOrNull null
          val skippedHere = skippedOf(current)
          current.keys
              .firstOrNull { it !in skippedHere && cache.lengthMs(current.bookId, it) == null }
              ?.let { Task.Prepare(current, it) }
        }
  }

  /** Starts the next task when the thread is idle. */
  private fun pump() {
    val next =
        synchronized(lock) {
          if (running != null) return
          nextTask().also { running = it }
        } ?: return
    executor.execute {
      when (next) {
        is Task.Live -> runLive(next.key)
        is Task.Prepare -> runPrepare(next.job, next.key)
      }
      pump()
    }
  }

  private fun runLive(key: SynthKey) {
    val result = synthesize(key, SynthCallback { synchronized(lock) { isNeeded(key) } })
    val forWanted =
        synchronized(lock) {
          running = null
          when {
            !isNeeded(key) -> Unit
            result is SynthResult.Ready -> ready[key] = result.pcm
            else -> failed.add(key)
          }
          key == wanted
        }
    if (forWanted) deliver(key, result)
  }

  private fun runPrepare(prepareJob: PrepareJob, key: SynthKey) {
    if (!cache.makeRoom(prepareJob.bookId, AudioCache.CAP_BYTES)) {
      val current =
          synchronized(lock) {
            full.add(prepareJob.bookId)
            running = null
            slotOf(prepareJob)
          }
      current?.let(prepared)
      return
    }
    val stillWanted = {
      synchronized(lock) { prepareJob.continues(slotOf(prepareJob), key) && nextLive() == null }
    }
    val callback = SynthCallback(stillWanted)
    val result = synthesize(key, callback)
    val whole =
        !callback.stopped && synchronized(lock) { prepareJob.continues(slotOf(prepareJob), key) }
    if (whole && result is SynthResult.Ready) {
      val pcm = result.pcm
      val audioMs = pcm.samples.size * 1000.0 / pcm.sampleRate
      val ratio = result.synthMs / audioMs
      rtf = if (rtf == 0.0) ratio else rtf * (1 - RTF_WEIGHT) + ratio * RTF_WEIGHT
      if (!cache.store(prepareJob.bookId, key, pcm)) {
        synchronized(lock) { skippedOf(prepareJob)[key] = SpeechError.SYNTHESIS }
      }
    } else if (whole && result is SynthResult.Failed) {
      synchronized(lock) { skippedOf(prepareJob)[key] = result.error }
    }
    val current =
        synchronized(lock) {
          running = null
          slotOf(prepareJob)
        }
    if (whole && current != null) prepared(current)
  }

  /** A callback that said stop leaves partial audio, which the caller throws away. */
  private fun synthesize(key: SynthKey, callback: SynthCallback): SynthResult {
    val tts =
        try {
          host.obtain(key.model)
        } catch (error: Throwable) {
          Log.e(TAG, "model ${key.model.id} failed to load", error)
          return SynthResult.Failed(SpeechError.MODEL)
        }
    return try {
      val began = SystemClock.elapsedRealtime()
      val audio = tts.generateWithCallback(key.text, key.speaker.sid, 1.0f, callback)
      val synthMs = SystemClock.elapsedRealtime() - began
      if (audio.sampleRate > 0 && audio.samples.isNotEmpty()) {
        SynthResult.Ready(Pcm(audio.samples, audio.sampleRate), synthMs)
      } else {
        SynthResult.Failed(SpeechError.SYNTHESIS)
      }
    } catch (error: Throwable) {
      Log.e(TAG, "synthesis failed", error)
      SynthResult.Failed(SpeechError.SYNTHESIS)
    }
  }

  private companion object {
    const val TAG = "AbookNeural"
    /** How much the last prepared sentence moves the average. */
    const val RTF_WEIGHT = 0.2
  }
}

/**
 * sherpa-onnx's JNI looks up `invoke([F)Ljava/lang/Integer;` on its callback, which a Kotlin 2
 * lambda (invokedynamic) doesn't have, so the process would abort (M6 step 2). Returning 0 stops
 * the synthesis of a sentence nobody needs any more. Kept by R8 (proguard-rules.pro).
 */
class SynthCallback(private val keepGoing: () -> Boolean) : (FloatArray) -> Int {
  /** It said stop at least once: the audio is partial. */
  @Volatile
  var stopped = false
    private set

  override fun invoke(samples: FloatArray): Int {
    if (!keepGoing()) stopped = true
    return if (stopped) 0 else 1
  }
}
