package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.annotation.SuppressLint
import android.app.KeyguardManager
import android.content.Context
import android.content.SharedPreferences
import android.content.res.Configuration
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
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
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
    // Of the whole screen: the service's own measure leaves out the side of the camera on a phone that lies on its side. There the two
    // did not meet in the middle, and a swipe between them opened the phone's own panel (the owner: "some times it is open notification,
    // some times it is open notification center").
    val wide = if (Build.VERSION.SDK_INT >= 30) wm.maximumWindowMetrics.bounds.width() else metrics.widthPixels
    val half = wide / 2
    runCatching {
      add(wm, Gravity.TOP or Gravity.LEFT, half, height, NOTIFICATIONS)
      add(wm, Gravity.TOP or Gravity.RIGHT, wide - half, height, CONTROLS)
    }.onFailure { Log.w(TAG, "Top swipe couldn't start: ${it.javaClass.simpleName}") }
    ahead = null
    sync()
    if (lies()) ask("", anew = true)
  }

  // ---- A film on a phone that lies on its side ----

  private fun lies() = service.resources.configuration.orientation == Configuration.ORIENTATION_LANDSCAPE

  /** The app in front, while the phone lies on its side. */
  private var ahead: String? = null
  /** Apps whose film went into a small window all the same as a centre opened over it. */
  private fun shrinks(app: String?) = app != null && prefs.getStringSet(FILMS, null)?.contains(app) == true
  /** Over such a film the phone's own panel is left alone: that lies over everything and moves nothing. */
  private fun leaves() = ahead != null && lies() && shrinks(ahead)

  /** On [eyes]: the window of an app that is on top, without those of the launcher and the small ones. */
  private fun inFront(): String? = runCatching {
    service.windows.filter { it.type == AccessibilityWindowInfo.TYPE_APPLICATION && !(Build.VERSION.SDK_INT >= 26 && it.isInPictureInPictureMode) }
      .sortedByDescending { it.layer }.firstNotNullOfOrNull { w -> w.root?.packageName?.toString()?.takeIf { it != service.packageName } }
  }.getOrNull()

  private fun small() = Build.VERSION.SDK_INT >= 26 && runCatching { service.windows.any { it.isInPictureInPictureMode } }.getOrDefault(false)

  /**
   * A centre opens over [ahead]. An app is not told that the person leaves it, so its film stays as large as it is; should it go
   * into a small window all the same, the phone's own panel is left to this app from then on.
   */
  private fun watch() {
    val app = ahead?.takeIf { lies() } ?: return
    if (small()) return
    var seen = false
    FILM_MS.forEach { late ->
      main.postDelayed({
        if (!seen && PanelActivity.visible && small()) {
          seen = true
          Log.w(TAG, "Film: $app went into a small window under the centre, the phone's own panel is left to it on its side")
          prefs.edit().putStringSet(FILMS, prefs.getStringSet(FILMS, null).orEmpty() + app).apply()
        }
      }, late)
    }
  }

  /** The strips let touches through on the lock screen. */
  fun sync(off: Boolean = locked()) {
    if (off) lockSeenAt = SystemClock.uptimeMillis()
    val wm = service.getSystemService(WindowManager::class.java)
    val leaves = leaves()
    for (zone in zones) {
      val p = zone.layoutParams as? WindowManager.LayoutParams ?: continue
      val flags = if (off || leaves) p.flags or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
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
    // And for what stands in the free room beside them.
    var useful: String? = null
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
          useful = if (pill || icons) null else runCatching { OwnScreens.strip?.onUseful(e.rawX) }.getOrNull()
          runCatching { OwnScreens.strip?.touched() }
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
        } else if (useful != null && still && !locked()) {
          val kind = useful
          runCatching { if (kind != null) OwnScreens.strip?.openUseful(kind) }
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
    watch()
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

  private val closeAgain = Runnable { if (!allowed() && !leaves()) close() }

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
    ask((event.text.joinToString(" ") + " " + (event.contentDescription ?: "")).lowercase(), anew = true)
  }

  private val again = Runnable { if (on && !locked() && !allowed()) ask("", anew = false) }
  @Volatile private var unknownSaidAt = 0L

  /** A question is out, and what is to be asked once that is answered: only the last of them counts. */
  private var asking = false
  private var next: Pair<String, Boolean>? = null

  /**
   * Whether Android's panel is open, asked on [eyes]: a window answers for itself, and one whose app is just starting lets
   * the question wait until it is done. Nothing of the launcher was drawn meanwhile. (The owner's film of 30 Dec: a finger on
   * the phone's side bar, on the way home, and the home screen stayed away for 1.6 seconds, with the wallpaper bare.)
   * [anew]: something has changed on the screen, so it is looked at again a few times.
   */
  private fun ask(words: String, anew: Boolean) {
    if (asking) {
      next = words to (anew || next?.second == true)
      return
    }
    asking = true
    val at = SystemClock.uptimeMillis()
    val meant = allowed(at)
    val side = lies()
    eyes.execute {
      val open = shadeOpen()
      val app = if (side) inFront() else null
      main.post {
        asking = false
        // While a panel lies over it the app beneath is still the one in front.
        if (app != ahead && (app != null || !side)) {
          ahead = app
          sync()
        }
        answered(open, words, anew, at, meant)
        next?.let { next = null; ask(it.first, it.second) }
      }
    }
  }

  private fun answered(open: Boolean, words: String, anew: Boolean, at: Long, meant: Boolean) {
    if (!on || locked()) return
    val now = SystemClock.uptimeMillis()
    // Still open, on purpose: allowed until a moment after it closes.
    if (meant) {
      if (open) allowSystemUntil = now + 1500
      return
    }
    if (allowed(now)) return
    if (open && leaves()) return
    if (open) {
      // An answer that was long in coming may tell of a panel that is shut by now.
      if (now - at < STALE_MS || largeSystem().any()) takeOver(words)
      return
    }
    if (!anew) return
    // It may still be sliding down, with no further event once it has arrived: look again as it comes.
    main.removeCallbacks(again)
    LOOK_AGAIN_MS.forEach { main.postDelayed(again, it) }
  }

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
    if (!PanelActivity.visible) main.postDelayed({
      watch()
      PanelActivity.open(service, panel)
    }, 120)
  }

  /**
   * Android's pulled-down panel: a large system window with the focus, known by its name or by what is in it (the
   * name differs by version and language). The power menu and the volume bar have neither. Only on [eyes].
   */
  private fun shadeOpen(): Boolean = runCatching {
    largeSystem().any { w ->
      val title = w.title?.toString()?.lowercase()?.replace(" ", "").orEmpty()
      if ("notificationshade" in title || "statusbar" in title) return@any true
      val root = w.root
      // Another app's own large window (a side bar) has none of these, and is not asked for them.
      val found = root?.packageName?.contains("systemui") == true &&
        SHADE_IDS.any { root.findAccessibilityNodeInfosByViewId("com.android.systemui:id/$it").isNotEmpty() }
      // Names only of system windows, to find out what a phone calls its panel. One not known to be it goes where
      // the problem report picks it up, at most every ten seconds.
      if (!found && SystemClock.uptimeMillis() - unknownSaidAt > 10_000) {
        unknownSaidAt = SystemClock.uptimeMillis()
        Log.w(TAG, "Large system window \"$title\" of ${root?.packageName} not taken for Android's panel")
      }
      found
    }
  }.getOrDefault(false)

  /** The phone's own large windows that have the focus or the finger. This is known without asking them. */
  private fun largeSystem(): List<AccessibilityWindowInfo> = runCatching {
    val half = service.resources.displayMetrics.heightPixels / 2
    service.windows.filter { w ->
      w.type == AccessibilityWindowInfo.TYPE_SYSTEM && (w.isFocused || w.isActive) && Rect().also(w::getBoundsInScreen).height() > half
    }
  }.getOrDefault(emptyList())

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
    /** Where the apps are kept whose film shrinks under a centre. */
    private const val FILMS = "filmsThatShrink"
    private val FILM_MS = longArrayOf(500, 900, 1400, 2200)
    /** Where the questions to other apps' windows are asked: never where the launcher is drawn. */
    private val eyes: ExecutorService by lazy { Executors.newSingleThreadExecutor() }
    private const val STALE_MS = 700L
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
