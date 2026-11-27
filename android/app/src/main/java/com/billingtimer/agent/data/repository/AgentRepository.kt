package com.billingtimer.agent.data.repository

import android.os.Build
import android.util.Log
import com.billingtimer.agent.BuildConfig
import com.billingtimer.agent.data.local.SecureCredentialStore
import com.billingtimer.agent.data.local.dao.BillingDao
import com.billingtimer.agent.data.local.entity.DeviceConfigEntity
import com.billingtimer.agent.data.local.entity.PendingEventEntity
import com.billingtimer.agent.data.remote.api.ApiClientFactory
import com.billingtimer.agent.data.remote.api.BillingApiService
import com.billingtimer.agent.data.remote.dto.DeviceCapabilitiesRequest
import com.billingtimer.agent.data.remote.dto.DeviceEventRequest
import com.billingtimer.agent.data.remote.dto.HeartbeatRequest
import com.billingtimer.agent.data.remote.dto.RegisterDeviceRequest
import com.billingtimer.agent.data.remote.mqtt.MqttManager
import com.billingtimer.agent.data.remote.ws.DeviceSocketManager
import com.billingtimer.agent.domain.capability.DeviceCapabilityDetector
import com.billingtimer.agent.domain.timer.TimerEngine
import com.google.gson.Gson
import kotlinx.coroutines.flow.Flow
import java.util.UUID

class AgentRepository(
    private val dao: BillingDao,
    private val credentialStore: SecureCredentialStore,
    private val capabilityDetector: DeviceCapabilityDetector,
    val mqttManager: MqttManager,
    val socketManager: DeviceSocketManager,
    val timerEngine: TimerEngine
) {
    private val gson = Gson()
    private var apiService: BillingApiService? = null

    fun observeConfig(): Flow<DeviceConfigEntity?> = dao.observeConfig()

    suspend fun getOrCreateConfig(defaultServerUrl: String = "http://192.168.1.100:3000"): DeviceConfigEntity {
        val existing = dao.getConfig()
        if (existing != null) return existing
        val newConfig = DeviceConfigEntity(
            serverUrl = defaultServerUrl,
            mqttHost = "192.168.1.100",
            mqttPort = 1883,
            deviceUuid = UUID.randomUUID().toString(),
            deviceName = "${Build.MANUFACTURER} ${Build.MODEL}"
        )
        dao.saveConfig(newConfig)
        return newConfig
    }

    suspend fun saveServerSettings(serverUrl: String, mqttHost: String, mqttPort: Int, deviceName: String) {
        val current = getOrCreateConfig(serverUrl)
        val updated = current.copy(
            serverUrl = serverUrl.trim(),
            mqttHost = mqttHost.trim(),
            mqttPort = mqttPort,
            deviceName = deviceName.trim()
        )
        dao.saveConfig(updated)
        apiService = ApiClientFactory.create(updated.serverUrl, credentialStore)
    }

    private suspend fun getApi(): BillingApiService {
        val existing = apiService
        if (existing != null) return existing
        val config = getOrCreateConfig()
        return ApiClientFactory.create(config.serverUrl, credentialStore).also { apiService = it }
    }

    suspend fun registerDevice(siteCode: String? = null): Result<DeviceConfigEntity> {
        return try {
            val config = getOrCreateConfig()
            val api = getApi()
            val req = RegisterDeviceRequest(
                deviceUuid = config.deviceUuid,
                name = config.deviceName.ifBlank { null },
                siteCode = siteCode?.ifBlank { null },
                androidVersion = Build.VERSION.RELEASE ?: "Unknown",
                sdkVersion = Build.VERSION.SDK_INT,
                manufacturer = Build.MANUFACTURER ?: "Unknown",
                model = Build.MODEL ?: "Unknown",
                appVersion = BuildConfig.VERSION_NAME,
                ipAddress = capabilityDetector.getLocalIpAddress()
            )
            val res = api.registerDevice(req)
            if (res.isSuccessful && res.body() != null) {
                val body = res.body()!!
                credentialStore.deviceId = body.deviceId
                credentialStore.deviceSecret = body.deviceSecret

                val updated = config.copy(
                    deviceId = body.deviceId,
                    pairingCode = body.pairingCode,
                    deviceStatus = body.status
                )
                dao.saveConfig(updated)
                Result.success(updated)
            } else {
                Result.failure(Exception("Register failed: ${res.code()} ${res.message()}"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun checkDeviceStatusAndSync(): Boolean {
        val config = dao.getConfig() ?: return false
        if (config.deviceId == null || credentialStore.deviceSecret == null) return false

        return try {
            val api = getApi()
            val meRes = api.getMe()
            if (meRes.isSuccessful && meRes.body() != null) {
                val me = meRes.body()!!
                val updated = config.copy(
                    siteId = me.siteId,
                    deviceName = me.name,
                    deviceStatus = me.status,
                    pairingCode = if (me.status == "ACTIVE") null else config.pairingCode,
                    defaultLockMode = me.defaultLockMode,
                    currentOverlayMode = me.currentOverlayMode
                )
                dao.saveConfig(updated)

                if (me.status == "ACTIVE") {
                    syncWithServer()
                    reportCapabilities(foregroundServiceActive = true)
                    flushPendingEvents()
                }
                true
            } else {
                false
            }
        } catch (e: Exception) {
            Log.w(TAG, "checkDeviceStatusAndSync failed: ${e.message}")
            false
        }
    }

    suspend fun syncWithServer(): Boolean {
        return try {
            val res = getApi().reconnect()
            if (res.isSuccessful && res.body() != null) {
                val body = res.body()!!
                timerEngine.updateServerTimeOffset(body.serverTime)
                timerEngine.syncWithServerSession(body.activeSession, body.currentOverlayMode)
                dao.getConfig()?.let {
                    val bc = body.bannerConfig
                    dao.saveConfig(
                        it.copy(
                            deviceStatus = body.deviceStatus,
                            defaultLockMode = body.defaultLockMode,
                            currentOverlayMode = body.currentOverlayMode,
                            lastServerSyncUtc = System.currentTimeMillis(),
                            bannerEnabled = bc?.enabled ?: it.bannerEnabled,
                            bannerInitialSeconds = bc?.initialShowSeconds ?: it.bannerInitialSeconds,
                            bannerReminderMinutes = bc?.reminderThresholdMinutes ?: it.bannerReminderMinutes,
                            bannerStartMessage = bc?.startMessage ?: it.bannerStartMessage,
                            bannerReminderMessage = bc?.reminderMessage ?: it.bannerReminderMessage
                        )
                    )
                }
                true
            } else false
        } catch (e: Exception) {
            Log.w(TAG, "syncWithServer failed (offline?): ${e.message}")
            false
        }
    }

    suspend fun reportCapabilities(foregroundServiceActive: Boolean) {
        try {
            val cap = capabilityDetector.detect(foregroundServiceActive)
            getApi().reportCapabilities(
                DeviceCapabilitiesRequest(
                    overlaySupported = cap.overlaySupported,
                    overlayPermissionGranted = cap.overlayPermissionGranted,
                    sleepSupported = cap.sleepSupported,
                    bootReceiverSupported = cap.bootReceiverSupported,
                    foregroundServiceActive = cap.foregroundServiceActive,
                    deviceOwnerActive = cap.deviceOwnerActive,
                    androidVersion = cap.androidVersion,
                    sdkVersion = cap.sdkVersion,
                    appVersion = cap.appVersion
                )
            )
        } catch (e: Exception) {
            Log.w(TAG, "reportCapabilities failed: ${e.message}")
        }
    }

    suspend fun sendHeartbeat() {
        val state = timerEngine.state.value
        val ip = capabilityDetector.getLocalIpAddress()

        // Publish over MQTT if connected
        if (mqttManager.connectionState.value) {
            mqttManager.publishHeartbeat(
                sessionId = state.sessionId,
                remainingSeconds = state.remainingSeconds,
                ipAddress = ip
            )
        }

        // Also send REST heartbeat for server time sync
        try {
            val res = getApi().sendHeartbeat(
                HeartbeatRequest(
                    sessionId = state.sessionId,
                    remainingSeconds = state.remainingSeconds,
                    foregroundServiceActive = true,
                    ipAddress = ip,
                    overlayMode = state.currentOverlayMode.name
                )
            )
            if (res.isSuccessful && res.body() != null) {
                timerEngine.updateServerTimeOffset(res.body()!!.serverTime)
            }
        } catch (_: Exception) {
            // Network offline — local timer continues unaffected
        }
    }

    suspend fun queueOrSendEvent(eventType: String, payload: Map<String, Any?> = emptyMap()) {
        try {
            val res = getApi().sendEvent(DeviceEventRequest(eventType, payload))
            if (res.isSuccessful) return
        } catch (_: Exception) {
        }
        // Save locally to Room for later sync
        dao.insertPendingEvent(
            PendingEventEntity(
                eventType = eventType,
                payloadJson = gson.toJson(payload),
                occurredAtUtc = System.currentTimeMillis()
            )
        )
    }

    suspend fun flushPendingEvents() {
        val pending = dao.getPendingEvents()
        for (event in pending) {
            try {
                @Suppress("UNCHECKED_CAST")
                val payload = gson.fromJson(event.payloadJson, Map::class.java) as? Map<String, Any?>
                val res = getApi().sendEvent(DeviceEventRequest(event.eventType, payload))
                if (res.isSuccessful) {
                    dao.deletePendingEvent(event.id)
                }
            } catch (_: Exception) {
                break // Still offline
            }
        }
    }

    suspend fun connectMqttIfActive() {
        val config = dao.getConfig() ?: return
        val deviceId = config.deviceId ?: return
        if (config.deviceStatus != "ACTIVE") return

        // Primary 1-URL / 1-Port realtime channel (works over HTTP/HTTPS on Coolify & Nginx)
        socketManager.connect(config.serverUrl, deviceId, config.siteId)

        // Optional MQTT channel when mqttHost is explicitly set on LAN
        if (config.mqttHost.isNotBlank()) {
            mqttManager.connect(
                host = config.mqttHost,
                port = config.mqttPort,
                siteId = config.siteId,
                deviceId = deviceId,
                username = credentialStore.mqttUsername,
                password = credentialStore.mqttPassword
            )
        }
    }

    suspend fun applyBannerConfigFromPayload(payload: Map<String, Any?>) {
        @Suppress("UNCHECKED_CAST")
        val bc = payload["bannerConfig"] as? Map<String, Any?> ?: return
        val current = dao.getConfig() ?: return
        dao.saveConfig(
            current.copy(
                bannerEnabled = (bc["enabled"] as? Boolean) ?: current.bannerEnabled,
                bannerInitialSeconds = (bc["initialShowSeconds"] as? Number)?.toInt() ?: current.bannerInitialSeconds,
                bannerReminderMinutes = (bc["reminderThresholdMinutes"] as? Number)?.toInt() ?: current.bannerReminderMinutes,
                bannerStartMessage = (bc["startMessage"] as? String) ?: current.bannerStartMessage,
                bannerReminderMessage = (bc["reminderMessage"] as? String) ?: current.bannerReminderMessage
            )
        )
    }

    companion object {
        private const val TAG = "AgentRepository"
    }
}
