package com.abook.tts

/** One sentence, as it comes from JS. */
data class Utterance(
    val id: String,
    val text: String,
    val voiceId: String?,
    val language: String,
    val rate: Float,
    val pitch: Float,
    /** The book it belongs to, whose prepared audio may be played (M6 step 7); `null` for a sample. */
    val bookId: String? = null,
)

/** Why an utterance failed; the codes cross the bridge. */
enum class SpeechError(val code: String) {
  /** Preparing to disk would go over the size cap (M6 step 7). */
  STORAGE("storage"),
  ENGINE("engine"),
  LANGUAGE("language"),
  SYNTHESIS("synthesis"),
  /** A neural model is missing or didn't load. */
  MODEL("model"),
}

/** What happens to an utterance; both speakers report through the same one. */
interface SpeechListener {
  /** `waitedMs`: from `speak` to the first audio; the system voice reports 0. */
  fun onStart(id: String, waitedMs: Long)

  fun onDone(id: String)

  fun onError(id: String, error: SpeechError)
}

/**
 * Something that speaks one utterance at a time: the system voice or the neural voice. `speak`
 * replaces what is being spoken; the events of a replaced or stopped utterance are not reported.
 */
interface Speaker {
  fun speak(utterance: Utterance)

  fun stop(done: () -> Unit)

  fun isSpeaking(result: (Boolean) -> Unit)

  fun shutdown()
}
