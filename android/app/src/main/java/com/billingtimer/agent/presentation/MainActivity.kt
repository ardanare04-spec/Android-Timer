package com.billingtimer.agent.presentation

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.viewModels
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.billingtimer.agent.domain.model.AgentTimerStatus

private val BgBlack = Color(0xFF0B0B0B)
private val CardDark = Color(0xFF141414)
private val AccentOrange = Color(0xFFF97316)
private val StatusGreen = Color(0xFF22C55E)
private val StatusRed = Color(0xFFEF4444)
private val TextMuted = Color(0xFF9CA3AF)

class MainActivity : ComponentActivity() {
    private val viewModel: AgentViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(
                colorScheme = darkColorScheme(
                    background = BgBlack,
                    surface = CardDark,
                    primary = AccentOrange,
                    onBackground = Color.White,
                    onSurface = Color.White
                )
            ) {
                AgentScreen(
                    viewModel = viewModel,
                    onRequestOverlayPermission = { openOverlaySettings() }
                )
            }
        }
    }

    override fun onResume() {
        super.onResume()
        viewModel.refreshCapabilities()
    }

    private fun openOverlaySettings() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            val intent = Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:$packageName")
            )
            startActivity(intent)
        }
    }
}

@Composable
fun AgentScreen(
    viewModel: AgentViewModel,
    onRequestOverlayPermission: () -> Unit
) {
    val config by viewModel.config.collectAsStateWithLifecycle()
    val timerState by viewModel.timerState.collectAsStateWithLifecycle()
    val mqttConnected by viewModel.mqttConnected.collectAsStateWithLifecycle()
    val capabilities by viewModel.capabilities.collectAsStateWithLifecycle()
    val statusMsg by viewModel.statusMessage.collectAsStateWithLifecycle()
    val isLoading by viewModel.isLoading.collectAsStateWithLifecycle()

    var serverUrl by remember(config?.serverUrl) { mutableStateOf(config?.serverUrl ?: "http://192.168.1.100:3000") }
    var deviceName by remember(config?.deviceName) { mutableStateOf(config?.deviceName ?: "${Build.MANUFACTURER} ${Build.MODEL}") }
    var siteCode by remember { mutableStateOf("MAIN") }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(BgBlack)
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        // Header
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column {
                Text(
                    text = "Billing Timer Agent",
                    fontSize = 22.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color.White
                )
                Text(
                    text = "Device Status: ${config?.deviceStatus ?: "UNREGISTERED"}",
                    fontSize = 13.sp,
                    color = TextMuted
                )
            }
            Box(
                modifier = Modifier
                    .background(
                        color = if (mqttConnected) StatusGreen.copy(alpha = 0.2f) else StatusRed.copy(alpha = 0.2f),
                        shape = RoundedCornerShape(8.dp)
                    )
                    .padding(horizontal = 12.dp, vertical = 6.dp)
            ) {
                Text(
                    text = if (mqttConnected) "SERVER ONLINE" else "SERVER OFFLINE",
                    color = if (mqttConnected) StatusGreen else StatusRed,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold
                )
            }
        }

        // Active Timer Card
        Surface(
            color = CardDark,
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(20.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Text("TIMER SESSION", fontSize = 12.sp, color = TextMuted)
                Spacer(modifier = Modifier.height(8.dp))
                val hrs = timerState.remainingSeconds / 3600
                val mins = (timerState.remainingSeconds % 3600) / 60
                val secs = timerState.remainingSeconds % 60
                Text(
                    text = String.format("%02d:%02d:%02d", hrs, mins, secs),
                    fontSize = 44.sp,
                    fontWeight = FontWeight.Bold,
                    color = when (timerState.status) {
                        AgentTimerStatus.ACTIVE -> AccentOrange
                        AgentTimerStatus.EXPIRED -> StatusRed
                        else -> Color.White
                    }
                )
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    text = "Status: ${timerState.status.name} | Lock: ${timerState.currentOverlayMode.name}",
                    fontSize = 13.sp,
                    color = TextMuted
                )
            }
        }

        // Pairing Code Banner (if PENDING)
        if (config?.deviceStatus == "PENDING" && !config?.pairingCode.isNullOrBlank()) {
            Surface(
                color = AccentOrange.copy(alpha = 0.15f),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text("PAIRING CODE", fontSize = 12.sp, color = AccentOrange)
                    Text(
                        text = config?.pairingCode ?: "",
                        fontSize = 32.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = Color.White,
                        letterSpacing = 4.sp
                    )
                    Spacer(modifier = Modifier.height(8.dp))
                    Button(
                        onClick = { viewModel.checkApprovalAndSync() },
                        colors = ButtonDefaults.buttonColors(containerColor = AccentOrange)
                    ) {
                        Text("Check Approval & Sync")
                    }
                }
            }
        }

        // Server Configuration & Registration
        Surface(
            color = CardDark,
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text("Server Connection (1-URL)", fontWeight = FontWeight.SemiBold, color = Color.White)
                OutlinedTextField(
                    value = serverUrl,
                    onValueChange = { serverUrl = it },
                    label = { Text("Alamat Server (URL)") },
                    placeholder = { Text("https://billing.domainanda.com") },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = deviceName,
                        onValueChange = { deviceName = it },
                        label = { Text("Nama TV / Device") },
                        modifier = Modifier.weight(2f),
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = siteCode,
                        onValueChange = { siteCode = it },
                        label = { Text("Site Code") },
                        modifier = Modifier.weight(1f),
                        singleLine = true
                    )
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        onClick = {
                            viewModel.registerDevice(
                                serverUrl,
                                deviceName,
                                siteCode
                            )
                        },
                        enabled = !isLoading,
                        colors = ButtonDefaults.buttonColors(containerColor = AccentOrange)
                    ) {
                        Text("Simpan & Hubungkan")
                    }
                    OutlinedButton(
                        onClick = { viewModel.checkApprovalAndSync() },
                        enabled = !isLoading
                    ) {
                        Text("Sync Now")
                    }
                }

                statusMsg?.let {
                    Text(it, color = AccentOrange, fontSize = 13.sp)
                }
            }
        }

        // Device Capability Profile
        Surface(
            color = CardDark,
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text("Device Capability Profile", fontWeight = FontWeight.SemiBold, color = Color.White)
                Text("Hardware: ${capabilities.manufacturer} ${capabilities.model}", fontSize = 13.sp, color = TextMuted)
                Text("Android: ${capabilities.androidVersion} (SDK ${capabilities.sdkVersion})", fontSize = 13.sp, color = TextMuted)
                Text("IP Address: ${capabilities.ipAddress ?: "N/A"}", fontSize = 13.sp, color = TextMuted)
                Text(
                    "Overlay Permission: ${if (capabilities.overlayPermissionGranted) "GRANTED" else "NOT GRANTED"}",
                    fontSize = 13.sp,
                    color = if (capabilities.overlayPermissionGranted) StatusGreen else StatusRed
                )
                Text(
                    "Sleep Mode Supported: ${if (capabilities.sleepSupported) "YES (Device Owner)" else "NO (Fallback: Black Screen)"}",
                    fontSize = 13.sp,
                    color = TextMuted
                )

                if (!capabilities.overlayPermissionGranted) {
                    Spacer(modifier = Modifier.height(6.dp))
                    Button(
                        onClick = onRequestOverlayPermission,
                        colors = ButtonDefaults.buttonColors(containerColor = AccentOrange)
                    ) {
                        Text("Grant Overlay Permission")
                    }
                }
            }
        }
    }
}
