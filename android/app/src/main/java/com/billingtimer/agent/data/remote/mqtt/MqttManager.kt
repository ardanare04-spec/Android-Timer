package com.billingtimer.agent.data.remote.mqtt

import android.util.Log
import com.billingtimer.agent.data.remote.dto.MqttAckMessage
import com.billingtimer.agent.data.remote.dto.MqttCommandMessage
import com.google.gson.Gson
import com.hivemq.client.mqtt.MqttClient
import com.hivemq.client.mqtt.datatypes.MqttQos
import com.hivemq.client.mqtt.mqtt3.Mqtt3AsyncClient
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import java.nio.charset.StandardCharsets
import java.time.Instant
import java.util.concurrent.TimeUnit

class MqttManager {
    private val gson = Gson()
    private var client: Mqtt3AsyncClient? = null

    private val _connectionState = MutableStateFlow(false)
    val connectionState: StateFlow<Boolean> = _connectionState.asStateFlow()

    private val _incomingCommands = MutableSharedFlow<MqttCommandMessage>(extraBufferCapacity = 32)
    val incomingCommands: SharedFlow<MqttCommandMessage> = _incomingCommands.asSharedFlow()

    private var currentSiteId: String = "default"
    private var currentDeviceId: String = ""

    fun connect(
        host: String,
        port: Int,
        siteId: String,
        deviceId: String,
        username: String?,
        password: String?
    ) {
        disconnect()
        currentSiteId = siteId
        currentDeviceId = deviceId

        val builder = MqttClient.builder()
            .useMqttVersion3()
            .identifier("android-$deviceId")
            .serverHost(host)
            .serverPort(port)
            .automaticReconnect()
                .initialDelay(2, TimeUnit.SECONDS)
                .maxDelay(30, TimeUnit.SECONDS)
                .applyAutomaticReconnect()
            .addConnectedListener {
                Log.i(TAG, "MQTT connected to $host:$port")
                _connectionState.value = true
                subscribeTopics()
            }
            .addDisconnectedListener { ctx ->
                Log.w(TAG, "MQTT disconnected: ${ctx.cause.message}")
                _connectionState.value = false
            }

        val mqttClient = builder.buildAsync()
        client = mqttClient

        val connectBuilder = mqttClient.connectWith()
            .cleanSession(true)
            .keepAlive(60)

        if (!username.isNullOrBlank() && !password.isNullOrBlank()) {
            connectBuilder
                .simpleAuth()
                .username(username)
                .password(password.toByteArray(StandardCharsets.UTF_8))
                .applySimpleAuth()
        }

        connectBuilder.send().whenComplete { _, throwable ->
            if (throwable != null) {
                Log.e(TAG, "MQTT initial connect failed: ${throwable.message}")
                _connectionState.value = false
            }
        }
    }

    private fun subscribeTopics() {
        val c = client ?: return
        val commandTopic = "billing/$currentSiteId/devices/$currentDeviceId/commands"
        val sessionTopic = "billing/$currentSiteId/devices/$currentDeviceId/session"
        val configTopic = "billing/$currentSiteId/devices/$currentDeviceId/config"

        listOf(commandTopic, sessionTopic, configTopic).forEach { topic ->
            c.subscribeWith()
                .topicFilter(topic)
                .qos(MqttQos.AT_LEAST_ONCE) // QoS 1
                .callback { publish ->
                    val payloadStr = String(publish.payloadAsBytes, StandardCharsets.UTF_8)
                    handleIncoming(topic, payloadStr)
                }
                .send()
                .whenComplete { _, err ->
                    if (err != null) {
                        Log.e(TAG, "Subscribe failed for $topic: ${err.message}")
                    } else {
                        Log.i(TAG, "Subscribed to $topic")
                    }
                }
        }
    }

    private fun handleIncoming(topic: String, json: String) {
        try {
            if (topic.endsWith("/commands")) {
                val cmd = gson.fromJson(json, MqttCommandMessage::class.java)
                if (cmd != null) {
                    _incomingCommands.tryEmit(cmd)
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to parse MQTT message on $topic: ${e.message}")
        }
    }

    fun publishAck(commandId: String, idempotencyKey: String, status: String, errorMessage: String? = null) {
        val ack = MqttAckMessage(
            commandId = commandId,
            idempotencyKey = idempotencyKey,
            status = status,
            errorMessage = errorMessage,
            timestamp = Instant.now().toString()
        )
        publish("billing/$currentSiteId/devices/$currentDeviceId/ack", gson.toJson(ack))
    }

    fun publishHeartbeat(sessionId: String?, remainingSeconds: Int?, ipAddress: String?) {
        val payload = mapOf(
            "sessionId" to sessionId,
            "remainingSeconds" to remainingSeconds,
            "foregroundServiceActive" to true,
            "ipAddress" to ipAddress,
            "timestamp" to Instant.now().toString()
        )
        publish("billing/$currentSiteId/devices/$currentDeviceId/heartbeat", gson.toJson(payload))
    }

    fun publishEvent(eventType: String, payload: Map<String, Any?> = emptyMap()) {
        val body = mapOf(
            "eventType" to eventType,
            "payload" to payload,
            "occurredAt" to Instant.now().toString()
        )
        publish("billing/$currentSiteId/devices/$currentDeviceId/events", gson.toJson(body))
    }

    private fun publish(topic: String, json: String) {
        val c = client ?: return
        if (!_connectionState.value) return
        c.publishWith()
            .topic(topic)
            .qos(MqttQos.AT_LEAST_ONCE) // QoS 1
            .retain(false)
            .payload(json.toByteArray(StandardCharsets.UTF_8))
            .send()
    }

    fun disconnect() {
        try {
            client?.disconnect()
        } catch (_: Exception) {
        }
        client = null
        _connectionState.value = false
    }

    companion object {
        private const val TAG = "MqttManager"
    }
}
