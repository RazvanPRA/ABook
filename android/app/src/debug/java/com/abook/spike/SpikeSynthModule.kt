package com.abook.spike

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.os.Debug
import android.os.SystemClock
import android.util.Log
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.WritableMap
import com.k2fsa.sherpa.onnx.OfflineTts
import java.io.File
import java.util.concurrent.Executors

/**
 * M6 step 2 spike, debug only, thrown away in step 3: loads a model from `files/tts/<id>`,
 * synthesizes sentences one by one and reports the timings (abook://dev/tts).
 */
class SpikeSynthModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  private val worker = Executors.newSingleThreadExecutor { Thread(it, "abook-tts-spike") }
  private var tts: OfflineTts? = null
  private var track: AudioTrack? = null

  override fun getName() = NAME

  @ReactMethod
  fun listModels(promise: Promise) {
    val ids = SpikeModels.list(reactApplicationContext.filesDir)
    promise.resolve(Arguments.fromList(ids))
  }

  @ReactMethod
  fun load(modelId: String, numThreads: Double, promise: Promise) = run(promise) {
    release()
    val dir = File(SpikeModels.root(reactApplicationContext.filesDir), modelId)
    val began = SystemClock.elapsedRealtime()
    val loaded = OfflineTts(null, SpikeModels.config(dir, numThreads.toInt()))
    tts = loaded
    Log.i(NAME, "load model=$modelId threads=${numThreads.toInt()} ms=${SystemClock.elapsedRealtime() - began}")
    memory().apply {
      putDouble("loadMs", (SystemClock.elapsedRealtime() - began).toDouble())
      putInt("sampleRate", loaded.sampleRate())
      putInt("numSpeakers", loaded.numSpeakers())
    }
  }

  /** Per sentence: `synthMs` (whole sentence), `firstMs` (first audio chunk) and `audioMs`. */
  @ReactMethod
  fun synthesize(texts: ReadableArray, speakerId: Double, promise: Promise) = run(promise) {
    val loaded = tts ?: error("No model loaded")
    val rows = Arguments.createArray()
    for (index in 0 until texts.size()) {
      val text = texts.getString(index).orEmpty()
      val began = SystemClock.elapsedRealtime()
      val first = FirstChunk(began)
      val audio = loaded.generateWithCallback(text, speakerId.toInt(), 1.0f, first)
      // sherpa-onnx 2.x returns nothing when it can't phonemize (no lexicon, no espeak-ng)
      check(audio.sampleRate > 0 && audio.samples.isNotEmpty()) { "empty audio for: $text" }
      val firstMs = first.atMs
      val synthMs = SystemClock.elapsedRealtime() - began
      val audioMs = audio.samples.size * 1000L / audio.sampleRate
      Log.i(NAME, "row chars=${text.length} synthMs=$synthMs firstMs=$firstMs audioMs=$audioMs")
      rows.pushMap(
          Arguments.createMap().apply {
            putInt("chars", text.length)
            putDouble("synthMs", synthMs.toDouble())
            putDouble("firstMs", (if (firstMs < 0) synthMs else firstMs).toDouble())
            putDouble("audioMs", audio.samples.size * 1000.0 / audio.sampleRate)
          })
    }
    memory().apply { putArray("rows", rows) }
  }

  /** Synthesizes one sentence and plays it, to choose speakers by ear. */
  @ReactMethod
  fun play(text: String, speakerId: Double, promise: Promise) = run(promise) {
    val loaded = tts ?: error("No model loaded")
    val audio = loaded.generate(text, speakerId.toInt(), 1.0f)
    stopTrack()
    track = staticTrack(audio.samples, audio.sampleRate).also { it.play() }
    Arguments.createMap().apply {
      putDouble("audioMs", audio.samples.size * 1000.0 / audio.sampleRate)
    }
  }

  @ReactMethod
  fun stop(promise: Promise) = run(promise) {
    stopTrack()
    Arguments.createMap()
  }

  @ReactMethod
  fun unload(promise: Promise) = run(promise) {
    release()
    memory()
  }

  override fun invalidate() {
    worker.execute { release() }
    worker.shutdown()
    super.invalidate()
  }

  private fun run(promise: Promise, block: () -> WritableMap) =
      worker.execute {
        runCatching(block)
            .onSuccess { promise.resolve(it) }
            .onFailure {
              Log.e(NAME, "error ${it.message ?: it}")
              promise.reject("spike", it.message ?: it.toString(), it)
            }
      }

  private fun release() {
    stopTrack()
    tts?.release()
    tts = null
  }

  private fun stopTrack() {
    track?.run {
      runCatching { stop() }
      release()
    }
    track = null
  }

  /** PSS now and the process's peak resident memory (`VmHWM`), in kB. */
  private fun memory(): WritableMap =
      Arguments.createMap().apply {
        putDouble("pssKb", Debug.getPss().toDouble())
        putDouble("peakRssKb", peakRssKb().toDouble())
      }

  private fun peakRssKb(): Long =
      File("/proc/self/status")
          .readLines()
          .firstOrNull { it.startsWith("VmHWM:") }
          ?.split(Regex("\\s+"))
          ?.getOrNull(1)
          ?.toLongOrNull() ?: -1L

  private fun staticTrack(samples: FloatArray, sampleRate: Int): AudioTrack {
    val bytes = samples.size * Float.SIZE_BYTES
    val built =
        AudioTrack.Builder()
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build())
            .setAudioFormat(
                AudioFormat.Builder()
                    .setEncoding(AudioFormat.ENCODING_PCM_FLOAT)
                    .setSampleRate(sampleRate)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                    .build())
            .setTransferMode(AudioTrack.MODE_STATIC)
            .setBufferSizeInBytes(bytes)
            .build()
    built.write(samples, 0, samples.size, AudioTrack.WRITE_BLOCKING)
    return built
  }

  /**
   * sherpa-onnx's JNI looks up `invoke([F)Ljava/lang/Integer;` on the callback; a Kotlin 2 lambda
   * (invokedynamic) only has the erased bridge and aborts the process, so this is a real class.
   */
  private class FirstChunk(private val began: Long) : (FloatArray) -> Int {
    var atMs = -1L
      private set

    override fun invoke(samples: FloatArray): Int {
      if (atMs < 0) atMs = SystemClock.elapsedRealtime() - began
      return 1
    }
  }

  companion object {
    const val NAME = "AbookTtsSpike"
  }
}
