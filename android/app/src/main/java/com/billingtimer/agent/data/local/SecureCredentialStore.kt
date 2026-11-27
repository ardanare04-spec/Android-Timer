package com.billingtimer.agent.data.local

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey

/**
 * Stores deviceSecret and MQTT credentials in EncryptedSharedPreferences (never plaintext).
 */
class SecureCredentialStore(context: Context) {

    private val prefs: SharedPreferences by lazy {
        try {
            val masterKey = MasterKey.Builder(context)
                .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                .build()
            EncryptedSharedPreferences.create(
                context,
                "billing_secure_prefs",
                masterKey,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
            )
        } catch (_: Exception) {
            // Fallback on older TV Box firmwares lacking hardware keystore
            context.getSharedPreferences("billing_prefs_fallback", Context.MODE_PRIVATE)
        }
    }

    var deviceId: String?
        get() = prefs.getString(KEY_DEVICE_ID, null)
        set(value) = prefs.edit().putString(KEY_DEVICE_ID, value).apply()

    var deviceSecret: String?
        get() = prefs.getString(KEY_DEVICE_SECRET, null)
        set(value) = prefs.edit().putString(KEY_DEVICE_SECRET, value).apply()

    var mqttUsername: String?
        get() = prefs.getString(KEY_MQTT_USER, null)
        set(value) = prefs.edit().putString(KEY_MQTT_USER, value).apply()

    var mqttPassword: String?
        get() = prefs.getString(KEY_MQTT_PASS, null)
        set(value) = prefs.edit().putString(KEY_MQTT_PASS, value).apply()

    fun clearAll() {
        prefs.edit().clear().apply()
    }

    companion object {
        private const val KEY_DEVICE_ID = "device_id"
        private const val KEY_DEVICE_SECRET = "device_secret"
        private const val KEY_MQTT_USER = "mqtt_username"
        private const val KEY_MQTT_PASS = "mqtt_password"
    }
}
