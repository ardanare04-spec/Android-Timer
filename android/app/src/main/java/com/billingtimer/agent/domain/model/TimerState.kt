package com.billingtimer.agent.domain.model

enum class AgentTimerStatus {
    IDLE,
    ACTIVE,
    PAUSED,
    EXPIRED,
    STOPPED
}

enum class OverlayLockMode {
    NORMAL,
    BLACK_SCREEN,
    SLEEP
}

data class TimerState(
    val sessionId: String? = null,
    val status: AgentTimerStatus = AgentTimerStatus.IDLE,
    val remainingSeconds: Int = 0,
    val totalDurationSeconds: Int = 0,
    val lockMode: OverlayLockMode = OverlayLockMode.BLACK_SCREEN,
    val currentOverlayMode: OverlayLockMode = OverlayLockMode.NORMAL,
    val isOffline: Boolean = false
)

data class DeviceCapabilitiesProfile(
    val androidVersion: String,
    val sdkVersion: Int,
    val manufacturer: String,
    val model: String,
    val appVersion: String,
    val overlaySupported: Boolean,
    val overlayPermissionGranted: Boolean,
    val sleepSupported: Boolean,
    val bootReceiverSupported: Boolean,
    val foregroundServiceActive: Boolean,
    val deviceOwnerActive: Boolean,
    val ipAddress: String?
)
