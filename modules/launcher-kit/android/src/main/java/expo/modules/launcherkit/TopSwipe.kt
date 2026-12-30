package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.annotation.SuppressLint
import android.app.KeyguardManager
import android.content.Context
import android.content.SharedPreferences
import android.graphics.PixelFormat
import android.graphics.Rect
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityWindowInfo
import kotlin.math.abs

/**
 * A swipe down from the top of any screen opens the launcher's own centre: left half notifications, right half
 * controls. Two see-through strips over the status bar catch the swipe; if Android's own panel opens all the same
 * (a phone that handles the status bar itself), it is closed and the launcher's opens instead. Never on the lock
 * screen. Only which system windows are open is looked at. Switched off with the "topSwipe" setting.
 */
class TopSwipe(private val service: AccessibilityService) {
  private val main = Handler(Looper.getMainLooper())
  private val zones = mutableListOf<View>()
  private val prefs = service.getSharedPreferences("launcher_kit", Context.MODE_PRIVATE)
  private var lastTakeover = 0L
  /** When the phone was last seen locked: the lock screen sliding away looks like a pulled-down panel. */
  private var lockSeenAt = 0L
  private val changed = SharedPreferences.OnSharedPreferenceChangeListener { _, key ->
    if (key == "setting:$SETTING") main.post { restart() }
  }

  private val on: Boolean get() = prefs.getString("setting:$SETTING", "on") != "off"
  private fun locked() = service.getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true

  fun start() {
    prefs.registerOnSharedPreferenceChangeListener(changed)
    restart()
  }

  fun stop() {
    prefs.unregisterOnSharedPreferenceChangeListener(changed)
    main.removeCallbacksAndMessages(null)
    remove()
  }

  fun restart() {
    remove()
    if (!on) return
    val wm = service.getSystemService(WindowManager::class.java)
    val metrics = service.resources.displayMetrics
    val id = service.resources.getIdentifier("status_bar_height", "dimen", "android")
    val height = maxOf(if (id > 0) service.resources.getDimensionPixelSize(id) else 0, (24 * metrics.density).toInt())
    val half = metrics.widthPixels / 2
    runCatching {
      add(wm, Gravity.TOP or Gravity.LEFT, half, height, NOTIFICATIONS)
      add(wm, Gravity.TOP or Gravity.RIGHT, metrics.widthPixels - half, height, CONTROLS)
    }.onFailure { Log.w(TAG, "Top swipe couldn't start: ${it.javaClass.simpleName}") }
    sync()
  }

  /** The strips let touches through on the lock screen. */
  fun sync(off: Boolean = locked()) {
    if (off) lockSeenAt = SystemClock.uptimeMillis()
    val wm = service.getSystemService(WindowManager::class.java)
    for (zone in zones) {
      val p = zone.layoutParams as? WindowManager.LayoutParams ?: continue
      val flags = if (off) p.flags or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
      else p.flags and WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE.inv()
      if (flags != p.flags) {
        p.flags = flags
        runCatching { wm.updateViewLayout(zone, p) }
      }
    }
  }

  private fun remove() {
    val wm = service.getSystemService(WindowManager::class.java)
    if (zones.isNotEmpty()) Log.i(TAG, "Strips off")
    zones.forEach { runCatching { wm.removeView(it) } }
    zones.clear()
  }

  @SuppressLint("ClickableViewAccessibility", "RtlHardcoded")
  private fun add(wm: WindowManager, gravity: Int, width: Int, height: Int, panel: String) {
    val trigger = 8 * service.resources.displayMetrics.density
    val view = View(service)
    var startX = 0f
    var startY = 0f
    var fired = false
    // The finger came down on the black pill, and whether it has moved: a tap there opens what runs.
    var pill = false
    var still = true
    // The same for the icons of the apps with a notification.
    var icons = false
    view.setOnTouchListener { _, e ->
      when (e.actionMasked) {
        MotionEvent.ACTION_DOWN -> {
          startX = e.rawX
          startY = e.rawY
          RecentApps.noteTouch()
          fired = false
          still = true
          pill = runCatching { OwnScreens.strip?.press(e.rawX, e.rawY) }.getOrNull() == true
          icons = !pill && runCatching { OwnScreens.strip?.onIcons(e.rawX) }.getOrNull() == true
          Log.i(TAG, "Touch on the $panel strip")
        }
        MotionEvent.ACTION_MOVE -> {
          val dy = e.rawY - startY
          if (still && (abs(dy) > trigger || abs(e.rawX - startX) > trigger)) {
            still = false
            if (pill) runCatching { OwnScreens.strip?.release() }
            // Whatever comes of it, Android may show its own bar again now.
            if (dy > 0) runCatching { OwnScreens.strip?.pulled() }
          }
          if (!fired && dy > trigger && dy > abs(e.rawX - startX) && !locked()) {
            fired = true
            pulled(panel)
          }
        }
        // The phone took the finger for its own panel before the swipe got far enough (seen on ColorOS).
        MotionEvent.ACTION_CANCEL -> {
          if (pill) runCatching { OwnScreens.strip?.release() }
          if (!fired && view.isAttachedToWindow && !locked()) {
            fired = true
            Log.w(TAG, "The phone took the swipe on the $panel strip")
            pulled(panel)
          }
        }
        // The phone's panel may only have followed the finger out by now.
        MotionEvent.ACTION_UP -> if (fired) putAway() else if (pill && still) runCatching { OwnScreens.strip?.tap(e.rawX) }
        else if (icons && still && !locked()) {
          runCatching { OwnScreens.strip?.felt() }
          PanelActivity.open(service, PanelActivity.ICONS)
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
      PixelFormat.TRANSLUCENT,
    ).apply {
      this.gravity = gravity
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
      }
    }
    wm.addView(view, params)
    zones.add(view)
    Log.i(TAG, "Strip on for $panel")
  }

  /** A swipe from a strip: the launcher's panel opens, and the phone's is kept shut behind it. */
  private fun pulled(panel: String) {
    lastTakeover = SystemClock.uptimeMillis()
    PanelActivity.open(service, panel)
    putAway()
  }

  /**
   * Closed a few times over, without waiting to recognise it: the phone's panel can open late, and may not look like
   * one to [shadeOpen]. Closing a shut panel does nothing from Android 12; earlier it would press Back, so there it
   * is left to [onEvent].
   */
  private fun putAway() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return
    main.removeCallbacks(closeAgain)
    PUT_AWAY_MS.forEach { main.postDelayed(closeAgain, it) }
  }

  private val closeAgain = Runnable { if (!allowed()) close() }

  /** Android's own panel opened anyway: put it away and open the launcher's. */
  fun onEvent(event: AccessibilityEvent) {
    val type = event.eventType
    if (type != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && type != AccessibilityEvent.TYPE_WINDOWS_CHANGED) return
    if (locked()) {
      sync(off = true)
      return
    }
    sync(off = false)
    if (!on) return
    val now = SystemClock.uptimeMillis()
    if (allowed(now)) {
      // Still open, on purpose: allowed until a moment after it closes.
      if (shadeOpen()) allowSystemUntil = now + 1500
      return
    }
    if (!shadeOpen()) {
      // It may still be sliding down, with no further event once it has arrived: look again as it comes.
      main.removeCallbacks(again)
      LOOK_AGAIN_MS.forEach { main.postDelayed(again, it) }
      return
    }
    takeOver((event.text.joinToString(" ") + " " + (event.contentDescription ?: "")).lowercase())
  }

  private val again = Runnable { if (on && !locked() && !allowed() && shadeOpen()) takeOver("") }
  private var unknownSaidAt = 0L

  private fun takeOver(words: String) {
    val now = SystemClock.uptimeMillis()
    // Just unlocked: that was the lock screen going away.
    if (now - lockSeenAt < UNLOCK_GRACE_MS || now - lastTakeover < 900) {
      if (now - lastTakeover < 900) close()
      return
    }
    lastTakeover = now
    val panel = if ("quick setting" in words || "control cent" in words) CONTROLS else NOTIFICATIONS
    close()
    if (!PanelActivity.visible) main.postDelayed({ PanelActivity.open(service, panel) }, 120)
  }

  /**
   * Android's pulled-down panel: a large system window with the focus, known by its name or by what is in it (the
   * name differs by version and language). The power menu and the volume bar have neither.
   */
  private fun shadeOpen(): Boolean = runCatching {
    val screen = service.resources.displayMetrics.heightPixels
    val bounds = Rect()
    service.windows.any { w ->
      if (w.type != AccessibilityWindowInfo.TYPE_SYSTEM || !(w.isFocused || w.isActive)) return@any false
      w.getBoundsInScreen(bounds)
      if (bounds.height() <= screen / 2) return@any false
      val title = w.title?.toString()?.lowercase()?.replace(" ", "").orEmpty()
      val root = w.root
      val found = "notificationshade" in title || "statusbar" in title ||
        (root != null && SHADE_IDS.any { root.findAccessibilityNodeInfosByViewId("com.android.systemui:id/$it").isNotEmpty() })
      // Names only of system windows, to find out what a phone calls its panel. One not known to be it goes where
      // the problem report picks it up, at most every ten seconds.
      if (!found && SystemClock.uptimeMillis() - unknownSaidAt > 10_000) {
        unknownSaidAt = SystemClock.uptimeMillis()
        Log.w(TAG, "Large system window \"$title\" of ${root?.packageName} not taken for Android's panel")
      }
      found
    }
  }.getOrDefault(false)

  private fun close() {
    service.performGlobalAction(
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) AccessibilityService.GLOBAL_ACTION_DISMISS_NOTIFICATION_SHADE
      else AccessibilityService.GLOBAL_ACTION_BACK,
    )
  }

  companion object {
    const val SETTING = "topSwipe"

    const val NOTIFICATIONS = "notifications"
    const val CONTROLS = "controls"
    private const val TAG = "PhoneThemes"
    private const val UNLOCK_GRACE_MS = 1500L
    private val LOOK_AGAIN_MS = longArrayOf(120, 300, 600, 1000, 1800, 3000)
    private val PUT_AWAY_MS = longArrayOf(150, 450, 900, 1600)
    private val SHADE_IDS = listOf("notification_panel", "notification_stack_scroller", "quick_settings_panel", "quick_qs_panel", "qs_frame")

    @Volatile private var allowSystemUntil = 0L

    /**
     * Android's panel may be open now. For as long as a switch is being pressed in it, however long that takes: a phone
     * that stood still in the middle had it shut under the press, and the Notification Center opened instead.
     */
    private fun allowed(now: Long = SystemClock.uptimeMillis()) = QuickTap.busy || now < allowSystemUntil

    /** The person asked for Android's own panel: leave it alone until it closes. */
    fun allowSystem() {
      allowSystemUntil = SystemClock.uptimeMillis() + 2500
    }

    /** The switch has been pressed and the panel put away: from a moment on, it is taken over again. */
    fun stopAllowingSystem() {
      allowSystemUntil = SystemClock.uptimeMillis() + 1000
    }
  }
}
