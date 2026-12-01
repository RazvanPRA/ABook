package com.abook.tts.neural

import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMuxer
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * Prepared sentences on disk (M6 step 7): mono AAC-LC in an MP4 file, through the platform's own
 * codecs, offline. A 15 s sentence is about 90 KB instead of 1.4 MB of float PCM.
 */
object AacCodec {
  private const val MIME = MediaFormat.MIMETYPE_AUDIO_AAC
  private const val BIT_RATE = 48_000
  private const val TIMEOUT_US = 10_000L
  private const val MAX_SHORT = 32767f

  /** Writes `pcm` to `file`; throws when the device can't encode it. */
  fun encode(pcm: Pcm, file: File) {
    val format =
        MediaFormat.createAudioFormat(MIME, pcm.sampleRate, 1).apply {
          setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC)
          setInteger(MediaFormat.KEY_BIT_RATE, BIT_RATE)
        }
    val codec = MediaCodec.createEncoderByType(MIME)
    val muxer = MediaMuxer(file.path, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
    var muxing = false
    try {
      codec.configure(format, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
      codec.start()
      muxing = pump(codec, Input(toShorts(pcm.samples), pcm.sampleRate), muxer)
    } finally {
      runCatching { codec.stop() }
      codec.release()
      if (muxing) runCatching { muxer.stop() }
      muxer.release()
    }
  }

  /** The audio of `file`, as float PCM. */
  fun decode(file: File): Pcm {
    val extractor = MediaExtractor()
    try {
      extractor.setDataSource(file.path)
      val format = extractor.getTrackFormat(0)
      extractor.selectTrack(0)
      val codec = MediaCodec.createDecoderByType(format.getString(MediaFormat.KEY_MIME) ?: MIME)
      try {
        codec.configure(format, null, null, 0)
        codec.start()
        val samples = drain(codec, extractor)
        return Pcm(samples, format.getInteger(MediaFormat.KEY_SAMPLE_RATE))
      } finally {
        runCatching { codec.stop() }
        codec.release()
      }
    } finally {
      extractor.release()
    }
  }

  /** 16-bit little-endian PCM, the encoder's input. */
  private class Input(val bytes: ByteArray, val sampleRate: Int) {
    var offset = 0

    /** The time of the next byte, in µs (2 bytes per frame). */
    val timeUs: Long
      get() = offset / 2 * 1_000_000L / sampleRate
  }

  /** Feeds the encoder and writes what it gives; `true` once the muxer was started. */
  private fun pump(codec: MediaCodec, input: Input, muxer: MediaMuxer): Boolean {
    val info = MediaCodec.BufferInfo()
    var track = -1
    var inputDone = false
    while (true) {
      while (!inputDone && feed(codec, input)) inputDone = input.offset >= input.bytes.size
      val index = codec.dequeueOutputBuffer(info, TIMEOUT_US)
      if (index == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
        track = muxer.addTrack(codec.outputFormat)
        muxer.start()
      } else if (index >= 0) {
        val buffer = codec.getOutputBuffer(index)
        val config = info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG != 0
        if (buffer != null && !config && info.size > 0 && track >= 0) {
          muxer.writeSampleData(track, buffer, info)
        }
        codec.releaseOutputBuffer(index, false)
        if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) return track >= 0
      }
    }
  }

  /** Queues the next input buffer, if one is free now; `false` when none was. */
  private fun feed(codec: MediaCodec, input: Input): Boolean {
    val index = codec.dequeueInputBuffer(0)
    if (index < 0) return false
    val buffer = codec.getInputBuffer(index) ?: return false
    buffer.clear()
    val size = minOf(buffer.remaining() and 1.inv(), input.bytes.size - input.offset)
    buffer.put(input.bytes, input.offset, size)
    val time = input.timeUs
    input.offset += size
    val last = input.offset >= input.bytes.size
    val flags = if (last) MediaCodec.BUFFER_FLAG_END_OF_STREAM else 0
    codec.queueInputBuffer(index, 0, size, time, flags)
    return true
  }

  private fun drain(codec: MediaCodec, extractor: MediaExtractor): FloatArray {
    val info = MediaCodec.BufferInfo()
    val out = FloatCollector()
    var inputDone = false
    while (true) {
      while (!inputDone) {
        val fed = feed(codec, extractor) ?: break
        inputDone = fed
      }
      val index = codec.dequeueOutputBuffer(info, TIMEOUT_US)
      if (index >= 0) {
        codec.getOutputBuffer(index)?.let { out.addShorts(it, info) }
        codec.releaseOutputBuffer(index, false)
        if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) return out.toArray()
      }
    }
  }

  /** Queues the next sample, if a buffer is free now (`null` when none was); `true` at the end. */
  private fun feed(codec: MediaCodec, extractor: MediaExtractor): Boolean? {
    val index = codec.dequeueInputBuffer(0)
    if (index < 0) return null
    val buffer = codec.getInputBuffer(index) ?: return null
    val size = extractor.readSampleData(buffer, 0)
    if (size < 0) {
      codec.queueInputBuffer(index, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
      return true
    }
    codec.queueInputBuffer(index, 0, size, extractor.sampleTime, 0)
    extractor.advance()
    return false
  }

  private fun toShorts(samples: FloatArray): ByteArray {
    val buffer = ByteBuffer.allocate(samples.size * 2).order(ByteOrder.LITTLE_ENDIAN)
    for (sample in samples) {
      buffer.putShort((sample.coerceIn(-1f, 1f) * MAX_SHORT).toInt().toShort())
    }
    return buffer.array()
  }

  /** The decoder's 16-bit output, gathered as floats. */
  private class FloatCollector {
    private var samples = FloatArray(1 shl 16)
    private var size = 0

    fun addShorts(buffer: ByteBuffer, info: MediaCodec.BufferInfo) {
      buffer.position(info.offset)
      buffer.limit(info.offset + info.size)
      val shorts = buffer.order(ByteOrder.nativeOrder()).asShortBuffer()
      val count = shorts.remaining()
      if (size + count > samples.size) {
        samples = samples.copyOf(maxOf(samples.size * 2, size + count))
      }
      for (i in 0 until count) samples[size + i] = shorts.get() / MAX_SHORT
      size += count
    }

    fun toArray(): FloatArray = samples.copyOf(size)
  }
}
