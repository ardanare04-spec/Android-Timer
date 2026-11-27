package com.billingtimer.agent.data.local.entity

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "command_deduplication")
data class CommandDeduplicationEntity(
    @PrimaryKey val idempotencyKey: String,
    val commandType: String,
    val executedAtUtc: Long,
    val expiresAtUtc: Long
)
