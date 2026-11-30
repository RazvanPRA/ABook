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
 * The neural voices (Piper, Kokoro) behind the same events as the system voice. State lives on its
 * own thread; synthesis runs on `SynthQueue`'s. `start` is reported when the audio starts, with how
 * long the sentence waited for its synthesis.
 */
class NeuralEngine(context: Context, private val listener: SpeechListener) : Speaker {
  private class Pending(val utterance: Utterance, val key: SynthKey, val askedAt: Long)

  private val thread = HandlerThread("abook-neural").apply { start() }
  private val handler = Handler(thread.looper)
  private val player = PcmPlayer(handler)
  private val queue = SynthQueue(context) { key, result -> handler.post { onSynth(key, result) } }
  private var current: Pending? = null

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
      current = Pending(utterance, key, SystemClock.elapsedRealtime())
      val ready = queue.peek(key)
      queue.want(key)
      if (ready != null) play(ready)
    }
  }

  /** Replaces the sentences synthesized ahead; an unknown or system voice clears them. */
  fun prefetch(voiceId: String?, texts: List<String>) {
    handler.post {
      val voice = NeuralModel.parse(voiceId)
      queue.setWindow(
          if (voice == null) emptyList()
          else texts.map { SynthKey(voice.first, voice.second, it) })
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
      thread.quitSafely()
    }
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
