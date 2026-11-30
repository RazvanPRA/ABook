package com.abook.tts.neural

import android.content.Context
import android.util.Log
import com.abook.tts.SpeechError
import java.util.concurrent.Executors

/** A sentence to synthesize with one voice. */
data class SynthKey(val model: NeuralModel, val speaker: NeuralSpeaker, val text: String)

/** Synthesized audio: mono float PCM at the model's rate, always at speed 1.0 (decision 4). */
class Pcm(val samples: FloatArray, val sampleRate: Int)

sealed interface SynthResult {
  class Ready(val pcm: Pcm) : SynthResult

  class Failed(val error: SpeechError) : SynthResult
}

/**
 * One synthesis thread. The `wanted` sentence (the one waiting to be spoken) goes first, then the
 * prefetch window in order. Results are kept while their sentence is wanted or in the window, so a
 * restarted sentence plays at once; a sentence that leaves both is stopped and dropped.
 */
class SynthQueue(context: Context, private val deliver: (SynthKey, SynthResult) -> Unit) {
  private val executor = Executors.newSingleThreadExecutor { Thread(it, "abook-neural-synth") }
  private val host = ModelHost(context)
  private val lock = Any()
  private var wanted: SynthKey? = null
  private var window: List<SynthKey> = emptyList()
  private val ready = HashMap<SynthKey, Pcm>()
  /** Failed sentences are not tried again until they are wanted again (the session retries once). */
  private val failed = HashSet<SynthKey>()
  private var running: SynthKey? = null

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

  /** Frees the model (low memory, or the module goes away); it loads again on the next request. */
  fun releaseModel() {
    synchronized(lock) {
      wanted = null
      window = emptyList()
      ready.clear()
      failed.clear()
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

  /** Starts the next sentence when the thread is idle. */
  private fun pump() {
    val next =
        synchronized(lock) {
          if (running != null) return
          val candidate = listOfNotNull(wanted).plus(window).firstOrNull { it !in ready && it !in failed }
          running = candidate
          candidate
        } ?: return
    executor.execute { run(next) }
  }

  private fun run(key: SynthKey) {
    val result = synthesize(key)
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
    pump()
  }

  private fun synthesize(key: SynthKey): SynthResult {
    val tts =
        try {
          host.obtain(key.model)
        } catch (error: Throwable) {
          Log.e(TAG, "model ${key.model.id} failed to load", error)
          return SynthResult.Failed(SpeechError.MODEL)
        }
    return try {
      val keepGoing = SynthCallback { synchronized(lock) { isNeeded(key) } }
      val audio = tts.generateWithCallback(key.text, key.speaker.sid, 1.0f, keepGoing)
      if (audio.sampleRate > 0 && audio.samples.isNotEmpty()) {
        SynthResult.Ready(Pcm(audio.samples, audio.sampleRate))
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
  }
}

/**
 * sherpa-onnx's JNI looks up `invoke([F)Ljava/lang/Integer;` on its callback, which a Kotlin 2
 * lambda (invokedynamic) doesn't have, so the process would abort (M6 step 2). Returning 0 stops
 * the synthesis of a sentence nobody needs any more. Kept by R8 (proguard-rules.pro).
 */
class SynthCallback(private val keepGoing: () -> Boolean) : (FloatArray) -> Int {
  override fun invoke(samples: FloatArray): Int = if (keepGoing()) 1 else 0
}
