package com.billingtimer.agent.presentation

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.billingtimer.agent.BillingAgentApplication
import com.billingtimer.agent.data.local.entity.DeviceConfigEntity
import com.billingtimer.agent.domain.model.DeviceCapabilitiesProfile
import com.billingtimer.agent.domain.model.TimerState
import com.billingtimer.agent.service.TimerAgentService
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

class AgentViewModel(application: Application) : AndroidViewModel(application) {
    private val app = application as BillingAgentApplication
    private val repo = app.repository

    val config: StateFlow<DeviceConfigEntity?> = repo.observeConfig()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), null)

    val timerState: StateFlow<TimerState> = app.timerEngine.state

    val mqttConnected: StateFlow<Boolean> = combine(
        app.socketManager.connectionState,
        app.mqttManager.connectionState
    ) { ws, mqtt -> ws || mqtt }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), false)

    private val _capabilities = MutableStateFlow(app.capabilityDetector.detect(true))
    val capabilities: StateFlow<DeviceCapabilitiesProfile> = _capabilities.asStateFlow()

    private val _statusMessage = MutableStateFlow<String?>(null)
    val statusMessage: StateFlow<String?> = _statusMessage.asStateFlow()

    private val _isLoading = MutableStateFlow(false)
    val isLoading: StateFlow<Boolean> = _isLoading.asStateFlow()

    init {
        viewModelScope.launch {
            repo.getOrCreateConfig()
            TimerAgentService.start(app)
        }
    }

    fun refreshCapabilities() {
        _capabilities.value = app.capabilityDetector.detect(true)
        viewModelScope.launch {
            repo.reportCapabilities(true)
        }
    }

    fun registerDevice(serverUrl: String, deviceName: String, siteCode: String) {
        viewModelScope.launch {
            _isLoading.value = true
            _statusMessage.value = null
            // Save serverUrl; clear mqttHost so 1-URL WebSocket is used by default
            repo.saveServerSettings(serverUrl, "", 1883, deviceName)
            val result = repo.registerDevice(siteCode)
            result.onSuccess {
                _statusMessage.value = "Registered! Pairing Code: ${it.pairingCode}"
                TimerAgentService.start(app, TimerAgentService.ACTION_RECONNECT_MQTT)
            }.onFailure {
                _statusMessage.value = "Error: ${it.message}"
            }
            _isLoading.value = false
        }
    }

    fun checkApprovalAndSync() {
        viewModelScope.launch {
            _isLoading.value = true
            val ok = repo.checkDeviceStatusAndSync()
            if (ok) {
                repo.connectMqttIfActive()
                _statusMessage.value = "Synced with server"
            } else {
                _statusMessage.value = "Server unreachable or pending approval"
            }
            _isLoading.value = false
        }
    }
}
