package com.abook.tts.neural

import android.content.Context
import com.abook.tts.SpeechError

/**
 * "Pregătește toată cartea" (M6 step 7, decision 17): the whole book's job runs only while
 * charging, inside `PrepareService`, which shows how far it is and stays until the book is done or
 * the job is cancelled. Called on the neural engine's thread, except `onPower`.
 */
class BookPreparation(
    private val context: Context,
    private val queue: SynthQueue,
    private val report: (PrepareJob) -> Unit,
) {
  private val power = PowerWatch(context) { charging -> onPower(charging) }
  private var notice: PrepareNotice? = null
  @Volatile private var job: PrepareJob? = null

  val charging: Boolean
    get() = power.charging

  /** Starts preparing the whole book, or with `null`, stops. */
  fun start(next: PrepareJob?, text: PrepareNotice?) {
    job = next
    queue.prepare(next, whole = true)
    if (next == null || text == null) {
      stop()
      return
    }
    power.start()
    val charging = power.charging
    queue.setCharging(charging)
    notice = text.copy(charging = charging)
    notice?.let { PrepareService.show(context, it) }
    report(next)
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

  private fun onPower(charging: Boolean) {
    queue.setCharging(charging)
    notice = notice?.copy(charging = charging)
    notice?.let { PrepareService.show(context, it) }
    job?.let(report)
  }

  private fun stop() {
    notice = null
    power.stop()
    PrepareService.hide()
  }
}
