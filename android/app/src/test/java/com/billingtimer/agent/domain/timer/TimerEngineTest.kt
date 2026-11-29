package com.billingtimer.agent.domain.timer

import com.billingtimer.agent.data.local.dao.BillingDao
import com.billingtimer.agent.data.local.entity.CommandDeduplicationEntity
import com.billingtimer.agent.data.local.entity.DeviceConfigEntity
import com.billingtimer.agent.data.local.entity.PendingEventEntity
import com.billingtimer.agent.data.local.entity.SessionEntity
import com.billingtimer.agent.data.remote.dto.MqttCommandMessage
import com.billingtimer.agent.domain.model.AgentTimerStatus
import com.billingtimer.agent.domain.model.OverlayLockMode
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.time.Instant

/**
 * Unit tests for TimerEngine.
 *
 * Uses FakeClock (mutable holder) so lambda captures are always fresh.
 * Uses FakeBillingDao (pure in-memory) so no Room/Android dependencies needed.
 */
class TimerEngineTest {

    // Use wrapper objects so lambdas always read the current value
    private val clock = FakeClock(elapsedMs = 10_000L, utcMs = 1_700_000_000_000L)
    private lateinit var fakeDao: FakeBillingDao
    private lateinit var engine: TimerEngine

    @Before
    fun setup() {
        fakeDao = FakeBillingDao()
        engine = TimerEngine(
            dao = fakeDao,
            elapsedRealtimeProvider = { clock.elapsedMs },
            utcNowMsProvider = { clock.utcMs }
        )
    }

    // -------------------------------------------------------------------------
    // Helper
    // -------------------------------------------------------------------------

    private fun startCmd(
        sessionId: String = "sess-1",
        durationSec: Int = 60,
        lockMode: String = "BLACK_SCREEN",
        idempotencyKey: String = "key-$sessionId",
        offsetMs: Long = 0L
    ): MqttCommandMessage {
        val expiresIso = Instant.ofEpochMilli(clock.utcMs + durationSec * 1000L + offsetMs).toString()
        return MqttCommandMessage(
            commandId = "cmd-$idempotencyKey",
            commandType = "START_SESSION",
            payload = mapOf(
                "sessionId" to sessionId,
                "expiresAt" to expiresIso,
                "durationSeconds" to durationSec,
                "lockMode" to lockMode
            ),
            issuedAt = Instant.ofEpochMilli(clock.utcMs).toString(),
            expiresAt = Instant.ofEpochMilli(clock.utcMs + 300_000L).toString(),
            idempotencyKey = idempotencyKey
        )
    }

    // =========================================================================
    // Tests
    // =========================================================================

    @Test
    fun `START_SESSION starts countdown and persists to Room`() = runTest {
        val (ok, err) = engine.handleCommand(startCmd())
        assertTrue(ok)
        assertEquals(null, err)
        assertEquals(AgentTimerStatus.ACTIVE, engine.state.value.status)
        assertEquals(60, engine.state.value.remainingSeconds)
        assertEquals("sess-1", fakeDao.getActiveSession()?.sessionId)
    }

    @Test
    fun `duplicate command with same idempotencyKey is ignored`() = runTest {
        val cmd = startCmd(idempotencyKey = "dup-key")

        // First command: starts session with 60s
        val (ok1, _) = engine.handleCommand(cmd)
        assertTrue(ok1)
        assertEquals(60, engine.state.value.remainingSeconds)

        // Advance 10s and tick
        clock.elapsedMs += 10_000L
        val expired = engine.tick()
        assertFalse(expired)
        assertEquals(50, engine.state.value.remainingSeconds)

        // Replay same command — should NOT reset timer back to 60
        val (ok2, _) = engine.handleCommand(cmd)
        assertTrue(ok2)
        assertEquals(50, engine.state.value.remainingSeconds)
    }

    @Test
    fun `expired command is rejected`() = runTest {
        val cmd = MqttCommandMessage(
            commandId = "cmd-old",
            commandType = "START_SESSION",
            payload = mapOf("sessionId" to "sess-old"),
            issuedAt = Instant.ofEpochMilli(clock.utcMs - 600_000L).toString(),
            expiresAt = Instant.ofEpochMilli(clock.utcMs - 1_000L).toString(),
            idempotencyKey = "old-key"
        )
        val (ok, err) = engine.handleCommand(cmd)
        assertFalse(ok)
        assertEquals("Command expired", err)
    }

    @Test
    fun `PAUSE RESUME EXTEND and EXPIRED lifecycle works accurately`() = runTest {
        // Start 100s session
        engine.handleCommand(startCmd(durationSec = 100, lockMode = "BLACK_SCREEN", idempotencyKey = "k1"))
        assertEquals(100, engine.state.value.remainingSeconds)

        // Tick 20s
        clock.elapsedMs += 20_000L
        clock.utcMs += 20_000L
        assertFalse(engine.tick())
        assertEquals(80, engine.state.value.remainingSeconds)

        // Pause
        val pauseExpiresIso = Instant.ofEpochMilli(clock.utcMs + 300_000L).toString()
        engine.handleCommand(MqttCommandMessage(
            "c2", "PAUSE_SESSION",
            mapOf("sessionId" to "sess-1", "remainingSeconds" to 80),
            Instant.ofEpochMilli(clock.utcMs).toString(),
            pauseExpiresIso,
            "k2"
        ))
        assertEquals(AgentTimerStatus.PAUSED, engine.state.value.status)

        // Tick while paused should NOT expire
        clock.elapsedMs += 50_000L
        assertFalse(engine.tick())
        assertEquals(80, engine.state.value.remainingSeconds)

        // Resume with new expiresAt (+80s from now)
        val resumeExpires = Instant.ofEpochMilli(clock.utcMs + 80_000L).toString()
        engine.handleCommand(MqttCommandMessage(
            "c3", "RESUME_SESSION",
            mapOf("sessionId" to "sess-1", "expiresAt" to resumeExpires),
            Instant.ofEpochMilli(clock.utcMs).toString(),
            Instant.ofEpochMilli(clock.utcMs + 300_000L).toString(),
            "k3"
        ))
        assertEquals(AgentTimerStatus.ACTIVE, engine.state.value.status)
        assertEquals(80, engine.state.value.remainingSeconds)

        // Extend +20s -> 100s total remaining
        val extendedExpires = Instant.ofEpochMilli(clock.utcMs + 100_000L).toString()
        engine.handleCommand(MqttCommandMessage(
            "c4", "EXTEND_SESSION",
            mapOf("sessionId" to "sess-1", "expiresAt" to extendedExpires, "additionalSeconds" to 20),
            Instant.ofEpochMilli(clock.utcMs).toString(),
            Instant.ofEpochMilli(clock.utcMs + 300_000L).toString(),
            "k4"
        ))
        assertEquals(100, engine.state.value.remainingSeconds)

        // Elapse 100s -> EXPIRED + BLACK_SCREEN overlay
        clock.elapsedMs += 100_000L
        clock.utcMs += 100_000L
        assertTrue(engine.tick())
        assertEquals(AgentTimerStatus.EXPIRED, engine.state.value.status)
        assertEquals(OverlayLockMode.BLACK_SCREEN, engine.state.value.currentOverlayMode)
    }

    @Test
    fun `restoreFromCache restores active session after reboot`() = runTest {
        fakeDao.saveSession(SessionEntity(
            sessionId = "reboot-sess",
            status = "ACTIVE",
            startedAtUtc = clock.utcMs - 30_000L,
            expiresAtUtc = clock.utcMs + 90_000L,
            durationSeconds = 120,
            remainingSecondsSnapshot = 90,
            lockMode = "BLACK_SCREEN",
            elapsedRealtimeAnchorMs = 0L,
            lastUpdatedUtc = clock.utcMs - 30_000L
        ))
        engine.restoreFromCache()
        assertEquals(AgentTimerStatus.ACTIVE, engine.state.value.status)
        assertEquals(90, engine.state.value.remainingSeconds)
    }

    @Test
    fun `LOCK_SCREEN and UNLOCK_SCREEN update overlay mode`() = runTest {
        engine.handleCommand(MqttCommandMessage(
            "c-lock", "LOCK_SCREEN",
            mapOf("lockMode" to "BLACK_SCREEN"),
            Instant.ofEpochMilli(clock.utcMs).toString(),
            Instant.ofEpochMilli(clock.utcMs + 300_000L).toString(),
            "k-lock"
        ))
        assertEquals(OverlayLockMode.BLACK_SCREEN, engine.state.value.currentOverlayMode)

        engine.handleCommand(MqttCommandMessage(
            "c-unlock", "UNLOCK_SCREEN",
            emptyMap(),
            Instant.ofEpochMilli(clock.utcMs).toString(),
            Instant.ofEpochMilli(clock.utcMs + 300_000L).toString(),
            "k-unlock"
        ))
        assertEquals(OverlayLockMode.NORMAL, engine.state.value.currentOverlayMode)

        // Simulate reboot after already-expired session -> BLACK_SCREEN restored
        fakeDao.saveSession(SessionEntity(
            sessionId = "expired-after-reboot",
            status = "ACTIVE",
            startedAtUtc = clock.utcMs - 120_000L,
            expiresAtUtc = clock.utcMs - 10_000L,
            durationSeconds = 110,
            remainingSecondsSnapshot = 0,
            lockMode = "BLACK_SCREEN",
            elapsedRealtimeAnchorMs = 0L,
            lastUpdatedUtc = clock.utcMs - 120_000L
        ))
        engine.restoreFromCache()
        assertEquals(AgentTimerStatus.EXPIRED, engine.state.value.status)
        assertEquals(OverlayLockMode.BLACK_SCREEN, engine.state.value.currentOverlayMode)
    }
}

// =============================================================================
// Test Doubles
// =============================================================================

/** Mutable time holder so lambdas always read up-to-date values. */
private class FakeClock(var elapsedMs: Long, var utcMs: Long)

private class FakeBillingDao : BillingDao {
    private var config: DeviceConfigEntity? = null
    private val sessions = mutableMapOf<String, SessionEntity>()
    private val pendingEvents = mutableListOf<PendingEventEntity>()
    private val dedup = mutableMapOf<String, CommandDeduplicationEntity>()

    override fun observeConfig(): Flow<DeviceConfigEntity?> = MutableStateFlow(config)
    override suspend fun getConfig(): DeviceConfigEntity? = config
    override suspend fun saveConfig(config: DeviceConfigEntity) { this.config = config }

    override fun observeActiveSession(): Flow<SessionEntity?> = MutableStateFlow(null)
    override suspend fun getActiveSession(): SessionEntity? =
        sessions.values.firstOrNull { it.status == "ACTIVE" || it.status == "PAUSED" }

    override suspend fun getSession(sessionId: String): SessionEntity? = sessions[sessionId]
    override suspend fun saveSession(session: SessionEntity) { sessions[session.sessionId] = session }
    override suspend fun clearOtherActiveSessions(keepSessionId: String) {
        sessions.keys.toList().forEach { k ->
            if (k != keepSessionId) {
                sessions[k]?.let {
                    if (it.status == "ACTIVE" || it.status == "PAUSED") {
                        sessions[k] = it.copy(status = "STOPPED")
                    }
                }
            }
        }
    }

    override suspend fun insertPendingEvent(event: PendingEventEntity) { pendingEvents.add(event) }
    override suspend fun getPendingEvents(): List<PendingEventEntity> = pendingEvents.toList()
    override suspend fun deletePendingEvent(id: Long) { pendingEvents.removeAll { it.id == id } }

    override suspend fun findDedupKey(key: String): CommandDeduplicationEntity? = dedup[key]
    override suspend fun insertDedupKey(entry: CommandDeduplicationEntity) {
        // Mimic IGNORE strategy: only insert if not present
        dedup.putIfAbsent(entry.idempotencyKey, entry)
    }
    override suspend fun purgeExpiredDedupKeys(nowUtc: Long) {
        val expired = dedup.entries.filter { it.value.expiresAtUtc < nowUtc }.map { it.key }
        expired.forEach { dedup.remove(it) }
    }
}
