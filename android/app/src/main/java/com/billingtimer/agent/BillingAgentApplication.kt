package com.billingtimer.agent

import android.app.Application
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import com.billingtimer.agent.data.local.BillingDatabase
import com.billingtimer.agent.data.local.SecureCredentialStore
import com.billingtimer.agent.data.remote.mqtt.MqttManager
import com.billingtimer.agent.data.remote.ws.DeviceSocketManager
import com.billingtimer.agent.data.repository.AgentRepository
import com.billingtimer.agent.domain.capability.DeviceCapabilityDetector
import com.billingtimer.agent.domain.timer.TimerEngine
import com.billingtimer.agent.service.SyncWorker
import java.util.concurrent.TimeUnit

class BillingAgentApplication : Application() {

    lateinit var database: BillingDatabase
        private set
    lateinit var credentialStore: SecureCredentialStore
        private set
    lateinit var capabilityDetector: DeviceCapabilityDetector
        private set
    lateinit var mqttManager: MqttManager
        private set
    lateinit var socketManager: DeviceSocketManager
        private set
    lateinit var timerEngine: TimerEngine
        private set
    lateinit var repository: AgentRepository
        private set

    override fun onCreate() {
        super.onCreate()
        database = BillingDatabase.getInstance(this)
        credentialStore = SecureCredentialStore(this)
        capabilityDetector = DeviceCapabilityDetector(this)
        mqttManager = MqttManager()
        socketManager = DeviceSocketManager()
        timerEngine = TimerEngine(database.billingDao())
        repository = AgentRepository(
            dao = database.billingDao(),
            credentialStore = credentialStore,
            capabilityDetector = capabilityDetector,
            mqttManager = mqttManager,
            socketManager = socketManager,
            timerEngine = timerEngine
        )

        schedulePeriodicSync()
    }

    private fun schedulePeriodicSync() {
        val constraints = Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build()

        val workRequest = PeriodicWorkRequestBuilder<SyncWorker>(15, TimeUnit.MINUTES)
            .setConstraints(constraints)
            .build()

        WorkManager.getInstance(this).enqueueUniquePeriodicWork(
            "BillingAgentSync",
            ExistingPeriodicWorkPolicy.KEEP,
            workRequest
        )
    }
}
