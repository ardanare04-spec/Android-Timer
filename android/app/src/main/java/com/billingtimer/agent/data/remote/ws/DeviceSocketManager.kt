package com.billingtimer.agent.data.remote.ws

import android.util.Log
import com.billingtimer.agent.data.remote.dto.MqttCommandMessage
import com.google.gson.Gson
import io.socket.client.IO
import io.socket.client.Socket
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import org.json.JSONObject
import java.net.URI

/**
 * Socket.IO client connecting to {serverUrl}/ws?deviceId={deviceId}.
 * Allows Android TV Box to work over a single HTTP/HTTPS URL (1-port Coolify/Nginx).
 */
class DeviceSocketManager {
    private val gson = Gson()
    private var socket: Socket? = null

    private val _connectionState = MutableStateFlow(false)
    val connectionState: StateFlow<Boolean> = _connectionState.asStateFlow()

    private val _incomingCommands = MutableSharedFlow<MqttCommandMessage>(extraBufferCapacity = 32)
    val incomingCommands: SharedFlow<MqttCommandMessage> = _incomingCommands.asSharedFlow()

    fun connect(serverUrl: String, deviceId: String, siteId: String = "default") {
        disconnect()
        try {
            val base = serverUrl.trimEnd('/')
            val opts = IO.Options.builder()
                .setQuery("deviceId=$deviceId&siteId=$siteId")
                .setReconnection(true)
                .setReconnectionDelay(2000)
                .setReconnectionDelayMax(30000)
                .setTransports(arrayOf("websocket", "polling"))
                .build()

            val s = IO.socket(URI.create("$base/ws"), opts)
            socket = s

            s.on(Socket.EVENT_CONNECT) {
                Log.i(TAG, "WebSocket connected to $base/ws")
                _connectionState.value = true
            }
            s.on(Socket.EVENT_DISCONNECT) {
                Log.w(TAG, "WebSocket disconnected")
                _connectionState.value = false
            }
            s.on(Socket.EVENT_CONNECT_ERROR) { args ->
                Log.w(TAG, "WebSocket connect error: ${args.firstOrNull()}")
                _connectionState.value = false
            }
            s.on("device:command") { args ->
                val raw = args.firstOrNull() ?: return@on
                try {
                    val jsonStr = when (raw) {
                        is JSONObject -> raw.toString()
                        else -> raw.toString()
                    }
                    val cmd = gson.fromJson(jsonStr, MqttCommandMessage::class.java)
                    if (cmd != null) {
                        _incomingCommands.tryEmit(cmd)
                    }
                } catch (e: Exception) {
                    Log.e(TAG, "Failed to parse device:command: ${e.message}")
                }
            }

            s.connect()
        } catch (e: Exception) {
            Log.e(TAG, "WebSocket setup failed: ${e.message}")
            _connectionState.value = false
        }
    }

    fun disconnect() {
        try {
            socket?.disconnect()
            socket?.off()
        } catch (_: Exception) {
        }
        socket = null
        _connectionState.value = false
    }

    companion object {
        private const val TAG = "DeviceSocketManager"
    }
}
