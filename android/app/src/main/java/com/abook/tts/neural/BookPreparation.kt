package com.abook.tts.neural

import android.content.Context
import com.abook.tts.SpeechError

/**
 * "Pregătește toată cartea" (M6 step 7, decision 17), inside `PrepareService`, which shows how far
 * it is and stays until the book is done or the job is cancelled. A job runs while charging; a kept
 * job (`PrepareJob.keep`, M9) also runs on battery, down to `LOW_BATTERY` percent. Called on the
 * neural engine's thread, except `onPower`.
 */
class BookPreparation(
    private val context: Context,
    private val queue: SynthQueue,
    private val report: (PrepareJob) -> Unit,
) {
  private val power = PowerWatch(context) { state -> onPower(state) }
  @Volatile private var notice: PrepareNotice? = null
  @Volatile private var job: PrepareJob? = null
  @Volatile private var state = PowerState(charging = false, level = 100)

  /** The whole book's job is being prepared now. */
  val working: Boolean
    get() = state.charging || (job?.keep == true && state.level >= LOW_BATTERY)

  /** A kept job waits because the battery is low and the phone isn't charging. */
  val lowBattery: Boolean
    get() = !state.charging && job?.keep == true && state.level < LOW_BATTERY

  /** Starts preparing the whole book, or with `null`, stops. */
  fun start(next: PrepareJob?, text: PrepareNotice?) {
    job = next
    queue.prepare(next, whole = true)
    if (next == null || text == null) {
      stop()
      return
    }
    power.start()
    notice = text
    apply(power.state)
  }

  fun isPreparing(bookId: String) = job?.bookId == bookId

  /**
   * After each sentence of the whole book: the notification follows; done (`hasWork` false: every
   * sentence is on disk or couldn't be prepared) or full ends it.
   */
  fun progressed(progress: PrepareProgress, hasWork: Boolean) {
    val current = notice ?: return
    if (!hasWork || progress.error == SpeechError.STORAGE) {
      job = null
      queue.prepare(null, whole = true)
      stop()
      return
    }
    val percent = if (progress.total == 0) 0 else progress.ready * 100 / progress.total
    if (percent != current.percent) {
      notice = current.copy(percent = percent)
      notice?.let { PrepareService.show(context, it) }
    }
  }

  fun shutdown() = stop()

  private fun onPower(next: PowerState) {
    if (notice == null) return
    val before = working to lowBattery
    state = next
    if (before != (working to lowBattery)) apply(next)
  }

  /** The queue, the notification and JS follow the battery's state. */
  private fun apply(next: PowerState) {
    state = next
    queue.setWholeAllowed(working)
    notice = notice?.copy(running = working, batteryLow = lowBattery)
    notice?.let { PrepareService.show(context, it) }
    job?.let(report)
  }

  private fun stop() {
    notice = null
    power.stop()
    PrepareService.hide()
  }

  companion object {
    /** Below this, on battery, a kept book waits for the charger (owner, 2026-12-02). */
    const val LOW_BATTERY = 20
  }
}
