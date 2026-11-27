package com.billingtimer.agent.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationCompat
import com.billingtimer.agent.BillingAgentApplication
import com.billingtimer.agent.R
import com.billingtimer.agent.domain.model.AgentTimerStatus
import com.billingtimer.agent.domain.model.OverlayLockMode
import com.billingtimer.agent.overlay.OverlayManager
import com.billingtimer.agent.presentation.MainActivity
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

class TimerAgentService : Service() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val app by lazy { application as BillingAgentApplication }
    private lateinit var overlayManager: OverlayManager

    override fun onCreate() {
        super.onCreate()
        overlayManager = OverlayManager(this)
        createNotificationChannel()
        startForegroundCompat()

        val fromReboot = false
        startLoops(fromReboot)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_BOOT_RECOVERY) {
            serviceScope.launch {
                app.repository.queueOrSendEvent("REBOOT_DETECTED", mapOf("source" to "BootReceiver"))
                app.timerEngine.restoreFromCache()
                app.repository.checkDeviceStatusAndSync()
                app.repository.connectMqttIfActive()
            }
        } else if (intent?.action == ACTION_RECONNECT_MQTT) {
            serviceScope.launch {
                app.repository.checkDeviceStatusAndSync()
                app.repository.connectMqttIfActive()
            }
        }
        return START_STICKY
    }

    private fun startLoops(fromReboot: Boolean) {
        // 1. Restore cached session immediately (offline-first)
        serviceScope.launch {
            app.timerEngine.restoreFromCache()
            app.repository.checkDeviceStatusAndSync()
            app.repository.connectMqttIfActive()
        }

        // 2. Listen for incoming commands from WebSocket (1-URL) AND MQTT
        serviceScope.launch {
            app.socketManager.incomingCommands.collect { cmd ->
                val (success, _) = app.timerEngine.handleCommand(cmd)
                if (success) {
                    app.repository.queueOrSendEvent("COMMAND_${cmd.commandType}", mapOf("commandId" to cmd.commandId, "via" to "ws"))
                }
            }
        }

        serviceScope.launch {
            app.mqttManager.incomingCommands.collect { cmd ->
                // Send RECEIVED ACK immediately
                app.mqttManager.publishAck(cmd.commandId, cmd.idempotencyKey, "RECEIVED")

                val (success, error) = app.timerEngine.handleCommand(cmd)
                if (success) {
                    app.mqttManager.publishAck(cmd.commandId, cmd.idempotencyKey, "EXECUTED")
                    app.mqttManager.publishEvent("COMMAND_${cmd.commandType}", mapOf("commandId" to cmd.commandId))
                } else {
                    app.mqttManager.publishAck(cmd.commandId, cmd.idempotencyKey, "FAILED", error)
                }
            }
        }

        // 3. 1-second timer tick loop
        serviceScope.launch {
            while (isActive) {
                val justExpired = app.timerEngine.tick()
                if (justExpired) {
                    app.repository.queueOrSendEvent(
                        "SESSION_EXPIRED",
                        mapOf("sessionId" to app.timerEngine.state.value.sessionId)
                    )
                }
                updateNotification()
                delay(1000L)
            }
        }

        // 4. 30-second heartbeat & offline event flush loop
        serviceScope.launch {
            while (isActive) {
                delay(30_000L)
                app.repository.sendHeartbeat()
                app.repository.flushPendingEvents()
            }
        }

        // 5. Observe overlay mode changes & apply WindowManager / Sleep fallback
        serviceScope.launch {
            app.timerEngine.state
                .map { it.currentOverlayMode }
                .distinctUntilChanged()
                .collect { mode ->
                    overlayManager.applyMode(mode) { result ->
                        serviceScope.launch {
                            // Persist overlay mode for reboot recovery
                            app.database.billingDao().getConfig()?.let { cfg ->
                                app.database.billingDao().saveConfig(
                                    cfg.copy(currentOverlayMode = result.appliedMode.name)
                                )
                            }

                            if (!result.success) {
                                app.repository.queueOrSendEvent(
                                    "OVERLAY_FAILED",
                                    mapOf(
                                        "requestedMode" to mode.name,
                                        "error" to (result.errorMessage ?: "Unknown error")
                                    )
                                )
                            } else if (result.appliedMode == OverlayLockMode.NORMAL) {
                                app.repository.queueOrSendEvent("OVERLAY_HIDDEN", emptyMap())
                            } else {
                                app.repository.queueOrSendEvent(
                                    "OVERLAY_SHOWN",
                                    mapOf(
                                        "mode" to result.appliedMode.name,
                                        "fallbackUsed" to result.fallbackUsed,
                                        "note" to result.errorMessage
                                    )
                                )
                            }
                        }
                    }
                }
        }
    }

    private fun startForegroundCompat() {
        val notification = buildNotification("Initializing...")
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

    private fun updateNotification() {
        val state = app.timerEngine.state.value
        val text = when (state.status) {
            AgentTimerStatus.ACTIVE -> {
                val hrs = state.remainingSeconds / 3600
                val mins = (state.remainingSeconds % 3600) / 60
                val secs = state.remainingSeconds % 60
                String.format("Active: %02d:%02d:%02d remaining", hrs, mins, secs)
            }
            AgentTimerStatus.PAUSED -> "Paused (${state.remainingSeconds}s left)"
            AgentTimerStatus.EXPIRED -> "Session Expired — Locked (${state.currentOverlayMode.name})"
            else -> if (app.mqttManager.connectionState.value) "Connected — Ready" else "Standby"
        }
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(NOTIFICATION_ID, buildNotification(text))
    }

    private fun buildNotification(contentText: String): Notification {
        val intent = Intent(this, MainActivity::class.java)
        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            intent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle(getString(R.string.service_notification_title))
            .setContentText(contentText)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setOngoing(true)
            .setContentIntent(pendingIntent)
            .build()
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                getString(R.string.service_notification_channel),
                NotificationManager.IMPORTANCE_LOW
            )
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.createNotificationChannel(channel)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        overlayManager.destroy()
        serviceScope.cancel()
        Log.w(TAG, "TimerAgentService destroyed")
        super.onDestroy()
    }

    companion object {
        private const val TAG = "TimerAgentService"
        private const val CHANNEL_ID = "billing_timer_channel"
        private const val NOTIFICATION_ID = 1001
        const val ACTION_BOOT_RECOVERY = "com.billingtimer.agent.ACTION_BOOT_RECOVERY"
        const val ACTION_RECONNECT_MQTT = "com.billingtimer.agent.ACTION_RECONNECT_MQTT"

        fun start(context: Context, action: String? = null) {
            val intent = Intent(context, TimerAgentService::class.java).apply {
                this.action = action
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }
    }
}
