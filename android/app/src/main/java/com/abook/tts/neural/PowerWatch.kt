package com.abook.tts.neural

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import androidx.core.content.ContextCompat

/** Whether the phone is charging, and every change of it, while started. */
class PowerWatch(private val context: Context, private val onChange: (Boolean) -> Unit) {
  private var started = false

  private val receiver =
      object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) =
            onChange(intent.action == Intent.ACTION_POWER_CONNECTED)
      }

  /** Read from the last battery broadcast, which the system keeps. */
  val charging: Boolean
    get() {
      val battery =
          ContextCompat.registerReceiver(
              context,
              null,
              IntentFilter(Intent.ACTION_BATTERY_CHANGED),
              ContextCompat.RECEIVER_NOT_EXPORTED)
      return (battery?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0) != 0
    }

  @Synchronized
  fun start() {
    if (started) return
    started = true
    val filter =
        IntentFilter().apply {
          addAction(Intent.ACTION_POWER_CONNECTED)
          addAction(Intent.ACTION_POWER_DISCONNECTED)
        }
    ContextCompat.registerReceiver(context, receiver, filter, ContextCompat.RECEIVER_NOT_EXPORTED)
  }

  @Synchronized
  fun stop() {
    if (!started) return
    started = false
    context.unregisterReceiver(receiver)
  }
}
