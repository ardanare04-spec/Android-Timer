package com.billingtimer.agent.service

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import com.billingtimer.agent.BillingAgentApplication

class SyncWorker(
    appContext: Context,
    workerParams: WorkerParameters
) : CoroutineWorker(appContext, workerParams) {

    override suspend fun doWork(): Result {
        val app = applicationContext as BillingAgentApplication
        TimerAgentService.start(applicationContext)
        app.repository.flushPendingEvents()
        val synced = app.repository.checkDeviceStatusAndSync()
        return if (synced) Result.success() else Result.retry()
    }
}
