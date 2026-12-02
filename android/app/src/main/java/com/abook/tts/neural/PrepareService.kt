package com.abook.tts.neural

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.Uri
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.abook.MainActivity
import com.abook.R

/** What the preparation's notification shows; the texts come translated from JS. */
data class PrepareNotice(
    val bookId: String,
    val title: String,
    /** Shown while it is being prepared, followed by the percentage. */
    val working: String,
    /** Shown while it waits for the charger. */
    val waiting: String,
    /** Shown while a kept book waits because the battery is low (M9). */
    val lowBattery: String,
    val channelName: String,
    val percent: Int = 0,
    /** Being prepared now: charging, or a kept book on battery above the threshold. */
    val running: Boolean = false,
    val batteryLow: Boolean = false,
)

/**
 * Keeps the process, and while it works the CPU, alive while a whole book is prepared (M6 step 7,
 * decision 17; on battery too for a kept book, M9). While it waits for the charger it stays, without
 * a wake lock, because Android 12+ doesn't let an app start a foreground service from the background
 * when the charger comes back.
 */
class PrepareService : Service() {
  private var wakeLock: PowerManager.WakeLock? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    running = this
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val notice = current
    val type =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
            ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
        else 0
    runCatching {
          ServiceCompat.startForeground(this, ID, build(this, notice ?: EMPTY), type)
        }
        .onFailure { stopSelf() }
    if (notice == null) stopSelf() else keepAwake(notice.running)
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    if (running === this) running = null
    keepAwake(false)
    super.onDestroy()
  }

  private fun update(notice: PrepareNotice) {
    manager(this).notify(ID, build(this, notice))
    keepAwake(notice.running)
  }

  private fun keepAwake(awake: Boolean) {
    if (!awake) {
      wakeLock?.takeIf { it.isHeld }?.release()
      wakeLock = null
    } else if (wakeLock == null) {
      val power = getSystemService(Context.POWER_SERVICE) as PowerManager
      wakeLock =
          power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "abook:prepare").apply { acquire() }
    }
  }

  companion object {
    private const val ID = 2
    private const val CHANNEL = "prepare"
    private const val FLAGS = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    private val EMPTY = PrepareNotice("", "", "", "", "", "ABook")
    private var running: PrepareService? = null
    private var current: PrepareNotice? = null

    /** Starts the service (the user just asked, so the app is in front), or updates it. */
    fun show(context: Context, notice: PrepareNotice) {
      current = notice
      val service = running
      if (service != null) {
        service.update(notice)
      } else {
        runCatching {
          ContextCompat.startForegroundService(context, Intent(context, PrepareService::class.java))
        }
      }
    }

    fun hide() {
      current = null
      running?.stopSelf()
      running = null
    }

    private fun build(context: Context, notice: PrepareNotice): Notification {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        manager(context)
            .createNotificationChannel(
                NotificationChannel(CHANNEL, notice.channelName, NotificationManager.IMPORTANCE_LOW))
      }
      val text =
          when {
            notice.running -> "${notice.working} · ${notice.percent}%"
            notice.batteryLow -> notice.lowBattery
            else -> notice.waiting
          }
      return NotificationCompat.Builder(context, CHANNEL)
          .setSmallIcon(R.drawable.ic_playback)
          .setContentTitle(notice.title)
          .setContentText(text)
          .setProgress(100, notice.percent, false)
          .setContentIntent(openBook(context, notice.bookId))
          .setCategory(NotificationCompat.CATEGORY_PROGRESS)
          .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
          .setOngoing(true)
          .setOnlyAlertOnce(true)
          .setSilent(true)
          .setShowWhen(false)
          .build()
    }

    private fun openBook(context: Context, bookId: String): PendingIntent {
      val intent =
          Intent(context, MainActivity::class.java)
              .setAction(Intent.ACTION_VIEW)
              .setData(Uri.parse("abook://book/$bookId"))
              .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      return PendingIntent.getActivity(context, 1, intent, FLAGS)
    }

    private fun manager(context: Context) =
        context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
  }
}
