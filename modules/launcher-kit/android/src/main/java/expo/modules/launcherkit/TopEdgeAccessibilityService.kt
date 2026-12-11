package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.annotation.SuppressLint
import android.content.ComponentName
import android.content.Context
import android.graphics.PixelFormat
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import kotlin.math.abs

/**
 * Takes over the swipe down from the very top edge of the screen, like iOS:
 * the left half opens the glass notification centre, the right half the
 * control centre. A normal app overlay can't cover the status bar; an
 * accessibility overlay can, so this is the only way to replace the system
 * panel's gesture. The user turns it on in Android's accessibility settings.
 * It reads no screen content: it only places an invisible touch strip.
 * Android's own panel stays reachable from the control centre.
 */
class TopEdgeAccessibilityService : AccessibilityService() {
  private val zones = mutableListOf<View>()

  override fun onServiceConnected() {
    super.onServiceConnected()
    instance = this
    addZones()
    // The handles under the status bar aren't needed while the top edge itself works.
    EdgeTriggerService.stop(this)
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {}

  override fun onInterrupt() {}

  override fun onDestroy() {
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
  fun openSystemPanel(quickSettings: Boolean): Boolean =
    performGlobalAction(if (quickSettings) GLOBAL_ACTION_QUICK_SETTINGS else GLOBAL_ACTION_NOTIFICATIONS)

  companion object {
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
