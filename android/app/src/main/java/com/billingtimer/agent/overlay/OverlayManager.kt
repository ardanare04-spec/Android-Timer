package com.billingtimer.agent.overlay

import android.app.admin.DevicePolicyManager
import android.content.Context
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.util.Log
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.widget.LinearLayout
import android.widget.TextView
import com.billingtimer.agent.domain.model.OverlayLockMode

data class OverlayApplyResult(
    val appliedMode: OverlayLockMode,
    val success: Boolean,
    val fallbackUsed: Boolean = false,
    val errorMessage: String? = null
)

/**
 * Manages WindowManager fullscreen Black Screen overlay and Sleep mode fallback.
 *
 * Note: Android TV Box firmwares vary widely. SYSTEM_ALERT_WINDOW overlay cannot
 * guarantee blocking all hardware buttons or OEM system UI on every firmware,
 * and this agent intentionally avoids root or custom launcher hijacking.
 */
class OverlayManager(private val context: Context) {

    private val windowManager = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val mainHandler = Handler(Looper.getMainLooper())
    private var overlayView: View? = null
    private var bannerView: LinearLayout? = null
    private var bannerBadgeView: TextView? = null
    private var bannerCountdownView: TextView? = null
    private var bannerMessageView: TextView? = null
    private var currentMode: OverlayLockMode = OverlayLockMode.NORMAL

    fun applyMode(
        requestedMode: OverlayLockMode,
        onResult: (OverlayApplyResult) -> Unit
    ) {
        mainHandler.post {
            when (requestedMode) {
                OverlayLockMode.NORMAL -> {
                    removeOverlayInternal()
                    currentMode = OverlayLockMode.NORMAL
                    onResult(OverlayApplyResult(OverlayLockMode.NORMAL, success = true))
                }
                OverlayLockMode.BLACK_SCREEN -> {
                    val shown = showBlackScreenInternal()
                    if (shown.first) {
                        currentMode = OverlayLockMode.BLACK_SCREEN
                        onResult(OverlayApplyResult(OverlayLockMode.BLACK_SCREEN, success = true))
                    } else {
                        onResult(
                            OverlayApplyResult(
                                appliedMode = OverlayLockMode.NORMAL,
                                success = false,
                                errorMessage = shown.second
                            )
                        )
                    }
                }
                OverlayLockMode.SLEEP -> {
                    val sleepResult = trySleepDevice()
                    if (sleepResult.first) {
                        removeOverlayInternal()
                        currentMode = OverlayLockMode.SLEEP
                        onResult(OverlayApplyResult(OverlayLockMode.SLEEP, success = true))
                    } else {
                        // Fallback to BLACK_SCREEN when SLEEP is unsupported
                        Log.w(TAG, "Sleep unsupported (${sleepResult.second}), falling back to BLACK_SCREEN")
                        val shown = showBlackScreenInternal()
                        if (shown.first) {
                            currentMode = OverlayLockMode.BLACK_SCREEN
                            onResult(
                                OverlayApplyResult(
                                    appliedMode = OverlayLockMode.BLACK_SCREEN,
                                    success = true,
                                    fallbackUsed = true,
                                    errorMessage = sleepResult.second
                                )
                            )
                        } else {
                            onResult(
                                OverlayApplyResult(
                                    appliedMode = OverlayLockMode.NORMAL,
                                    success = false,
                                    fallbackUsed = true,
                                    errorMessage = "Sleep failed (${sleepResult.second}); Black screen failed (${shown.second})"
                                )
                            )
                        }
                    }
                }
            }
        }
    }

    private fun trySleepDevice(): Pair<Boolean, String?> {
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
            ?: return Pair(false, "DevicePolicyManager unavailable")

        val isDeviceOwner = try {
            dpm.isDeviceOwnerApp(context.packageName)
        } catch (_: Exception) {
            false
        }

        if (!isDeviceOwner) {
            return Pair(false, "App is not Device Owner; SLEEP mode not supported")
        }

        return try {
            dpm.lockNow()
            Pair(true, null)
        } catch (e: SecurityException) {
            Pair(false, "SecurityException on lockNow: ${e.message}")
        } catch (e: Exception) {
            Pair(false, "Sleep failed: ${e.message}")
        }
    }

    private fun showBlackScreenInternal(): Pair<Boolean, String?> {
        if (overlayView != null) {
            return Pair(true, null)
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(context)) {
            return Pair(false, "SYSTEM_ALERT_WINDOW permission not granted")
        }

        return try {
            val layoutType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            } else {
                @Suppress("DEPRECATION")
                WindowManager.LayoutParams.TYPE_SYSTEM_ERROR
            }

            val params = WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.MATCH_PARENT,
                layoutType,
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                    @Suppress("DEPRECATION")
                    WindowManager.LayoutParams.FLAG_FULLSCREEN or
                    WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON,
                PixelFormat.OPAQUE
            ).apply {
                gravity = Gravity.CENTER
            }

            val container = object : LinearLayout(context) {
                override fun dispatchKeyEvent(event: KeyEvent?): Boolean {
                    // Consume DPAD/Back keys while overlay is active
                    return true
                }
            }.apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER
                setBackgroundColor(Color.BLACK)
                isFocusable = true
                isFocusableInTouchMode = true

                val title = TextView(context).apply {
                    text = "WAKTU PENGGUNAAN HABIS"
                    setTextColor(Color.parseColor("#F97316"))
                    textSize = 26f
                    gravity = Gravity.CENTER
                }

                val subtitle = TextView(context).apply {
                    text = "Silakan hubungi kasir untuk memperpanjang sesi."
                    setTextColor(Color.parseColor("#9CA3AF"))
                    textSize = 15f
                    gravity = Gravity.CENTER
                    setPadding(0, 16, 0, 0)
                }

                addView(title)
                addView(subtitle)
            }

            windowManager.addView(container, params)
            overlayView = container
            Pair(true, null)
        } catch (e: Exception) {
            Log.e(TAG, "Failed to show black screen overlay: ${e.message}")
            Pair(false, e.message ?: "WindowManager addView error")
        }
    }

    private fun removeOverlayInternal() {
        val view = overlayView ?: return
        try {
            windowManager.removeViewImmediate(view)
        } catch (e: Exception) {
            Log.w(TAG, "Error removing overlay view: ${e.message}")
        } finally {
            overlayView = null
        }
    }

    fun getCurrentMode(): OverlayLockMode = currentMode

    /**
     * Shows or updates a non-intrusive, pass-through transparent timer banner at top-right.
     * Uses FLAG_NOT_FOCUSABLE | FLAG_NOT_TOUCHABLE so other apps/games/remotes are never blocked.
     */
    fun showTimerBanner(badge: String, message: String, countdown: String, isReminder: Boolean) {
        mainHandler.post {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(context)) {
                return@post
            }

            if (bannerView != null) {
                bannerBadgeView?.text = badge
                bannerCountdownView?.text = countdown
                bannerMessageView?.text = message
                bannerBadgeView?.setTextColor(
                    if (isReminder) Color.parseColor("#EF4444") else Color.parseColor("#F97316")
                )
                return@post
            }

            try {
                val layoutType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                } else {
                    @Suppress("DEPRECATION")
                    WindowManager.LayoutParams.TYPE_SYSTEM_ALERT
                }

                val params = WindowManager.LayoutParams(
                    WindowManager.LayoutParams.WRAP_CONTENT,
                    WindowManager.LayoutParams.WRAP_CONTENT,
                    layoutType,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                        WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                    PixelFormat.TRANSLUCENT
                ).apply {
                    gravity = Gravity.TOP or Gravity.END
                    x = 32
                    y = 28
                }

                val bg = GradientDrawable().apply {
                    setColor(Color.parseColor("#B80B0B0B")) // ~72% opaque dark glass
                    cornerRadius = 20f
                    setStroke(2, Color.parseColor("#80F97316"))
                }

                val headerRow = LinearLayout(context).apply {
                    orientation = LinearLayout.HORIZONTAL
                    gravity = Gravity.CENTER_VERTICAL
                }

                val badgeTv = TextView(context).apply {
                    text = badge
                    textSize = 11f
                    setTextColor(if (isReminder) Color.parseColor("#EF4444") else Color.parseColor("#F97316"))
                    setPadding(0, 0, 24, 0)
                }

                val countdownTv = TextView(context).apply {
                    text = countdown
                    textSize = 15f
                    setTextColor(Color.WHITE)
                }

                headerRow.addView(badgeTv)
                headerRow.addView(countdownTv)

                val msgTv = TextView(context).apply {
                    text = message
                    textSize = 12f
                    setTextColor(Color.parseColor("#E5E7EB"))
                    setPadding(0, 6, 0, 0)
                    maxWidth = 520
                }

                val container = LinearLayout(context).apply {
                    orientation = LinearLayout.VERTICAL
                    background = bg
                    setPadding(28, 18, 28, 18)
                    addView(headerRow)
                    addView(msgTv)
                }

                windowManager.addView(container, params)
                bannerView = container
                bannerBadgeView = badgeTv
                bannerCountdownView = countdownTv
                bannerMessageView = msgTv
            } catch (e: Exception) {
                Log.w(TAG, "Failed to show timer banner: ${e.message}")
            }
        }
    }

    fun hideTimerBanner() {
        mainHandler.post {
            val view = bannerView ?: return@post
            try {
                windowManager.removeViewImmediate(view)
            } catch (_: Exception) {
            } finally {
                bannerView = null
                bannerBadgeView = null
                bannerCountdownView = null
                bannerMessageView = null
            }
        }
    }

    fun destroy() {
        mainHandler.post {
            removeOverlayInternal()
            val view = bannerView
            if (view != null) {
                try { windowManager.removeViewImmediate(view) } catch (_: Exception) {}
                bannerView = null
            }
        }
    }

    companion object {
        private const val TAG = "OverlayManager"
    }
}
