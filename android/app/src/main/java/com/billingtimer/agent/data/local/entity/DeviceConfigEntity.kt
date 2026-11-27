package com.billingtimer.agent.data.local.entity

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "device_config")
data class DeviceConfigEntity(
    @PrimaryKey val id: Int = 1,
    val serverUrl: String,
    val mqttHost: String,
    val mqttPort: Int = 1883,
    val deviceId: String? = null,
    val deviceUuid: String,
    val siteId: String = "default",
    val deviceName: String = "",
    val pairingCode: String? = null,
    val deviceStatus: String = "UNREGISTERED", // UNREGISTERED, PENDING, ACTIVE, BANNED
    val defaultLockMode: String = "BLACK_SCREEN",
    val currentOverlayMode: String = "NORMAL",
    val heartbeatIntervalSec: Int = 30,
    val lastServerSyncUtc: Long = 0L,
    val serverTimeOffsetMs: Long = 0L,
    val bannerEnabled: Boolean = true,
    val bannerInitialSeconds: Int = 15,
    val bannerReminderMinutes: Int = 15,
    val bannerStartMessage: String = "Sesi dimulai. Selamat menikmati!",
    val bannerReminderMessage: String = "Waktu hampir habis! Silakan hubungi kasir untuk perpanjangan."
)
