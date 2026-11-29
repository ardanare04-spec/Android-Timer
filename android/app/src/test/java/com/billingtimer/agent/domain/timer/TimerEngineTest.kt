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

class TimerEngineTest {

    private lateinit var fakeDao: FakeBillingDao
    private var fakeElapsedMs = 10_000L
    private var fakeUtcMs = 1_700_000_000_000L
    private lateinit var engine: TimerEngine

    @Before
    fun setup() {
        fakeDao = FakeBillingDao()
        engine = TimerEngine(
            dao = fakeDao,
            elapsedRealtimeProvider = { fakeElapsedMs },
            utcNowMsProvider = { fakeUtcMs }
        )
    }

    @Test
    fun `START_SESSION starts countdown and persists to Room`() = runTest {
        val expiresIso = Instant.ofEpochMilli(fakeUtcMs + 60_000L).toString()
        val cmd = MqttCommandMessage(
            commandId = "cmd-1",
            commandType = "START_SESSION",
            payload = mapOf(
                "sessionId" to "sess-1",
                "expiresAt" to expiresIso,
                "durationSeconds" to 60,
                "lockMode" to "BLACK_SCREEN"
            ),
            issuedAt = Instant.ofEpochMilli(fakeUtcMs).toString(),
            expiresAt = Instant.ofEpochMilli(fakeUtcMs + 300_000L).toString(),
            idempotencyKey = "key-start-1"
        )

        val (ok, err) = engine.handleCommand(cmd)
        assertTrue(ok)
        assertEquals(null, err)
        assertEquals(AgentTimerStatus.ACTIVE, engine.state.value.status)
        assertEquals(60, engine.state.value.remainingSeconds)
        assertEquals("sess-1", fakeDao.getActiveSession()?.sessionId)
    }

    @Test
    fun `duplicate command with same idempotencyKey is ignored`() = runTest {
        val expiresIso = Instant.ofEpochMilli(fakeUtcMs + 60_000L).toString()
        val cmd = MqttCommandMessage(
            commandId = "cmd-1",
            commandType = "START_SESSION",
            payload = mapOf("sessionId" to "sess-1", "expiresAt" to expiresIso, "durationSeconds" to 60),
            issuedAt = Instant.ofEpochMilli(fakeUtcMs).toString(),
            expiresAt = Instant.ofEpochMilli(fakeUtcMs + 300_000L).toString(),
            idempotencyKey = "dup-key"
        )

        engine.handleCommand(cmd)
        // Advance 10s
        fakeElapsedMs += 10_000L
        engine.tick()
        assertEquals(50, engine.state.value.remainingSeconds)

        // Replay same command — should NOT reset remainingSeconds to 60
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
            issuedAt = Instant.ofEpochMilli(fakeUtcMs - 600_000L).toString(),
            expiresAt = Instant.ofEpochMilli(fakeUtcMs - 1000L).toString(),
            idempotencyKey = "old-key"
        )
        val (ok, err) = engine.handleCommand(cmd)
        assertFalse(ok)
        assertEquals("Command expired", err)
    }

    @Test
    fun `PAUSE, RESUME, EXTEND, and EXPIRED lifecycle works accurately`() = runTest {
        val expiresIso = Instant.ofEpochMilli(fakeUtcMs + 100_000L).toString()
        engine.handleCommand(
            MqttCommandMessage(
                "c1", "START_SESSION",
                mapOf("sessionId" to "s1", "expiresAt" to expiresIso, "durationSeconds" to 100, "lockMode" to "BLACK_SCREEN"),
                Instant.ofEpochMilli(fakeUtcMs).toString(),
                Instant.ofEpochMilli(fakeUtcMs + 300_000L).toString(),
                "k1"
            )
        )

        // Tick 20s
        fakeElapsedMs += 20_000L
        fakeUtcMs += 20_000L
        assertFalse(engine.tick())
        assertEquals(80, engine.state.value.remainingSeconds)

        // Pause
        engine.handleCommand(
            MqttCommandMessage(
                "c2", "PAUSE_SESSION",
                mapOf("sessionId" to "s1", "remainingSeconds" to 80),
                Instant.ofEpochMilli(fakeUtcMs).toString(),
                Instant.ofEpochMilli(fakeUtcMs + 300_000L).toString(),
                "k2"
            )
        )
        assertEquals(AgentTimerStatus.PAUSED, engine.state.value.status)

        // Tick while paused should NOT expire
        fakeElapsedMs += 50_000L
        assertFalse(engine.tick())
        assertEquals(80, engine.state.value.remainingSeconds)

        // Resume with new expiresAt (+80s)
        val newExpires = Instant.ofEpochMilli(fakeUtcMs + 80_000L).toString()
        engine.handleCommand(
            MqttCommandMessage(
                "c3", "RESUME_SESSION",
                mapOf("sessionId" to "s1", "expiresAt" to newExpires),
                Instant.ofEpochMilli(fakeUtcMs).toString(),
                Instant.ofEpochMilli(fakeUtcMs + 300_000L).toString(),
                "k3"
            )
        )
        assertEquals(AgentTimerStatus.ACTIVE, engine.state.value.status)

        // Extend +20s -> 100s
        val extendedExpires = Instant.ofEpochMilli(fakeUtcMs + 100_000L).toString()
        engine.handleCommand(
            MqttCommandMessage(
                "c4", "EXTEND_SESSION",
                mapOf("sessionId" to "s1", "expiresAt" to extendedExpires, "additionalSeconds" to 20),
                Instant.ofEpochMilli(fakeUtcMs).toString(),
                Instant.ofEpochMilli(fakeUtcMs + 300_000L).toString(),
                "k4"
            )
        )
        assertEquals(100, engine.state.value.remainingSeconds)

        // Elapse 100s -> EXPIRED + BLACK_SCREEN
        fakeElapsedMs += 100_000L
        fakeUtcMs += 100_000L
        assertTrue(engine.tick())
        assertEquals(AgentTimerStatus.EXPIRED, engine.state.value.status)
        assertEquals(OverlayLockMode.BLACK_SCREEN, engine.state.value.currentOverlayMode)
    }

    @Test
    fun `restoreFromCache restores active session after reboot`() = runTest {
        fakeDao.saveSession(
            SessionEntity(
                sessionId = "reboot-sess",
                status = "ACTIVE",
                startedAtUtc = fakeUtcMs - 30_000L,
                expiresAtUtc = fakeUtcMs + 90_000L,
                durationSeconds = 120,
                remainingSecondsSnapshot = 90,
                lockMode = "BLACK_SCREEN",
                elapsedRealtimeAnchorMs = 0L,
                lastUpdatedUtc = fakeUtcMs - 30_000L
            )
        )

        engine.restoreFromCache()
        assertEquals(AgentTimerStatus.ACTIVE, engine.state.value.status)
        assertEquals(90, engine.state.value.remainingSeconds)
    }

    @Test
    fun `LOCK_SCREEN and UNLOCK_SCREEN update overlay mode and expired cache restores lock`() = runTest {
        engine.handleCommand(
            MqttCommandMessage(
                "c-lock", "LOCK_SCREEN",
                mapOf("lockMode" to "BLACK_SCREEN"),
                Instant.ofEpochMilli(fakeUtcMs).toString(),
                Instant.ofEpochMilli(fakeUtcMs + 300_000L).toString(),
                "k-lock"
            )
        )
        assertEquals(OverlayLockMode.BLACK_SCREEN, engine.state.value.currentOverlayMode)

        engine.handleCommand(
            MqttCommandMessage(
                "c-unlock", "UNLOCK_SCREEN",
                emptyMap(),
                Instant.ofEpochMilli(fakeUtcMs).toString(),
                Instant.ofEpochMilli(fakeUtcMs + 300_000L).toString(),
                "k-unlock"
            )
        )
        assertEquals(OverlayLockMode.NORMAL, engine.state.value.currentOverlayMode)

        // Simulate reboot after session already expired
        fakeDao.saveSession(
            SessionEntity(
                sessionId = "expired-after-reboot",
                status = "ACTIVE",
                startedAtUtc = fakeUtcMs - 120_000L,
                expiresAtUtc = fakeUtcMs - 10_000L,
                durationSeconds = 110,
                remainingSecondsSnapshot = 0,
                lockMode = "BLACK_SCREEN",
                elapsedRealtimeAnchorMs = 0L,
                lastUpdatedUtc = fakeUtcMs - 120_000L
            )
        )
        engine.restoreFromCache()
        assertEquals(AgentTimerStatus.EXPIRED, engine.state.value.status)
        assertEquals(OverlayLockMode.BLACK_SCREEN, engine.state.value.currentOverlayMode)
    }
}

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
        sessions.keys.filter { it != keepSessionId }.forEach { k ->
            sessions[k]?.let {
                if (it.status == "ACTIVE" || it.status == "PAUSED") {
                    sessions[k] = it.copy(status = "STOPPED")
                }
            }
        }
    }

    override suspend fun insertPendingEvent(event: PendingEventEntity) { pendingEvents.add(event) }
    override suspend fun getPendingEvents(): List<PendingEventEntity> = pendingEvents.toList()
    override suspend fun deletePendingEvent(id: Long) { pendingEvents.removeAll { it.id == id } }

    override suspend fun findDedupKey(key: String): CommandDeduplicationEntity? = dedup[key]
    override suspend fun insertDedupKey(entry: CommandDeduplicationEntity) { dedup[entry.idempotencyKey] = entry }
    override suspend fun purgeExpiredDedupKeys(nowUtc: Long) {
        val expiredKeys = dedup.entries
            .filter { it.value.expiresAtUtc < nowUtc }
            .map { it.key }
        expiredKeys.forEach { dedup.remove(it) }
    }
}
