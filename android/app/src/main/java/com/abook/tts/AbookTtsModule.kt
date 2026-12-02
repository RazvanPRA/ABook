// arch-exception: the TurboModule surface of the spec (one override per method) plus its event emitters (M6 step 11)
package com.abook.tts

import android.content.ComponentCallbacks2
import android.content.Intent
import android.content.res.Configuration
import com.abook.specs.NativeAbookTtsSpec
import com.abook.tts.neural.NeuralEngine
import com.abook.tts.neural.NeuralModel
import com.abook.tts.neural.NeuralVoices
import com.abook.tts.neural.PrepareNotice
import com.abook.tts.neural.PrepareProgress
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableMap

/**
 * The Codegen module: translates between JS and the two speakers. A `neural:` voice id goes to
 * `NeuralEngine`, any other to the system voice (`SpeechEngine`); both report through `Events`.
 */
class AbookTtsModule(reactContext: ReactApplicationContext) : NativeAbookTtsSpec(reactContext) {
  private val events = Events()
  private val system = SpeechEngine(reactContext.applicationContext, events)
  private val neural = NeuralEngine(reactContext.applicationContext, events, ::emitPrepare)
  private val focus = SpeechFocus(reactContext.applicationContext) { emitCommand(INTERRUPTION) }
  private val memory = MemoryWatch()

  init {
    PlaybackService.listener = ::emitCommand
    reactContext.applicationContext.registerComponentCallbacks(memory)
  }

  override fun getName() = NAME

  override fun getVoices(promise: Promise) =
      system.voices { voices ->
        val all = voices?.let(TtsVoices::toArray) ?: Arguments.createArray()
        NeuralVoices.addTo(all, reactApplicationContext.assets)
        if (all.size() == 0) {
          promise.reject(SpeechError.ENGINE.code, "No speech engine")
        } else {
          promise.resolve(all)
        }
      }

  override fun speak(request: ReadableMap) {
    if (!focus.request()) {
      emitCommand(INTERRUPTION)
      return
    }
    val utterance =
        Utterance(
            id = request.getString("id").orEmpty(),
            text = request.getString("text").orEmpty(),
            voiceId = if (request.isNull("voiceId")) null else request.getString("voiceId"),
            language = request.getString("language").orEmpty(),
            rate = request.getDouble("rate").toFloat(),
            pitch = request.getDouble("pitch").toFloat(),
            bookId = if (request.isNull("bookId")) null else request.getString("bookId"),
        )
    val (speaker, other) =
        if (NeuralModel.isNeural(utterance.voiceId)) neural to system else system to neural
    other.stop {}
    speaker.speak(utterance)
  }

  override fun prefetch(request: ReadableMap) {
    val voiceId = if (request.isNull("voiceId")) null else request.getString("voiceId")
    val texts = request.getArray("texts")?.toArrayList()?.filterIsInstance<String>().orEmpty()
    neural.prefetch(voiceId, texts)
  }

  override fun prepare(request: ReadableMap) {
    val voiceId = if (request.isNull("voiceId")) null else request.getString("voiceId")
    val texts = request.getArray("texts")?.toArrayList()?.filterIsInstance<String>().orEmpty()
    val bookId = request.getString("bookId").orEmpty()
    val notice =
        if (request.isNull("wholeBook")) null
        else
            request.getMap("wholeBook")?.let {
              PrepareNotice(
                  bookId = bookId,
                  title = it.getString("title").orEmpty(),
                  working = it.getString("working").orEmpty(),
                  waiting = it.getString("waiting").orEmpty(),
                  lowBattery = it.getString("lowBattery").orEmpty(),
                  channelName = it.getString("channelName").orEmpty(),
              )
            }
    neural.prepare(bookId, voiceId, texts, notice, request.getBoolean("keep"))
  }

  override fun cancelWholeBook() = neural.cancelWholeBook()

  override fun warmUp(voiceId: String) = neural.warmUp(voiceId)

  override fun removePrepared(bookId: String, promise: Promise) =
      neural.removePrepared(bookId) { promise.resolve(null) }

  override fun setKeptBooks(bookIds: ReadableArray) =
      neural.setKeptBooks((0 until bookIds.size()).mapNotNull { bookIds.getString(it) })

  override fun setPreparedCap(bytes: Double) = neural.setPreparedCap(bytes.toLong())

  override fun keepPrepared(bookIds: ReadableArray) =
      neural.keepPrepared((0 until bookIds.size()).mapNotNull { bookIds.getString(it) })

  override fun removeAllPrepared(promise: Promise) =
      neural.removeAllPrepared { promise.resolve(null) }

  override fun getPreparedProgress(request: ReadableMap, promise: Promise) {
    val bookId = request.getString("bookId").orEmpty()
    val voiceId = request.getString("voiceId").orEmpty()
    val texts = request.getArray("texts")?.toArrayList()?.filterIsInstance<String>().orEmpty()
    // The folder's index is read once, walking its files: never on the JS or main thread
    Thread(
            {
              val found =
                  neural.preparedProgress(bookId, voiceId, texts)
                      ?: PrepareProgress(
                          bookId, voiceId, 0, 0, texts.size, 0.0, null, true, false, false, 0, 0)
              promise.resolve(progressMap(found))
            },
            "abook-prepared-progress")
        .start()
  }

  override fun getStorageInfo(promise: Promise) {
    // Counting the audio folder the first time walks every file: never on the JS or main thread
    Thread(
            {
              try {
                val sizes = neural.storageInfo()
                val info = Arguments.createMap()
                info.putDouble("audioBytes", sizes.audioBytes.toDouble())
                info.putDouble("audioCapBytes", sizes.audioCapBytes.toDouble())
                info.putDouble("modelBytes", sizes.modelBytes.toDouble())
                promise.resolve(info)
              } catch (error: Exception) {
                promise.reject("storage", error)
              }
            },
            "abook-storage-info")
        .start()
  }

  override fun stop(promise: Promise) {
    focus.abandon()
    var left = 2
    val done = {
      synchronized(this) {
        left -= 1
        if (left == 0) promise.resolve(null)
      }
    }
    system.stop(done)
    neural.stop(done)
  }

  override fun isSpeaking(promise: Promise) =
      neural.isSpeaking { speaking ->
        if (speaking) promise.resolve(true) else system.isSpeaking { promise.resolve(it) }
      }

  override fun openSettings(promise: Promise) {
    val intent = Intent(ACTION_TTS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    runCatching { reactApplicationContext.startActivity(intent) }
        .onSuccess { promise.resolve(null) }
        .onFailure { promise.reject("settings", it) }
  }

  override fun showPlayback(info: ReadableMap) =
      PlaybackService.show(
          reactApplicationContext.applicationContext,
          PlaybackInfo(
              title = info.getString("title").orEmpty(),
              text = info.getString("text").orEmpty(),
              playing = info.getBoolean("playing"),
              actionLabel = info.getString("actionLabel").orEmpty(),
              channelName = info.getString("channelName").orEmpty(),
          ))

  override fun hidePlayback() = PlaybackService.hide()

  override fun invalidate() {
    reactApplicationContext.applicationContext.unregisterComponentCallbacks(memory)
    PlaybackService.listener = null
    PlaybackService.hide()
    focus.abandon()
    system.shutdown()
    neural.shutdown()
    super.invalidate()
  }

  private fun emitCommand(type: String) {
    if (!reactApplicationContext.hasActiveReactInstance()) return
    emitOnPlaybackCommand(Arguments.createMap().apply { putString("type", type) })
  }

  private fun emitPrepare(progress: PrepareProgress) {
    if (!reactApplicationContext.hasActiveReactInstance()) return
    emitOnPrepare(progressMap(progress))
  }

  private fun progressMap(progress: PrepareProgress) =
        Arguments.createMap().apply {
          putString("bookId", progress.bookId)
          putString("voiceId", progress.voiceId)
          putInt("ready", progress.ready)
          putDouble("readyMs", progress.readyMs.toDouble())
          putInt("total", progress.total)
          putDouble("rtf", progress.rtf)
          putString("error", progress.error?.code.orEmpty())
          putBoolean("whole", progress.whole)
          putBoolean("working", progress.working)
          putBoolean("lowBattery", progress.lowBattery)
          putInt("inRow", progress.inRow)
          putDouble("inRowMs", progress.inRowMs.toDouble())
          putBoolean("finished", progress.finished)
        }

  /** Critical memory pressure frees the neural model (M6 decision 14); it loads again when needed. */
  private inner class MemoryWatch : ComponentCallbacks2 {
    @Deprecated("Still delivered; the replacement levels don't say the app is about to be killed")
    override fun onTrimMemory(level: Int) {
      @Suppress("DEPRECATION")
      if (level == ComponentCallbacks2.TRIM_MEMORY_RUNNING_CRITICAL) neural.releaseModel()
    }

    override fun onConfigurationChanged(newConfig: Configuration) = Unit

    @Deprecated("Superseded by onTrimMemory")
    override fun onLowMemory() = neural.releaseModel()
  }

  private inner class Events : SpeechListener {
    override fun onStart(id: String, waitedMs: Long) =
        emit(id, "start", waitedMs = waitedMs.toDouble())

    override fun onDone(id: String) = emit(id, "done")

    override fun onError(id: String, error: SpeechError) = emit(id, "error", error.code)

    private fun emit(id: String, type: String, code: String = "", waitedMs: Double = 0.0) {
      // Once JS is gone there is nobody to tell
      if (!reactApplicationContext.hasActiveReactInstance()) return
      emitOnUtterance(
          Arguments.createMap().apply {
            putString("id", id)
            putString("type", type)
            putString("code", code)
            putDouble("waitedMs", waitedMs)
          })
    }
  }

  companion object {
    const val NAME = "AbookTts"
    private const val INTERRUPTION = "interruption"
    private const val ACTION_TTS_SETTINGS = "com.android.settings.TTS_SETTINGS"
  }
}
