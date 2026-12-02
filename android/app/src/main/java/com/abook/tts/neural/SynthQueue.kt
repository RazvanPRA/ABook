// arch-exception: one lock guards the live and preparing queues, the jobs and the model release timers; splitting them would spread that lock across files (M6 step 11)
package com.abook.tts.neural

import android.content.Context
import android.os.SystemClock
import android.util.Log
import com.abook.tts.SpeechError
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.ScheduledThreadPoolExecutor
import java.util.concurrent.TimeUnit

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
    /** The whole book, prepared only while allowed; otherwise what the play needs next. */
    val whole: Boolean = false,
    /** A kept book (M9): the whole book is also prepared on battery, above the threshold. */
    val keep: Boolean = false,
) {
  private val keySet by lazy { keys.toHashSet() }

  /** The session sends a new job at each sentence: a sentence still in it keeps being prepared. */
  fun continues(other: PrepareJob?, key: SynthKey) =
      other != null && other.bookId == bookId && other.voiceId == voiceId && key in other.keySet
}

/**
 * Two synthesis threads (M6 step 10). The live one takes the `wanted` sentence (the one waiting to
 * be spoken), then the prefetch window in order. The preparing one takes the play's preparation
 * job, then (only while allowed: charging, or a kept book on battery) the whole book's, so Piper
 * reads live while Kokoro is prepared. Live results are kept while their sentence is wanted or in the window, so a restarted sentence
 * plays at once; a sentence that leaves both is stopped and dropped. Prepared sentences go to
 * `cache`; live work with the same model stops a preparation midway. A preparing thread idle for a
 * minute frees the models prepared ahead; live models are freed only by `releaseIdleLive`, two
 * minutes after their last use.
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

  /** One thread each; both can also wait to free their models (`releaseIdleLive`, `…Prepared`). */
  private val liveExecutor = singleThread("abook-neural-live")
  private val prepareExecutor = singleThread("abook-neural-prepare")
  private val host = ModelHost(context)
  private val lock = Any()
  /** Frees the models prepared ahead once the preparing thread stays idle; `null`: none waiting. */
  private var idleRelease: ScheduledFuture<*>? = null
  /** Frees the live models Kokoro no longer needs, once they stay unused; `null`: none waiting. */
  private var liveRelease: ScheduledFuture<*>? = null
  /** When a live sentence was last asked for or synthesized (`elapsedRealtime`). */
  private var liveUsedAt = 0L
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
  private var wholeAllowed = false
  private var runningLive: Task.Live? = null
  private var runningPrepare: Task.Prepare? = null
  /** Synthesis time over audio length of the prepared sentences, averaged; 0 before the first. */
  @Volatile var rtf = 0.0
    private set

  /** The finished audio of `key`, if any; it stays until `key` is neither wanted nor in the window. */
  fun peek(key: SynthKey): Pcm? = synchronized(lock) { ready[key] }

  /** `null`: nothing waits to be spoken. */
  fun want(key: SynthKey?) {
    synchronized(lock) {
      wanted = key
      if (key?.model?.live == true) liveUsedAt = SystemClock.elapsedRealtime()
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

  /** The limit changed: books that were full may be prepared again. */
  fun capChanged() {
    synchronized(lock) { full.clear() }
    pump()
  }

  /** The whole book is prepared only while this is true (`BookPreparation.working`). */
  fun setWholeAllowed(on: Boolean) {
    synchronized(lock) { wholeAllowed = on }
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

  /** Loads `model` on the thread that uses it, after its current sentence; a failure shows when it is used. */
  fun warmUp(model: NeuralModel) {
    (if (model.live) liveExecutor else prepareExecutor).execute {
      runCatching { host.use(model) {} }
    }
    // A warmed-up model prepared ahead gets the full idle time before it may be freed
    if (!model.live) synchronized(lock) { scheduleIdleRelease(restart = true) }
  }

  /**
   * The chosen voice prepared ahead (Kokoro) speaks: live models (Piper, ~0.8 GB) that stay unused
   * for `LIVE_RELEASE_MS` are freed, and load again when asked (M6 step 10). Not at once, so a voice
   * changed soon after, which Piper bridges, doesn't wait for Piper to load again (~1.5 s).
   */
  fun releaseIdleLive() {
    synchronized(lock) {
      if (liveRelease != null) return
      liveRelease =
          try {
            liveExecutor.schedule(::releaseUnusedLive, LIVE_RELEASE_MS, TimeUnit.MILLISECONDS)
          } catch (_: RejectedExecutionException) {
            null // shut down: the models are freed by `shutdown`
          }
    }
  }

  private fun releaseUnusedLive() {
    val used =
        synchronized(lock) {
          liveRelease = null
          val recent = SystemClock.elapsedRealtime() - liveUsedAt < LIVE_RELEASE_MS
          // Used lately: the next Kokoro sentence asks again
          if (recent) return
          (listOfNotNull(wanted) + window).map { it.model }.toSet()
        }
    NeuralModel.entries.filter { it.live && it !in used }.forEach { host.release(it) }
  }

  /**
   * The preparing thread stayed idle for `IDLE_RELEASE_MS`: the models prepared ahead (Kokoro, ~1 GB
   * and growing with long sentences) are freed, e.g. while Piper reads alone or the whole book waits
   * for the charger (M6 step 10). They load again with the next preparation (~4.5 s).
   */
  private fun releaseIdlePrepared() {
    val idle =
        synchronized(lock) {
          idleRelease = null
          runningPrepare == null && nextPrepare() == null
        }
    if (idle) NeuralModel.entries.filter { !it.live }.forEach { host.release(it) }
  }

  /** Called under `lock`. `restart`: wait the full time again even if a release already waits. */
  private fun scheduleIdleRelease(restart: Boolean) {
    if (idleRelease != null && !restart) return
    idleRelease?.cancel(false)
    idleRelease =
        try {
          prepareExecutor.schedule(::releaseIdlePrepared, IDLE_RELEASE_MS, TimeUnit.MILLISECONDS)
        } catch (_: RejectedExecutionException) {
          null // shut down: the models are freed by `shutdown`
        }
  }

  /** Runs on the preparing thread after the current sentence, so no write races a removal. */
  fun afterCurrent(block: () -> Unit) = prepareExecutor.execute(block)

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
    prepareExecutor.execute { host.release() }
  }

  fun shutdown() {
    releaseModel()
    liveExecutor.shutdown()
    prepareExecutor.shutdown()
  }

  private fun isNeeded(key: SynthKey) = key == wanted || key in window

  private fun evict() {
    ready.keys.retainAll(::isNeeded)
    failed.retainAll(::isNeeded)
  }

  private fun nextLive(): SynthKey? =
      listOfNotNull(wanted).plus(window).firstOrNull { it !in ready && it !in failed }

  /** Live work with `model` is waiting: a preparation with it gives way. */
  private fun liveNeeds(model: NeuralModel) = nextLive()?.model == model

  private fun nextPrepare(): Task.Prepare? =
      listOfNotNull(job, bookJob.takeIf { wholeAllowed })
        .firstNotNullOfOrNull { current ->
          if (current.bookId in full) return@firstNotNullOfOrNull null
          if (current.keys.firstOrNull()?.model?.let(::liveNeeds) == true) {
            return@firstNotNullOfOrNull null
          }
          val skippedHere = skippedOf(current)
          current.keys
              .firstOrNull { it !in skippedHere && cache.lengthMs(current.bookId, it) == null }
              ?.let { Task.Prepare(current, it) }
        }

  /** Starts the next task of each idle thread. */
  private fun pump() {
    val (live, prepare) =
        synchronized(lock) {
          val live =
              if (runningLive != null) null
              else nextLive()?.let { Task.Live(it) }?.also { runningLive = it }
          val prepare =
              if (runningPrepare != null) null else nextPrepare()?.also { runningPrepare = it }
          if (prepare != null) {
            idleRelease?.cancel(false)
            idleRelease = null
          } else if (runningPrepare == null) {
            scheduleIdleRelease(restart = false)
          }
          live to prepare
        }
    live?.let {
      liveExecutor.execute {
        runLive(it.key)
        pump()
      }
    }
    prepare?.let {
      prepareExecutor.execute {
        runPrepare(it.job, it.key)
        pump()
      }
    }
  }

  private fun runLive(key: SynthKey) {
    val result = synthesize(key, SynthCallback { synchronized(lock) { isNeeded(key) } })
    val forWanted =
        synchronized(lock) {
          runningLive = null
          if (key.model.live) liveUsedAt = SystemClock.elapsedRealtime()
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
    if (!cache.makeRoom(prepareJob.bookId, cache.capBytes)) {
      val current =
          synchronized(lock) {
            full.add(prepareJob.bookId)
            runningPrepare = null
            slotOf(prepareJob)
          }
      current?.let(prepared)
      return
    }
    val stillWanted = {
      synchronized(lock) { prepareJob.continues(slotOf(prepareJob), key) && !liveNeeds(key.model) }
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
          runningPrepare = null
          slotOf(prepareJob)
        }
    if (whole && current != null) prepared(current)
  }

  /** A callback that said stop leaves partial audio, which the caller throws away. */
  private fun synthesize(key: SynthKey, callback: SynthCallback): SynthResult {
    var loaded = false
    return try {
      host.use(key.model) { tts ->
        loaded = true
        val began = SystemClock.elapsedRealtime()
        val audio = tts.generateWithCallback(key.text, key.speaker.sid, 1.0f, callback)
        val synthMs = SystemClock.elapsedRealtime() - began
        if (audio.sampleRate > 0 && audio.samples.isNotEmpty()) {
          SynthResult.Ready(Pcm(audio.samples, audio.sampleRate), synthMs)
        } else {
          SynthResult.Failed(SpeechError.SYNTHESIS)
        }
      }
    } catch (error: Throwable) {
      if (loaded) {
        Log.e(TAG, "synthesis failed", error)
        SynthResult.Failed(SpeechError.SYNTHESIS)
      } else {
        Log.e(TAG, "model ${key.model.id} failed to load", error)
        SynthResult.Failed(SpeechError.MODEL)
      }
    }
  }

  private companion object {
    const val TAG = "AbookNeural"
    /** How much the last prepared sentence moves the average. */
    const val RTF_WEIGHT = 0.2
    /** How long the preparing thread stays idle before the models prepared ahead are freed. */
    const val IDLE_RELEASE_MS = 60_000L
    /** How long a live model stays unused, while Kokoro speaks, before it is freed. */
    const val LIVE_RELEASE_MS = 120_000L

    fun singleThread(name: String) =
        ScheduledThreadPoolExecutor(1) { Thread(it, name) }.apply {
          executeExistingDelayedTasksAfterShutdownPolicy = false
        }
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
