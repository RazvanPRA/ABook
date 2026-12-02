package com.abook.tts.neural

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import androidx.core.content.ContextCompat

/** Whether the phone is charging, and its battery level in percent. */
data class PowerState(val charging: Boolean, val level: Int)

/**
 * The battery's state, and every change of it that matters (charging, or the level in percent),
 * while started. `ACTION_BATTERY_CHANGED` also comes for voltage and temperature; those are dropped.
 */
class PowerWatch(private val context: Context, private val onChange: (PowerState) -> Unit) {
  private var started = false
  private var last: PowerState? = null

  private val receiver =
      object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
          val next = stateOf(intent)
          val changed = synchronized(this@PowerWatch) { (next != last).also { last = next } }
          if (changed) onChange(next)
        }
      }

  /** Read from the last battery broadcast, which the system keeps. */
  val state: PowerState
    get() =
        stateOf(
            ContextCompat.registerReceiver(
                context,
                null,
                IntentFilter(Intent.ACTION_BATTERY_CHANGED),
                ContextCompat.RECEIVER_NOT_EXPORTED))

  @Synchronized
  fun start() {
    if (started) return
    started = true
    last = null
    ContextCompat.registerReceiver(
        context,
        receiver,
        IntentFilter(Intent.ACTION_BATTERY_CHANGED),
        ContextCompat.RECEIVER_NOT_EXPORTED)
  }

  @Synchronized
  fun stop() {
    if (!started) return
    started = false
    context.unregisterReceiver(receiver)
  }

  private companion object {
    /** No broadcast (never seen on a phone): charging and full, so nothing waits for it. */
    fun stateOf(battery: Intent?): PowerState {
      if (battery == null) return PowerState(charging = true, level = 100)
      val plugged = battery.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0
      val level = battery.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
      val scale = battery.getIntExtra(BatteryManager.EXTRA_SCALE, -1)
      val percent = if (level < 0 || scale <= 0) 100 else level * 100 / scale
      return PowerState(plugged, percent)
    }
  }
}
