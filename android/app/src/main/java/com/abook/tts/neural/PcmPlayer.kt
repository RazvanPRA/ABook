package com.abook.tts.neural

import android.media.AudioFormat
import android.media.AudioTrack
import android.media.PlaybackParams
import android.os.Handler
import com.abook.tts.SpeechEngine

/**
 * Plays one sentence at a time: a static `AudioTrack` per sentence, speed and pitch applied here
 * (`PlaybackParams`, decision 4), done when the playback head reaches the end. Its methods and
 * `onDone` run on `handler`'s thread.
 */
class PcmPlayer(private val handler: Handler) {
  private var track: AudioTrack? = null
  /** Raised by every `play` and `stop`: a late marker or watchdog of an older sentence is ignored. */
  private var plays = 0

  val isPlaying: Boolean
    get() = track?.playState == AudioTrack.PLAYSTATE_PLAYING

  /** `false` when the track can't be built (the sentence then fails). */
  fun play(pcm: Pcm, rate: Float, pitch: Float, onDone: () -> Unit): Boolean {
    stop()
    val play = plays
    val built = runCatching { build(pcm, rate, pitch) }.getOrNull() ?: return false
    track = built
    val frames = pcm.samples.size
    var finished = false
    val finish = {
      if (!finished && play == plays) {
        finished = true
        release()
        onDone()
      }
    }
    built.setPlaybackPositionUpdateListener(
        object : AudioTrack.OnPlaybackPositionUpdateListener {
          override fun onMarkerReached(track: AudioTrack) = finish()

          override fun onPeriodicNotification(track: AudioTrack) = Unit
        },
        handler,
    )
    built.setNotificationMarkerPosition((frames - 1).coerceAtLeast(1))
    built.play()
    watch(built, frames, rate, play, finish)
    return true
  }

  fun stop() {
    plays += 1
    release()
  }

  /** Some devices skip a marker at the very end; the head position is checked as well. */
  private fun watch(built: AudioTrack, frames: Int, rate: Float, play: Int, finish: () -> Unit) {
    val expectedMs = frames * 1000L / built.sampleRate / rate.coerceAtLeast(0.1f)
    val check =
        object : Runnable {
          override fun run() {
            if (play != plays) return
            val head = runCatching { built.playbackHeadPosition }.getOrDefault(frames)
            if (head >= frames - 1) finish() else handler.postDelayed(this, CHECK_MS)
          }
        }
    handler.postDelayed(check, expectedMs.toLong() + CHECK_MS)
  }

  private fun release() {
    track?.run {
      setPlaybackPositionUpdateListener(null)
      runCatching { stop() }
      release()
    }
    track = null
  }

  private fun build(pcm: Pcm, rate: Float, pitch: Float): AudioTrack {
    val built =
        AudioTrack.Builder()
            .setAudioAttributes(SpeechEngine.SPEECH_AUDIO)
            .setAudioFormat(
                AudioFormat.Builder()
                    .setEncoding(AudioFormat.ENCODING_PCM_FLOAT)
                    .setSampleRate(pcm.sampleRate)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                    .build())
            .setTransferMode(AudioTrack.MODE_STATIC)
            .setBufferSizeInBytes(pcm.samples.size * Float.SIZE_BYTES)
            .build()
    built.write(pcm.samples, 0, pcm.samples.size, AudioTrack.WRITE_BLOCKING)
    built.playbackParams = PlaybackParams().setSpeed(rate).setPitch(pitch)
    return built
  }

  private companion object {
    const val CHECK_MS = 250L
  }
}
