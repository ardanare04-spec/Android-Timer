package com.billingtimer.agent.domain.timer

import android.os.SystemClock
import android.util.Log
import com.billingtimer.agent.data.local.dao.BillingDao
import com.billingtimer.agent.data.local.entity.CommandDeduplicationEntity
import com.billingtimer.agent.data.local.entity.PendingEventEntity
import com.billingtimer.agent.data.local.entity.SessionEntity
import com.billingtimer.agent.data.remote.dto.MqttCommandMessage
import com.billingtimer.agent.data.remote.dto.RemoteSessionDto
import com.billingtimer.agent.domain.model.AgentTimerStatus
import com.billingtimer.agent.domain.model.OverlayLockMode
import com.billingtimer.agent.domain.model.TimerState
import com.google.gson.Gson
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.time.Instant

/**
 * Server-authoritative timer engine.
 * Uses UTC timestamps + SystemClock.elapsedRealtime() anchor so countdown cannot be
 * bypassed by changing system wall clock and continues accurately when offline.
 */
class TimerEngine(
    private val dao: BillingDao,
    private val elapsedRealtimeProvider: () -> Long = { SystemClock.elapsedRealtime() },
    private val utcNowMsProvider: () -> Long = { System.currentTimeMillis() }
) {
    private val gson = Gson()
    private val _state = MutableStateFlow(TimerState())
    val state: StateFlow<TimerState> = _state.asStateFlow()

    private var serverTimeOffsetMs: Long = 0L
    private var activeAnchorElapsedMs: Long = 0L
    private var activeAnchorRemainingSec: Int = 0

    fun updateServerTimeOffset(serverTimeIso: String) {
        try {
            val serverMs = Instant.parse(serverTimeIso).toEpochMilli()
            serverTimeOffsetMs = serverMs - utcNowMsProvider()
        } catch (e: Exception) {
            Log.w(TAG, "Failed to parse serverTime: $serverTimeIso")
        }
    }

    /**
     * Restore persisted session from Room on app start or device reboot.
     */
    suspend fun restoreFromCache() {
        val cached = dao.getActiveSession()
        if (cached == null) {
            val savedOverlay = dao.getConfig()?.currentOverlayMode
            if (savedOverlay != null) {
                _state.value = _state.value.copy(currentOverlayMode = parseLockMode(savedOverlay))
            }
            return
        }
        val lockMode = parseLockMode(cached.lockMode)

        when (cached.status) {
            "ACTIVE" -> {
                val expiresAt = cached.expiresAtUtc ?: return
                val adjustedNow = utcNowMsProvider() + serverTimeOffsetMs
                val remaining = ((expiresAt - adjustedNow) / 1000L).toInt().coerceAtLeast(0)

                if (remaining <= 0) {
                    markExpiredLocally(cached)
                } else {
                    activeAnchorElapsedMs = elapsedRealtimeProvider()
                    activeAnchorRemainingSec = remaining
                    _state.value = TimerState(
                        sessionId = cached.sessionId,
                        status = AgentTimerStatus.ACTIVE,
                        remainingSeconds = remaining,
                        totalDurationSeconds = cached.durationSeconds,
                        lockMode = lockMode,
                        currentOverlayMode = OverlayLockMode.NORMAL
                    )
                }
            }
            "PAUSED" -> {
                _state.value = TimerState(
                    sessionId = cached.sessionId,
                    status = AgentTimerStatus.PAUSED,
                    remainingSeconds = cached.remainingSecondsSnapshot,
                    totalDurationSeconds = cached.durationSeconds,
                    lockMode = lockMode,
                    currentOverlayMode = OverlayLockMode.NORMAL
                )
            }
        }
    }

    /**
     * Sync with authoritative session from /api/v1/devices/reconnect.
     */
    suspend fun syncWithServerSession(remote: RemoteSessionDto?, currentOverlayMode: String) {
        if (remote == null) {
            val current = _state.value
            if (current.status == AgentTimerStatus.ACTIVE || current.status == AgentTimerStatus.PAUSED) {
                // Server says no active session
                _state.value = TimerState(
                    status = AgentTimerStatus.IDLE,
                    currentOverlayMode = parseLockMode(currentOverlayMode)
                )
            } else {
                _state.value = _state.value.copy(currentOverlayMode = parseLockMode(currentOverlayMode))
            }
            return
        }

        val lockMode = parseLockMode(remote.lockMode)
        val startedAtMs = remote.startedAt?.let { parseIsoMs(it) } ?: utcNowMsProvider()
        val expiresAtMs = remote.expiresAt?.let { parseIsoMs(it) }
        val adjustedNow = utcNowMsProvider() + serverTimeOffsetMs

        when (remote.status) {
            "ACTIVE" -> {
                val remaining = if (expiresAtMs != null) {
                    ((expiresAtMs - adjustedNow) / 1000L).toInt().coerceAtLeast(0)
                } else {
                    remote.remainingSeconds ?: 0
                }
                val entity = SessionEntity(
                    sessionId = remote.id,
                    status = "ACTIVE",
                    startedAtUtc = startedAtMs,
                    expiresAtUtc = expiresAtMs,
                    durationSeconds = remote.durationSeconds,
                    remainingSecondsSnapshot = remaining,
                    lockMode = lockMode.name,
                    elapsedRealtimeAnchorMs = elapsedRealtimeProvider(),
                    lastUpdatedUtc = adjustedNow
                )
                dao.saveSession(entity)
                dao.clearOtherActiveSessions(remote.id)

                if (remaining <= 0) {
                    markExpiredLocally(entity)
                } else {
                    activeAnchorElapsedMs = elapsedRealtimeProvider()
                    activeAnchorRemainingSec = remaining
                    _state.value = TimerState(
                        sessionId = remote.id,
                        status = AgentTimerStatus.ACTIVE,
                        remainingSeconds = remaining,
                        totalDurationSeconds = remote.durationSeconds,
                        lockMode = lockMode,
                        currentOverlayMode = OverlayLockMode.NORMAL
                    )
                }
            }
            "PAUSED" -> {
                val rem = remote.remainingSeconds ?: 0
                val entity = SessionEntity(
                    sessionId = remote.id,
                    status = "PAUSED",
                    startedAtUtc = startedAtMs,
                    expiresAtUtc = null,
                    durationSeconds = remote.durationSeconds,
                    remainingSecondsSnapshot = rem,
                    lockMode = lockMode.name,
                    elapsedRealtimeAnchorMs = elapsedRealtimeProvider(),
                    lastUpdatedUtc = adjustedNow
                )
                dao.saveSession(entity)
                _state.value = TimerState(
                    sessionId = remote.id,
                    status = AgentTimerStatus.PAUSED,
                    remainingSeconds = rem,
                    totalDurationSeconds = remote.durationSeconds,
                    lockMode = lockMode,
                    currentOverlayMode = OverlayLockMode.NORMAL
                )
            }
        }
    }

    /**
     * Process an incoming MQTT command with idempotency & expiration check.
     * Returns Pair(success, errorMessage).
     */
    suspend fun handleCommand(cmd: MqttCommandMessage): Pair<Boolean, String?> {
        val nowMs = utcNowMsProvider() + serverTimeOffsetMs

        // 1. Check command expiration
        val expiresMs = parseIsoMs(cmd.expiresAt)
        if (expiresMs != null && expiresMs < nowMs) {
            return Pair(false, "Command expired")
        }

        // 2. Check idempotency deduplication
        if (dao.findDedupKey(cmd.idempotencyKey) != null) {
            Log.i(TAG, "Duplicate command ignored: ${cmd.idempotencyKey}")
            return Pair(true, null) // Already executed
        }

        return try {
            val payload = cmd.payload
            when (cmd.commandType) {
                "START_SESSION" -> {
                    val sessionId = payload["sessionId"] as? String ?: return Pair(false, "Missing sessionId")
                    val expiresAtStr = payload["expiresAt"] as? String ?: return Pair(false, "Missing expiresAt")
                    val startedAtStr = payload["startedAt"] as? String
                    val duration = (payload["durationSeconds"] as? Number)?.toInt() ?: 0
                    val lockMode = parseLockMode(payload["lockMode"] as? String)

                    val expiresAtMs = parseIsoMs(expiresAtStr) ?: return Pair(false, "Invalid expiresAt")
                    val startedAtMs = startedAtStr?.let { parseIsoMs(it) } ?: nowMs
                    val remaining = ((expiresAtMs - nowMs) / 1000L).toInt().coerceAtLeast(0)

                    val entity = SessionEntity(
                        sessionId = sessionId,
                        status = "ACTIVE",
                        startedAtUtc = startedAtMs,
                        expiresAtUtc = expiresAtMs,
                        durationSeconds = duration,
                        remainingSecondsSnapshot = remaining,
                        lockMode = lockMode.name,
                        elapsedRealtimeAnchorMs = elapsedRealtimeProvider(),
                        lastUpdatedUtc = nowMs
                    )
                    dao.saveSession(entity)
                    dao.clearOtherActiveSessions(sessionId)

                    activeAnchorElapsedMs = elapsedRealtimeProvider()
                    activeAnchorRemainingSec = remaining
                    _state.value = TimerState(
                        sessionId = sessionId,
                        status = AgentTimerStatus.ACTIVE,
                        remainingSeconds = remaining,
                        totalDurationSeconds = duration,
                        lockMode = lockMode,
                        currentOverlayMode = OverlayLockMode.NORMAL
                    )
                }

                "PAUSE_SESSION" -> {
                    val sessionId = payload["sessionId"] as? String ?: return Pair(false, "Missing sessionId")
                    val rem = (payload["remainingSeconds"] as? Number)?.toInt() ?: _state.value.remainingSeconds
                    val existing = dao.getSession(sessionId)
                    if (existing != null) {
                        dao.saveSession(
                            existing.copy(
                                status = "PAUSED",
                                expiresAtUtc = null,
                                remainingSecondsSnapshot = rem,
                                lastUpdatedUtc = nowMs
                            )
                        )
                    }
                    _state.value = _state.value.copy(
                        sessionId = sessionId,
                        status = AgentTimerStatus.PAUSED,
                        remainingSeconds = rem
                    )
                }

                "RESUME_SESSION" -> {
                    val sessionId = payload["sessionId"] as? String ?: return Pair(false, "Missing sessionId")
                    val expiresAtStr = payload["expiresAt"] as? String ?: return Pair(false, "Missing expiresAt")
                    val expiresAtMs = parseIsoMs(expiresAtStr) ?: return Pair(false, "Invalid expiresAt")
                    val remaining = ((expiresAtMs - nowMs) / 1000L).toInt().coerceAtLeast(0)

                    val existing = dao.getSession(sessionId)
                    if (existing != null) {
                        dao.saveSession(
                            existing.copy(
                                status = "ACTIVE",
                                expiresAtUtc = expiresAtMs,
                                remainingSecondsSnapshot = remaining,
                                elapsedRealtimeAnchorMs = elapsedRealtimeProvider(),
                                lastUpdatedUtc = nowMs
                            )
                        )
                    }
                    activeAnchorElapsedMs = elapsedRealtimeProvider()
                    activeAnchorRemainingSec = remaining
                    _state.value = _state.value.copy(
                        sessionId = sessionId,
                        status = AgentTimerStatus.ACTIVE,
                        remainingSeconds = remaining,
                        currentOverlayMode = OverlayLockMode.NORMAL
                    )
                }

                "EXTEND_SESSION" -> {
                    val sessionId = payload["sessionId"] as? String ?: return Pair(false, "Missing sessionId")
                    val expiresAtStr = payload["expiresAt"] as? String
                    val addSec = (payload["additionalSeconds"] as? Number)?.toInt() ?: 0
                    val existing = dao.getSession(sessionId)

                    if (_state.value.status == AgentTimerStatus.ACTIVE && expiresAtStr != null) {
                        val expiresAtMs = parseIsoMs(expiresAtStr) ?: return Pair(false, "Invalid expiresAt")
                        val remaining = ((expiresAtMs - nowMs) / 1000L).toInt().coerceAtLeast(0)
                        if (existing != null) {
                            dao.saveSession(
                                existing.copy(
                                    expiresAtUtc = expiresAtMs,
                                    remainingSecondsSnapshot = remaining,
                                    elapsedRealtimeAnchorMs = elapsedRealtimeProvider(),
                                    lastUpdatedUtc = nowMs
                                )
                            )
                        }
                        activeAnchorElapsedMs = elapsedRealtimeProvider()
                        activeAnchorRemainingSec = remaining
                        _state.value = _state.value.copy(remainingSeconds = remaining)
                    } else {
                        val newRem = _state.value.remainingSeconds + addSec
                        if (existing != null) {
                            dao.saveSession(existing.copy(remainingSecondsSnapshot = newRem, lastUpdatedUtc = nowMs))
                        }
                        _state.value = _state.value.copy(remainingSeconds = newRem)
                    }
                }

                "STOP_SESSION" -> {
                    val sessionId = payload["sessionId"] as? String
                    if (sessionId != null) {
                        dao.getSession(sessionId)?.let {
                            dao.saveSession(it.copy(status = "STOPPED", remainingSecondsSnapshot = 0, lastUpdatedUtc = nowMs))
                        }
                    }
                    _state.value = TimerState(
                        status = AgentTimerStatus.STOPPED,
                        remainingSeconds = 0,
                        currentOverlayMode = OverlayLockMode.NORMAL
                    )
                }

                "LOCK_SCREEN" -> {
                    val lockMode = parseLockMode(payload["lockMode"] as? String)
                    _state.value = _state.value.copy(
                        currentOverlayMode = lockMode
                    )
                }

                "UNLOCK_SCREEN" -> {
                    _state.value = _state.value.copy(
                        currentOverlayMode = OverlayLockMode.NORMAL
                    )
                }

                "SET_LOCK_MODE" -> {
                    val lockMode = parseLockMode(payload["lockMode"] as? String)
                    _state.value = _state.value.copy(lockMode = lockMode)
                }
            }

            // Record deduplication key (24h TTL)
            dao.insertDedupKey(
                CommandDeduplicationEntity(
                    idempotencyKey = cmd.idempotencyKey,
                    commandType = cmd.commandType,
                    executedAtUtc = nowMs,
                    expiresAtUtc = nowMs + 24 * 60 * 60 * 1000L
                )
            )
            dao.purgeExpiredDedupKeys(nowMs)
            Pair(true, null)
        } catch (e: Exception) {
            Log.e(TAG, "Error handling command ${cmd.commandType}: ${e.message}")
            Pair(false, e.message)
        }
    }

    /**
     * Called every 1 second by Foreground Service using SystemClock.elapsedRealtime().
     * Returns true if session just transitioned to EXPIRED.
     */
    suspend fun tick(): Boolean {
        val current = _state.value
        if (current.status != AgentTimerStatus.ACTIVE) return false

        val elapsedSinceAnchorSec = ((elapsedRealtimeProvider() - activeAnchorElapsedMs) / 1000L).toInt()
        val remaining = (activeAnchorRemainingSec - elapsedSinceAnchorSec).coerceAtLeast(0)

        if (remaining <= 0) {
            val cached = current.sessionId?.let { dao.getSession(it) }
            markExpiredLocally(cached)
            return true
        } else {
            _state.value = current.copy(remainingSeconds = remaining)
            return false
        }
    }

    private suspend fun markExpiredLocally(cached: SessionEntity?) {
        val nowMs = utcNowMsProvider() + serverTimeOffsetMs
        if (cached != null) {
            dao.saveSession(cached.copy(status = "EXPIRED", remainingSecondsSnapshot = 0, lastUpdatedUtc = nowMs))
            dao.insertPendingEvent(
                PendingEventEntity(
                    eventType = "SESSION_EXPIRED",
                    payloadJson = gson.toJson(mapOf("sessionId" to cached.sessionId)),
                    occurredAtUtc = nowMs
                )
            )
        }
        val lockMode = _state.value.lockMode
        _state.value = _state.value.copy(
            status = AgentTimerStatus.EXPIRED,
            remainingSeconds = 0,
            currentOverlayMode = lockMode
        )
    }

    private fun parseIsoMs(iso: String): Long? = try {
        Instant.parse(iso).toEpochMilli()
    } catch (_: Exception) {
        null
    }

    private fun parseLockMode(mode: String?): OverlayLockMode = when (mode) {
        "NORMAL" -> OverlayLockMode.NORMAL
        "SLEEP" -> OverlayLockMode.SLEEP
        else -> OverlayLockMode.BLACK_SCREEN
    }

    companion object {
        private const val TAG = "TimerEngine"
    }
}
