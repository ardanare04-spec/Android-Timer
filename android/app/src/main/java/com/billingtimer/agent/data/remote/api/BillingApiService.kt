package com.billingtimer.agent.data.remote.api

import com.billingtimer.agent.data.remote.dto.*
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST

interface BillingApiService {
    @POST("api/v1/devices/register")
    suspend fun registerDevice(@Body request: RegisterDeviceRequest): Response<RegisterDeviceResponse>

    @GET("api/v1/devices/me")
    suspend fun getMe(): Response<DeviceMeResponse>

    @POST("api/v1/devices/heartbeat")
    suspend fun sendHeartbeat(@Body request: HeartbeatRequest): Response<HeartbeatResponse>

    @POST("api/v1/devices/capabilities")
    suspend fun reportCapabilities(@Body request: DeviceCapabilitiesRequest): Response<Unit>

    @POST("api/v1/devices/reconnect")
    suspend fun reconnect(): Response<ReconnectResponse>

    @POST("api/v1/devices/events")
    suspend fun sendEvent(@Body request: DeviceEventRequest): Response<Unit>
}
