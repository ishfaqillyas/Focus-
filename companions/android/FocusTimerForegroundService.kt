// FOCUS Android Companion — Foreground Service with Lock-Screen Chronometer & Interactive Actions
package app.focus.companion

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat

class FocusTimerForegroundService : Service() {

    companion object {
        const val CHANNEL_ID = "focus_active_session_channel"
        const val NOTIFICATION_ID = 47291

        const val ACTION_START = "app.focus.companion.action.START"
        const val ACTION_PAUSE = "app.focus.companion.action.PAUSE"
        const val ACTION_RESUME = "app.focus.companion.action.RESUME"
        const val ACTION_STOP = "app.focus.companion.action.STOP"

        const val EXTRA_SESSION_ID = "extra_session_id"
        const val EXTRA_FOCUS_NAME = "extra_focus_name"
        const val EXTRA_DURATION_MINUTES = "extra_duration_minutes"
        const val EXTRA_MODE = "extra_mode"
        const val EXTRA_SHIELD_ACTIVE = "extra_shield_active"
        const val EXTRA_BLOCKED_PACKAGES = "extra_blocked_packages"

        fun startSession(
            context: Context,
            sessionId: String,
            focusName: String,
            durationMinutes: Int,
            mode: FocusSessionMode = FocusSessionMode.FOCUS,
            shieldActive: Boolean = false,
            blockedPackages: ArrayList<String> = arrayListOf()
        ) {
            val intent = Intent(context, FocusTimerForegroundService::class.java).apply {
                action = ACTION_START
                putExtra(EXTRA_SESSION_ID, sessionId)
                putExtra(EXTRA_FOCUS_NAME, focusName)
                putExtra(EXTRA_DURATION_MINUTES, durationMinutes)
                putExtra(EXTRA_MODE, mode.wireName)
                putExtra(EXTRA_SHIELD_ACTIVE, shieldActive)
                putStringArrayListExtra(EXTRA_BLOCKED_PACKAGES, blockedPackages)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }
    }

    private val handler = Handler(Looper.getMainLooper())
    private var expiryRunnable: Runnable? = null

    override fun onCreate() {
        super.onCreate()
        ensureNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_START -> {
                val now = System.currentTimeMillis()
                val durationMinutes = intent.getIntExtra(EXTRA_DURATION_MINUTES, 25).coerceIn(1, 240)
                val plannedMs = durationMinutes * 60_000L
                val mode = FocusSessionMode.fromWire(intent.getStringExtra(EXTRA_MODE))
                val focusName = intent.getStringExtra(EXTRA_FOCUS_NAME)?.trim().orEmpty()
                    .ifEmpty { if (mode == FocusSessionMode.BREAK) "Rest & Reset" else "Deep Work" }
                val pkgs = intent.getStringArrayListExtra(EXTRA_BLOCKED_PACKAGES)?.toSet() ?: emptySet()

                val snapshot = FocusSessionSnapshot(
                    id = intent.getStringExtra(EXTRA_SESSION_ID) ?: "focus_$now",
                    mode = mode,
                    status = FocusSessionStatus.RUNNING,
                    focusName = focusName,
                    plannedDurationMs = plannedMs,
                    startedAt = now,
                    targetEndAt = now + plannedMs,
                    pausedAt = null,
                    accumulatedPausedMs = 0L,
                    updatedAt = now,
                    shieldActive = mode == FocusSessionMode.FOCUS && intent.getBooleanExtra(EXTRA_SHIELD_ACTIVE, false),
                    blockedPackages = pkgs
                )
                FocusSessionStore.save(this, snapshot)
                presentNotification(snapshot)
                scheduleAutoFinish(snapshot)
            }

            ACTION_PAUSE -> {
                val current = FocusSessionStore.load(this)
                if (current != null && current.status == FocusSessionStatus.RUNNING) {
                    val paused = current.paused()
                    FocusSessionStore.save(this, paused)
                    cancelAutoFinish()
                    presentNotification(paused)
                }
            }

            ACTION_RESUME -> {
                val current = FocusSessionStore.load(this)
                if (current != null && current.status == FocusSessionStatus.PAUSED) {
                    val resumed = current.resumed()
                    FocusSessionStore.save(this, resumed)
                    presentNotification(resumed)
                    scheduleAutoFinish(resumed)
                }
            }

            ACTION_STOP -> {
                stopAndRelease()
            }

            null -> {
                // Process recreated by OS (START_STICKY): restore persisted snapshot cleanly
                val restored = FocusSessionStore.load(this)
                if (restored == null || (restored.status == FocusSessionStatus.RUNNING && restored.computeRemainingMs() <= 0L)) {
                    stopAndRelease()
                } else {
                    presentNotification(restored)
                    if (restored.status == FocusSessionStatus.RUNNING) {
                        scheduleAutoFinish(restored)
                    }
                }
            }
        }
        return START_STICKY
    }

    private fun presentNotification(snapshot: FocusSessionSnapshot) {
        val notification = buildNotification(snapshot)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    private fun buildNotification(snapshot: FocusSessionSnapshot): Notification {
        val isPaused = snapshot.status == FocusSessionStatus.PAUSED
        val remainingMs = snapshot.computeRemainingMs()
        val remainingMinutes = ((remainingMs + 59_999L) / 60_000L).toInt().coerceAtLeast(0)

        val toggleActionIntent = PendingIntent.getService(
            this,
            if (isPaused) 101 else 102,
            Intent(this, FocusTimerForegroundService::class.java).apply {
                action = if (isPaused) ACTION_RESUME else ACTION_PAUSE
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val stopIntent = PendingIntent.getService(
            this,
            103,
            Intent(this, FocusTimerForegroundService::class.java).apply {
                action = ACTION_STOP
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val launchIntent = packageManager.getLaunchIntentForPackage(packageName)?.let {
            PendingIntent.getActivity(
                this,
                100,
                it,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }

        val statusPrefix = when {
            snapshot.mode == FocusSessionMode.BREAK -> "Break"
            isPaused -> "Paused (${remainingMinutes}m left)"
            snapshot.shieldActive -> "Focusing · Shield Active"
            else -> "Focusing"
        }

        val builder = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setColor(Color.parseColor("#F5C542"))
            .setContentTitle(snapshot.focusName)
            .setContentText(statusPrefix)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .addAction(
                0,
                if (isPaused) "Resume" else "Pause",
                toggleActionIntent
            )
            .addAction(0, "Stop", stopIntent)

        if (launchIntent != null) {
            builder.setContentIntent(launchIntent)
        }

        if (!isPaused && remainingMs > 0L) {
            builder
                .setShowWhen(true)
                .setWhen(snapshot.targetEndAt)
                .setUsesChronometer(true)
                .setChronometerCountDown(true)
        } else {
            builder
                .setShowWhen(false)
                .setUsesChronometer(false)
        }

        return builder.build()
    }

    private fun scheduleAutoFinish(snapshot: FocusSessionSnapshot) {
        cancelAutoFinish()
        val remainingMs = snapshot.computeRemainingMs()
        if (remainingMs <= 0L) {
            stopAndRelease()
            return
        }
        val runnable = Runnable { stopAndRelease() }
        expiryRunnable = runnable
        handler.postDelayed(runnable, remainingMs)
    }

    private fun cancelAutoFinish() {
        expiryRunnable?.let { handler.removeCallbacks(it) }
        expiryRunnable = null
    }

    private fun stopAndRelease() {
        cancelAutoFinish()
        FocusSessionStore.save(this, null)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } else {
            @Suppress("DEPRECATION")
            stopForeground(true)
        }
        stopSelf()
    }

    private fun ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = getSystemService(NotificationManager::class.java) ?: return
        if (manager.getNotificationChannel(CHANNEL_ID) != null) return

        val channel = NotificationChannel(
            CHANNEL_ID,
            "Active Focus Timer",
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = "Shows the live FOCUS countdown on your lock screen and notification shade."
            setShowBadge(false)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            enableVibration(false)
            setSound(null, null)
        }
        manager.createNotificationChannel(channel)
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        cancelAutoFinish()
        super.onDestroy()
    }
}
