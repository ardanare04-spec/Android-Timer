package com.billingtimer.agent.data.local.dao

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import com.billingtimer.agent.data.local.entity.CommandDeduplicationEntity
import com.billingtimer.agent.data.local.entity.DeviceConfigEntity
import com.billingtimer.agent.data.local.entity.PendingEventEntity
import com.billingtimer.agent.data.local.entity.SessionEntity
import kotlinx.coroutines.flow.Flow

@Dao
interface BillingDao {
    // Device Config
    @Query("SELECT * FROM device_config WHERE id = 1")
    fun observeConfig(): Flow<DeviceConfigEntity?>

    @Query("SELECT * FROM device_config WHERE id = 1")
    suspend fun getConfig(): DeviceConfigEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun saveConfig(config: DeviceConfigEntity)

    // Sessions (cache for recovery & offline countdown)
    @Query("SELECT * FROM sessions WHERE status IN ('ACTIVE', 'PAUSED') ORDER BY lastUpdatedUtc DESC LIMIT 1")
    fun observeActiveSession(): Flow<SessionEntity?>

    @Query("SELECT * FROM sessions WHERE status IN ('ACTIVE', 'PAUSED') ORDER BY lastUpdatedUtc DESC LIMIT 1")
    suspend fun getActiveSession(): SessionEntity?

    @Query("SELECT * FROM sessions WHERE sessionId = :sessionId")
    suspend fun getSession(sessionId: String): SessionEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun saveSession(session: SessionEntity)

    @Query("UPDATE sessions SET status = 'STOPPED' WHERE status IN ('ACTIVE', 'PAUSED') AND sessionId != :keepSessionId")
    suspend fun clearOtherActiveSessions(keepSessionId: String)

    // Pending Events (offline queue)
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertPendingEvent(event: PendingEventEntity)

    @Query("SELECT * FROM pending_events ORDER BY occurredAtUtc ASC LIMIT 50")
    suspend fun getPendingEvents(): List<PendingEventEntity>

    @Query("DELETE FROM pending_events WHERE id = :id")
    suspend fun deletePendingEvent(id: Long)

    // Command Deduplication
    @Query("SELECT * FROM command_deduplication WHERE idempotencyKey = :key LIMIT 1")
    suspend fun findDedupKey(key: String): CommandDeduplicationEntity?

    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insertDedupKey(entry: CommandDeduplicationEntity)

    @Query("DELETE FROM command_deduplication WHERE expiresAtUtc < :nowUtc")
    suspend fun purgeExpiredDedupKeys(nowUtc: Long)
}
