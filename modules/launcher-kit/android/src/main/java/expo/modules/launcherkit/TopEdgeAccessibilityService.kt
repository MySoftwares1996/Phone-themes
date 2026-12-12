package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.annotation.SuppressLint
import android.app.KeyguardManager
import android.content.ComponentName
import android.content.Context
import android.graphics.PixelFormat
import android.graphics.Rect
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityWindowInfo
import kotlin.math.abs

/**
 * Takes over the swipe down from the very top edge of the screen, like iOS:
 * the left half opens the glass notification centre, the right half the
 * control centre. A normal app overlay can't cover the status bar; an
 * accessibility overlay can, so this is the only way to replace the system
 * panel's gesture. The user turns it on in Android's accessibility settings.
 * It also hides Android's own shade: if it opens anyway (a swipe the strip
 * didn't catch, or a phone that handles the status bar itself), it is closed at
 * once and the glass centre opens instead. It reads no screen content, only
 * which system windows are open. Android's own panel stays reachable from a
 * link in each centre.
 */
class TopEdgeAccessibilityService : AccessibilityService() {
  private val zones = mutableListOf<View>()
  private val main = Handler(Looper.getMainLooper())

  /** The user asked for Android's own panel (link in a centre): leave it open until it closes. */
  private var systemShadeAllowedAt = 0L
  private var lastTakeover = 0L

  override fun onServiceConnected() {
    super.onServiceConnected()
    instance = this
    addZones()
    // The handles under the status bar aren't needed while the top edge itself works.
    EdgeTriggerService.stop(this)
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    event ?: return
    val now = SystemClock.uptimeMillis()
    val panel = when (event.eventType) {
      AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED ->
        if (event.packageName?.toString() == SYSTEM_UI) panelFromText(event) ?: panelFromWindows() else null
      AccessibilityEvent.TYPE_WINDOWS_CHANGED -> panelFromWindows()
      else -> null
    }
    if (panel == null) {
      // Android's panel closed: the next one is taken over again. (Not right after
      // the link opened it: it takes a moment to appear.)
      if (systemShadeAllowedAt != 0L && now - systemShadeAllowedAt > 1500 && !systemShadeOpen()) systemShadeAllowedAt = 0L
      return
    }
    if (systemShadeAllowedAt != 0L) return
    if (now - lastTakeover < 800) return
    // The lock screen's pull-down is Android's; nothing can open over it.
    if (getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true) return
    lastTakeover = now
    closeSystemShade()
    main.postDelayed({ EdgeTriggerService.openPanel(this, panel) }, 120)
  }

  /** From the window title Android announces: "Quick settings" → controls, "Notification shade" → notifications. */
  private fun panelFromText(event: AccessibilityEvent): String? {
    val text = (event.text.joinToString(" ") + " " + (event.contentDescription ?: "")).lowercase()
    return when {
      "quick setting" in text || "control cent" in text -> EdgeTriggerService.PANEL_CONTROLS
      "notification" in text || "shade" in text -> EdgeTriggerService.PANEL_NOTIFICATIONS
      else -> null
    }
  }

  /** The shade's window is open and in use (not just a heads-up notification): notifications. */
  private fun panelFromWindows(): String? =
    if (systemShadeOpen()) EdgeTriggerService.PANEL_NOTIFICATIONS else null

  private fun systemShadeOpen(): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) return false
    val screen = resources.displayMetrics.heightPixels
    val bounds = Rect()
    return try {
      windows.any { w ->
        if (w.type != AccessibilityWindowInfo.TYPE_SYSTEM) return@any false
        val title = w.title?.toString()?.lowercase()?.replace(" ", "") ?: return@any false
        if ("notificationshade" !in title && "statusbar" !in title) return@any false
        w.getBoundsInScreen(bounds)
        // Expanded and focused: the pulled-down shade, not the status bar strip or a heads-up.
        bounds.height() > screen / 2 && w.isFocused
      }
    } catch (e: Exception) {
      false
    }
  }

  private fun closeSystemShade() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      performGlobalAction(GLOBAL_ACTION_DISMISS_NOTIFICATION_SHADE)
    } else {
      performGlobalAction(GLOBAL_ACTION_BACK)
    }
  }

  override fun onInterrupt() {}

  override fun onDestroy() {
    main.removeCallbacksAndMessages(null)
    removeZones()
    if (instance === this) instance = null
    super.onDestroy()
  }

  private fun removeZones() {
    val wm = getSystemService(WINDOW_SERVICE) as WindowManager
    zones.forEach { runCatching { wm.removeView(it) } }
    zones.clear()
  }

  private fun addZones() {
    removeZones()
    val wm = getSystemService(WINDOW_SERVICE) as WindowManager
    val metrics = resources.displayMetrics
    val statusBarId = resources.getIdentifier("status_bar_height", "dimen", "android")
    val statusBar = if (statusBarId > 0) resources.getDimensionPixelSize(statusBarId) else (24 * metrics.density).toInt()
    val half = metrics.widthPixels / 2
    try {
      addZone(wm, Gravity.TOP or Gravity.START, half, statusBar, EdgeTriggerService.PANEL_NOTIFICATIONS)
      addZone(wm, Gravity.TOP or Gravity.END, metrics.widthPixels - half, statusBar, EdgeTriggerService.PANEL_CONTROLS)
      EdgeTriggerService.lastError = null
    } catch (e: Exception) {
      EdgeTriggerService.lastError = "The top edge couldn't be taken over: ${e.javaClass.simpleName}"
    }
  }

  @SuppressLint("ClickableViewAccessibility")
  private fun addZone(wm: WindowManager, gravity: Int, width: Int, height: Int, panel: String) {
    val trigger = 14 * resources.displayMetrics.density
    val view = View(this)
    var startX = 0f
    var startY = 0f
    var fired = false
    view.setOnTouchListener { _, e ->
      when (e.actionMasked) {
        MotionEvent.ACTION_DOWN -> {
          startX = e.rawX
          startY = e.rawY
          fired = false
        }
        MotionEvent.ACTION_MOVE -> {
          val dy = e.rawY - startY
          if (!fired && dy > trigger && dy > abs(e.rawX - startX)) {
            fired = true
            EdgeTriggerService.openPanel(this, panel)
          }
        }
      }
      true
    }
    val params = WindowManager.LayoutParams(
      width,
      height,
      WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
        WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS or
        WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
      PixelFormat.TRANSLUCENT
    ).apply {
      this.gravity = gravity
      if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.P) {
        layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
      }
    }
    wm.addView(view, params)
    zones.add(view)
  }

  /** Opens Android's own panel (the control centre has a button for it). */
  fun openSystemPanel(quickSettings: Boolean): Boolean {
    systemShadeAllowedAt = SystemClock.uptimeMillis()
    return performGlobalAction(if (quickSettings) GLOBAL_ACTION_QUICK_SETTINGS else GLOBAL_ACTION_NOTIFICATIONS)
  }

  companion object {
    private const val SYSTEM_UI = "com.android.systemui"

    @Volatile var instance: TopEdgeAccessibilityService? = null

    fun isRunning(): Boolean = instance != null

    /** Whether the user switched the service on in accessibility settings. */
    fun isEnabled(context: Context): Boolean {
      val component = ComponentName(context, TopEdgeAccessibilityService::class.java).flattenToString()
      val enabled = Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: ""
      return enabled.split(':').any { it.equals(component, ignoreCase = true) }
    }
  }
}
