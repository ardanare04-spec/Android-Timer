package com.billingtimer.agent.data.local.entity

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "sessions")
data class SessionEntity(
    @PrimaryKey val sessionId: String,
    val status: String, // ACTIVE, PAUSED, EXPIRED, STOPPED
    val startedAtUtc: Long,
    val expiresAtUtc: Long?,
    val durationSeconds: Int,
    val remainingSecondsSnapshot: Int,
    val lockMode: String, // NORMAL, BLACK_SCREEN, SLEEP
    val elapsedRealtimeAnchorMs: Long,
    val lastUpdatedUtc: Long
)
