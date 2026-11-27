package com.billingtimer.agent.data.remote.dto

data class RegisterDeviceRequest(
    val deviceUuid: String,
    val name: String?,
    val siteCode: String? = null,
    val androidVersion: String,
    val sdkVersion: Int,
    val manufacturer: String,
    val model: String,
    val appVersion: String,
    val ipAddress: String?
)

data class RegisterDeviceResponse(
    val deviceId: String,
    val deviceSecret: String,
    val pairingCode: String,
    val pairingExpiresAt: String,
    val status: String
)

data class DeviceMeResponse(
    val id: String,
    val siteId: String,
    val deviceUuid: String,
    val name: String,
    val status: String,
    val currentOverlayMode: String,
    val defaultLockMode: String
)

data class HeartbeatRequest(
    val sessionId: String? = null,
    val remainingSeconds: Int? = null,
    val foregroundServiceActive: Boolean = true,
    val ipAddress: String? = null,
    val overlayMode: String = "NORMAL"
)

data class HeartbeatResponse(
    val ok: Boolean,
    val serverTime: String
)

data class DeviceCapabilitiesRequest(
    val overlaySupported: Boolean,
    val overlayPermissionGranted: Boolean,
    val sleepSupported: Boolean,
    val bootReceiverSupported: Boolean,
    val foregroundServiceActive: Boolean,
    val deviceOwnerActive: Boolean,
    val androidVersion: String,
    val sdkVersion: Int,
    val appVersion: String
)

data class DeviceEventRequest(
    val eventType: String,
    val payload: Map<String, Any?>? = null
)

data class BannerConfigDto(
    val enabled: Boolean = true,
    val initialShowSeconds: Int = 15,
    val reminderThresholdMinutes: Int = 15,
    val startMessage: String = "Sesi dimulai. Selamat menikmati!",
    val reminderMessage: String = "Waktu hampir habis! Silakan hubungi kasir untuk perpanjangan."
)

data class ReconnectResponse(
    val serverTime: String,
    val deviceStatus: String,
    val currentOverlayMode: String,
    val defaultLockMode: String,
    val bannerConfig: BannerConfigDto? = null,
    val activeSession: RemoteSessionDto?
)

data class RemoteSessionDto(
    val id: String,
    val status: String,
    val startedAt: String?,
    val expiresAt: String?,
    val durationSeconds: Int,
    val remainingSeconds: Int?,
    val lockMode: String
)

data class MqttCommandMessage(
    val commandId: String,
    val commandType: String,
    val payload: Map<String, Any?>,
    val issuedAt: String,
    val expiresAt: String,
    val idempotencyKey: String
)

data class MqttAckMessage(
    val commandId: String,
    val idempotencyKey: String,
    val status: String, // RECEIVED, EXECUTED, FAILED
    val errorMessage: String? = null,
    val timestamp: String
)
