package com.billingtimer.agent.domain.capability

import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import com.billingtimer.agent.BuildConfig
import com.billingtimer.agent.domain.model.DeviceCapabilitiesProfile
import com.billingtimer.agent.service.BootReceiver
import java.net.Inet4Address
import java.net.NetworkInterface

class DeviceCapabilityDetector(private val context: Context) {

    fun detect(foregroundServiceActive: Boolean = false): DeviceCapabilitiesProfile {
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
        val isDeviceOwner = try {
            dpm?.isDeviceOwnerApp(context.packageName) ?: false
        } catch (_: Exception) {
            false
        }

        val overlaySupported = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
        val overlayGranted = if (overlaySupported) {
            try {
                Settings.canDrawOverlays(context)
            } catch (_: Exception) {
                false
            }
        } else {
            true
        }

        // Sleep / lockNow is only reliably supported without root if app is Device Owner
        val sleepSupported = isDeviceOwner

        val bootReceiverState = try {
            val component = ComponentName(context, BootReceiver::class.java)
            val setting = context.packageManager.getComponentEnabledSetting(component)
            setting != PackageManager.COMPONENT_ENABLED_STATE_DISABLED
        } catch (_: Exception) {
            true
        }

        return DeviceCapabilitiesProfile(
            androidVersion = Build.VERSION.RELEASE ?: "Unknown",
            sdkVersion = Build.VERSION.SDK_INT,
            manufacturer = Build.MANUFACTURER ?: "Unknown",
            model = Build.MODEL ?: "Unknown",
            appVersion = BuildConfig.VERSION_NAME,
            overlaySupported = overlaySupported,
            overlayPermissionGranted = overlayGranted,
            sleepSupported = sleepSupported,
            bootReceiverSupported = bootReceiverState,
            foregroundServiceActive = foregroundServiceActive,
            deviceOwnerActive = isDeviceOwner,
            ipAddress = getLocalIpAddress()
        )
    }

    fun getLocalIpAddress(): String? {
        return try {
            NetworkInterface.getNetworkInterfaces()?.toList()?.flatMap { iface ->
                iface.inetAddresses.toList()
            }?.firstOrNull { addr ->
                !addr.isLoopbackAddress && addr is Inet4Address
            }?.hostAddress
        } catch (_: Exception) {
            null
        }
    }
}
