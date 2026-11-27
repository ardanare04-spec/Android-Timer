package com.billingtimer.agent.data.remote.api

import com.billingtimer.agent.data.local.SecureCredentialStore
import okhttp3.Interceptor
import okhttp3.Response

class DeviceAuthInterceptor(
    private val credentialStore: SecureCredentialStore
) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val original = chain.request()
        val builder = original.newBuilder()

        val deviceId = credentialStore.deviceId
        val deviceSecret = credentialStore.deviceSecret

        if (!deviceId.isNullOrBlank() && !deviceSecret.isNullOrBlank()) {
            builder.header("X-Device-Id", deviceId)
            builder.header("X-Device-Secret", deviceSecret)
        }

        return chain.proceed(builder.build())
    }
}
