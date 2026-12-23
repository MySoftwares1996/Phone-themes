package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.annotation.SuppressLint
import android.app.KeyguardManager
import android.bluetooth.BluetoothManager
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Rect
import android.location.LocationManager
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.provider.Settings
import android.telephony.TelephonyManager
import android.util.Log
import android.view.Display
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.ImageView
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import kotlin.math.abs
import kotlin.math.hypot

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
  private var panelOpeningUntil = 0L
  /**
   * When the phone was last seen locked, woken or unlocked (uptime). Android's lock screen lives in the same
   * SystemUI window as the notification shade: as it slides away after an unlock it looks like a pulled-down shade
   * for a moment, and the glass notification centre opened by itself. Nothing is taken over until a little after.
   */
  private var lockSeenAt = 0L
  /**
   * Whether Android's shade window has been seen closed since the phone was last locked or woken. Until then a
   * "shade" is the lock screen going away (ColorOS can take longer than the grace to slide it off), never a pull-down.
   */
  private var shadeGoneSinceLock = true
  /** Locked at the last window change: the unlock is noticed here, not only when Android's (late) broadcast comes. */
  private var wasLocked = false
  /** While a tile is being flipped (and a moment after), Android's panel is open on purpose: never taken over. */
  private var tileBusyUntil = 0L
  private var strip: StatusStrip? = null
  /** A cover over the whole screen while Android's own panel is open underneath (see [showVeil]). */
  private var veil: View? = null
  private val dropVeil = Runnable { removeVeil() }

  /**
   * The top-edge zones step aside on the lock screen: they would take the swipe from Android's own lock-screen
   * pull-down, and the glass centres can't open before the phone is unlocked. Back once it is.
   */
  private val lockWatch = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
      lockSeenAt = SystemClock.uptimeMillis()
      shadeGoneSinceLock = false
      main.post {
        syncZoneTouch(off = intent?.action == Intent.ACTION_SCREEN_OFF || locked())
        // The status row does no work while the screen is off.
        when (intent?.action) {
          Intent.ACTION_POWER_CONNECTED -> {
            // Over other apps only, with the screen on: home and the theme's lock screen draw their own.
            val awake = getSystemService(PowerManager::class.java)?.isInteractive == true
            if (awake && strip?.ownScreenInFront != true && LockScreenActivity.current == null) ChargeOverlay.show(this@TopEdgeAccessibilityService)
            return@post
          }
          Intent.ACTION_SCREEN_OFF -> {
            ChargeOverlay.hide(this@TopEdgeAccessibilityService)
            strip?.pause()
            // Ready behind the dark screen, so the theme's lock screen is the first thing seen on waking.
            LockScreenActivity.show(this@TopEdgeAccessibilityService)
          }
          Intent.ACTION_SCREEN_ON -> {
            strip?.resume()
            // Some phones unbind the notification reader in the background (then new notifications reach neither
            // the status row nor the notification centre): ask Android to bind it again.
            NotificationCenterService.rebindIfNeeded(this@TopEdgeAccessibilityService)
            // Woken without a lock (no lock set, or still within its delay): no lock screen. Locked a moment after
            // the screen went off: it comes up now instead.
            if (!locked()) LockScreenActivity.current?.finish() else LockScreenActivity.show(this@TopEdgeAccessibilityService)
          }
        }
      }
    }
  }
  private var watchingLock = false

  private fun locked(): Boolean = getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true

  /** A notification banner is up: the swipe zones let touches through to it, then take the top edge back. */
  private val zonesBack = Runnable { syncZoneTouch() }
  private var banner: NotificationBanner? = null
  /** The launcher's own banner for new notifications (not while locked: the lock screen has its own). */
  private val bannerListener: (NotificationBanner.Data) -> Unit = { d -> if (!locked()) banner?.show(d) }

  private val onPeek: () -> Unit = {
    main.post {
      syncZoneTouch()
      main.removeCallbacks(zonesBack)
      val left = NotificationCenterService.peekUntil - System.currentTimeMillis()
      if (left > 0) main.postDelayed(zonesBack, left + 50)
    }
  }

  private fun syncZoneTouch(off: Boolean = locked() || NotificationCenterService.peeking()) {
    val wm = getSystemService(WINDOW_SERVICE) as WindowManager
    for (z in zones) {
      val p = z.layoutParams as? WindowManager.LayoutParams ?: continue
      val flags = if (off) p.flags or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
      else p.flags and WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE.inv()
      if (flags != p.flags) {
        p.flags = flags
        runCatching { wm.updateViewLayout(z, p) }
      }
    }
  }

  override fun onServiceConnected() {
    super.onServiceConnected()
    CrashLog.install(this)
    instance = this
    doubleTapStatus = getSharedPreferences(GESTURE_PREFS, Context.MODE_PRIVATE).getBoolean(KEY_DOUBLE_TAP_STATUS, true)
    addZones()
    try {
      val filter = IntentFilter().apply {
        addAction(Intent.ACTION_SCREEN_OFF)
        addAction(Intent.ACTION_SCREEN_ON)
        addAction(Intent.ACTION_USER_PRESENT)
        addAction(Intent.ACTION_POWER_CONNECTED)
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) registerReceiver(lockWatch, filter, Context.RECEIVER_NOT_EXPORTED)
      else registerReceiver(lockWatch, filter)
      watchingLock = true
    } catch (e: Exception) {
    }
    // The handles under the status bar aren't needed while the top edge itself works.
    EdgeTriggerService.stop(this)
    // The iOS-style status row over every app (the launcher draws its own on the home screen).
    strip = StatusStrip(this).also { it.start() }
    NotificationCenterService.peekListeners.add(onPeek)
    banner = NotificationBanner(this)
    NotificationCenterService.bannerListeners.add(bannerListener)
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    // This runs for every window change in every app, in the launcher's own process: an error here must never
    // crash the launcher (the phone would then fall back to its own home screen).
    try {
      handleEvent(event ?: return)
    } catch (e: Exception) {
    }
  }

  private fun handleEvent(event: AccessibilityEvent) {
    // A tap usually opens another page of the same app (a new colour under the bar): read it again once it settles.
    if (event.eventType == AccessibilityEvent.TYPE_VIEW_SCROLLED || event.eventType == AccessibilityEvent.TYPE_VIEW_CLICKED) {
      strip?.onScrolled()
      return
    }
    if (event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
      // A small floating window (the screen recorder's chip, a bubble) is not an app in front.
      if (!smallWindow(event)) event.packageName?.toString()?.let { strip?.onWindow(it, event.className?.toString()) }
    }
    val now = SystemClock.uptimeMillis()
    if (windowEvent(event)) {
      // Locked, or unlocked just now: the grace runs from here. Android's "unlocked" broadcast can come a moment
      // after the lock screen starts sliding away, and that slide looks like a pulled-down shade.
      val isLocked = locked()
      if (isLocked || wasLocked) {
        lockSeenAt = now
        shadeGoneSinceLock = false
      }
      wasLocked = isLocked
    }
    if (now < tileBusyUntil) return
    val panel = when (event.eventType) {
      AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED ->
        if (event.packageName?.toString() == SYSTEM_UI) panelFromText(event) ?: panelFromWindows() else null
      AccessibilityEvent.TYPE_WINDOWS_CHANGED -> panelFromWindows()
      else -> null
    }
    // What Android announced and which panel that made: to see, in the log, why a pull on the right sometimes opens the
    // notifications (a few lines per pull; Android's own system windows only).
    if (event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && event.packageName?.toString() == SYSTEM_UI) {
      Log.i(TAG, "ShadeEvent: text=${event.text} desc=${event.contentDescription} -> ${panel ?: "none"}")
    }
    if (panel == null) {
      // Gone for good only once the unlock has settled (the lock window can drop focus for a moment while it slides).
      if (!shadeGoneSinceLock && now - lockSeenAt > 900 && windowEvent(event) && !locked() && !systemShadeOpen()) shadeGoneSinceLock = true
      // Android's panel closed: the next one is taken over again. (Not right after
      // the link opened it: it takes a moment to appear.)
      if (systemShadeAllowedAt != 0L && now - systemShadeAllowedAt > 1500 && !systemShadeOpen()) systemShadeAllowedAt = 0L
      return
    }
    if (systemShadeAllowedAt != 0L) return
    if (now - lastTakeover < 800) return
    // Our panel is still being brought up (a cold start takes more than a second on a slow phone) and Android's shade
    // showed itself again meanwhile: put that one away, do not open a second panel (one pull opened it twice).
    if (now < panelOpeningUntil && !ControlCenterActivity.visible) {
      lastTakeover = now
      Log.i(TAG, "Panel: Android's shade came back while the theme's panel is opening, closed")
      closeSystemShade()
      return
    }
    // The lock screen's pull-down is Android's; nothing can open over it. Nor right after waking or unlocking: the
    // lock screen sliding away is the same window as the shade, not a pull-down.
    if (locked()) {
      lockSeenAt = now
      shadeGoneSinceLock = false
      return
    }
    if (now - lockSeenAt < UNLOCK_GRACE_MS || !shadeGoneSinceLock) return
    lastTakeover = now
    panelOpeningUntil = now + 2200
    // The theme's panel is already up (this pull opened it from the top edge): only put Android's shade away.
    if (ControlCenterActivity.visible) {
      Log.i(TAG, "Panel: Android's shade over the theme's panel, closed")
      closeSystemShade()
      return
    }
    Log.i(TAG, "Panel: $panel (Android's shade taken over; zones=${zones.size} peeking=${NotificationCenterService.peeking()} sinceLock=${now - lockSeenAt} ms)")
    // Cover Android's panel at once while it closes and the glass centre opens over it.
    showVeil(picture = false) {
      closeSystemShade()
      main.postDelayed({ EdgeTriggerService.openPanel(this, panel) }, 120)
      main.postDelayed({ removeVeil() }, 450)
    }
  }

  /**
   * Covers the whole screen so Android's own panel, open underneath for a moment, is never seen. With [picture]
   * the cover is a still picture of the screen as it is now (taken just before, thrown away when the cover goes);
   * otherwise, or where no picture can be taken, it is the dark colour of the glass panels. [then] runs once the
   * cover is up. Touches on it are swallowed, and it goes by itself after 5 s at the latest.
   */
  private fun showVeil(picture: Boolean, then: () -> Unit) {
    removeVeil()
    if (picture && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      try {
        takeScreenshot(
          Display.DEFAULT_DISPLAY,
          mainExecutor,
          object : TakeScreenshotCallback {
            override fun onSuccess(result: ScreenshotResult) {
              val still = try {
                Bitmap.wrapHardwareBuffer(result.hardwareBuffer, result.colorSpace)?.let { hw ->
                  hw.copy(Bitmap.Config.ARGB_8888, false).also { hw.recycle() }
                }
              } catch (e: Exception) {
                null
              } finally {
                try { result.hardwareBuffer.close() } catch (e: Exception) { }
              }
              addVeil(still)
              then()
            }

            override fun onFailure(errorCode: Int) {
              addVeil(null)
              then()
            }
          }
        )
        return
      } catch (e: Exception) {
        // no picture: the plain cover below
      }
    }
    addVeil(null)
    then()
  }

  /**
   * The colour the panels open in: their surface (light, or dark), as the "Colours" setting says (Auto follows the
   * phone). The plain cover used to be dark navy, a black flash before the light panel came in.
   */
  internal fun panelColor(): Int {
    val choice = try {
      getSharedPreferences("launcher_kit", MODE_PRIVATE).getString("setting:launcherSettings", null)
        ?.let { org.json.JSONObject(it).optString("pixelColors", "auto") } ?: "auto"
    } catch (e: Exception) {
      "auto"
    }
    val night = (resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK) ==
      android.content.res.Configuration.UI_MODE_NIGHT_YES
    val dark = if (choice == "light") false else if (choice == "dark") true else night
    return if (dark) Color.rgb(17, 19, 24) else Color.rgb(249, 249, 255)
  }

  @SuppressLint("ClickableViewAccessibility")
  private fun addVeil(still: Bitmap?) {
    val wm = getSystemService(WINDOW_SERVICE) as WindowManager
    val view: View = if (still != null) {
      ImageView(this).apply {
        scaleType = ImageView.ScaleType.FIT_XY
        setImageBitmap(still)
      }
    } else {
      View(this).apply { setBackgroundColor(panelColor()) }
    }
    view.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
    view.setOnTouchListener { _, _ -> true }
    val size = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      wm.maximumWindowMetrics.bounds.let { it.width() to it.height() }
    } else {
      resources.displayMetrics.let { it.widthPixels to it.heightPixels }
    }
    val params = WindowManager.LayoutParams(
      size.first,
      size.second,
      WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
        WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS or
        WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
      PixelFormat.OPAQUE
    ).apply {
      gravity = Gravity.TOP or Gravity.START
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
      } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
      }
    }
    try {
      wm.addView(view, params)
      veil = view
      main.removeCallbacks(dropVeil)
      main.postDelayed(dropVeil, 5000)
    } catch (e: Exception) {
      veil = null
    }
  }

  /** Takes the cover away with a short fade. */
  private fun removeVeil() {
    main.removeCallbacks(dropVeil)
    val v = veil ?: return
    veil = null
    val wm = getSystemService(WINDOW_SERVICE) as WindowManager
    v.animate().alpha(0f).setDuration(180).withEndAction {
      // The picture is taken off the view before the window goes (a last frame drawn after a recycle crashed the
      // whole launcher), and only freed a moment later.
      val still = ((v as? ImageView)?.drawable as? android.graphics.drawable.BitmapDrawable)?.bitmap
      (v as? ImageView)?.setImageDrawable(null)
      runCatching { wm.removeViewImmediate(v) }.onFailure { runCatching { wm.removeView(v) } }
      if (still != null) main.postDelayed({ runCatching { if (!still.isRecycled) still.recycle() } }, 1000)
    }.start()
  }

  /** From the window title Android announces: "Quick settings" → controls, "Notification shade" → notifications. */
  private fun panelFromText(event: AccessibilityEvent): String? {
    val text = (event.text.joinToString(" ") + " " + (event.contentDescription ?: "")).lowercase()
    // The titles in the phone's own language first (Android announces "Quick settings" / "Notification shade" in it),
    // then the English words below for SystemUI builds that don't keep Android's string names.
    val own = shadePhrases()
    if (own.getValue(EdgeTriggerService.PANEL_CONTROLS).any { it in text }) return EdgeTriggerService.PANEL_CONTROLS
    if (own.getValue(EdgeTriggerService.PANEL_NOTIFICATIONS).any { it in text }) return EdgeTriggerService.PANEL_NOTIFICATIONS
    return when {
      "quick setting" in text || "control cent" in text -> EdgeTriggerService.PANEL_CONTROLS
      // Only the panel's own title: any other system window that merely mentions "notification"
      // (a dialog, a heads-up, a settings hint) must not pull the glass centre down by itself.
      "notification shade" in text || "notification panel" in text || "notification cent" in text ->
        EdgeTriggerService.PANEL_NOTIFICATIONS
      else -> null
    }
  }

  private var shadeCache: Pair<String, Map<String, List<String>>>? = null

  /**
   * What Android calls its two panels when it announces them, in the phone's current language (kept until the language
   * changes). Short or blank texts are left out so an ordinary word can't be taken for a panel.
   */
  private fun shadePhrases(): Map<String, List<String>> {
    val tag = resources.configuration.locales.toLanguageTags()
    shadeCache?.let { if (it.first == tag) return it.second }
    val made = SHADE_STRING_NAMES.mapValues { (_, names) ->
      systemUiStrings(names).map { it.trim().trimEnd('.', '。') }.filter { it.length >= 4 }
    }
    shadeCache = tag to made
    return made
  }

  private fun smallWindow(e: AccessibilityEvent): Boolean = try {
    val r = android.graphics.Rect()
    val src = e.source
    if (src == null) {
      false
    } else {
      src.getBoundsInScreen(r)
      val dm = resources.displayMetrics
      r.width() < dm.widthPixels * 0.6f || r.height() < dm.heightPixels * 0.4f
    }
  } catch (e2: Exception) {
    false
  }

  /** The shade's window is open and in use (not just a heads-up notification): notifications. */
  private fun windowEvent(e: AccessibilityEvent) =
    e.eventType == AccessibilityEvent.TYPE_WINDOWS_CHANGED || e.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED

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
    ChargeOverlay.hide(this)
    if (watchingLock) runCatching { unregisterReceiver(lockWatch) }
    watchingLock = false
    veil?.let { v -> runCatching { (getSystemService(WINDOW_SERVICE) as WindowManager).removeView(v) } }
    veil = null
    NotificationCenterService.peekListeners.remove(onPeek)
    NotificationCenterService.bannerListeners.remove(bannerListener)
    banner?.hide()
    banner = null
    strip?.stop()
    strip = null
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
      // Added while the phone is locked (the service starting at boot): stay out of the way until unlocked.
      syncZoneTouch()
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
    // Double-tap to lock: two short taps close together on the status bar.
    val slop = 10 * resources.displayMetrics.density
    var downAt = 0L
    var moved = false
    var lastTapAt = 0L
    var lastTapX = 0f
    var lastTapY = 0f
    view.setOnTouchListener { v, e ->
      when (e.actionMasked) {
        MotionEvent.ACTION_DOWN -> {
          startX = e.rawX
          startY = e.rawY
          fired = false
          downAt = e.eventTime
          moved = false
        }
        MotionEvent.ACTION_UP -> {
          if (!fired && !moved && doubleTapStatus && !locked() && e.eventTime - downAt < 250) {
            val near = hypot(e.rawX - lastTapX, e.rawY - lastTapY) <= 48 * resources.displayMetrics.density
            if (lastTapAt != 0L && e.eventTime - lastTapAt <= 300 && near) {
              lastTapAt = 0L
              v.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
              lockNow()
            } else {
              lastTapAt = e.eventTime
              lastTapX = e.rawX
              lastTapY = e.rawY
            }
          }
        }
        MotionEvent.ACTION_MOVE -> {
          if (abs(e.rawX - startX) > slop || abs(e.rawY - startY) > slop) moved = true
          val dy = e.rawY - startY
          if (!fired && dy > trigger && dy > abs(e.rawX - startX) && !locked()) {
            fired = true
            Log.i(TAG, "Panel: $panel (top edge)")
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

  /**
   * Locks the phone the way the power button does (fingerprint, face or PIN needed afterwards). Not while a call is
   * ringing, so a stray double tap can't hang the screen up on someone.
   */
  fun lockNow(): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return false
    val audio = getSystemService(android.media.AudioManager::class.java)
    if (audio?.mode == android.media.AudioManager.MODE_RINGTONE) return false
    return performGlobalAction(GLOBAL_ACTION_LOCK_SCREEN)
  }

  /** Turns the status row over other apps on or off. */
  fun setStatusStrip(on: Boolean) {
    strip?.setEnabled(on)
  }

  /** Opens Android's own panel (the control centre has a button for it). */
  fun openSystemPanel(quickSettings: Boolean): Boolean {
    systemShadeAllowedAt = SystemClock.uptimeMillis()
    return performGlobalAction(if (quickSettings) GLOBAL_ACTION_QUICK_SETTINGS else GLOBAL_ACTION_NOTIFICATIONS)
  }

  /**
   * Flips Wi-Fi, Bluetooth, Airplane mode, Location or Battery saver the way a finger would:
   * opens Android's quick settings, taps that tile, closes the panel again. Android doesn't
   * let apps change these switches directly. [done] gets true when the switch really changed
   * (so a phone whose tile opens a dialog instead reports false and the caller falls back to
   * opening the settings panel). Only the system UI window is looked at, and only for the
   * tile's name.
   */
  fun toggleTile(kind: String, done: (Boolean) -> Unit) {
    // The English names, plus the same names in the phone's own language (read from SystemUI's strings).
    val labels = TILE_LABELS[kind]?.let { it + systemUiLabels(kind) }
    if (labels == null || getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true) {
      done(false)
      return
    }
    tileBusyUntil = SystemClock.uptimeMillis() + 8500
    main.post {
      val before = tileState(kind)
      // A still picture of the screen covers Android's quick settings while the tile is tapped underneath.
      showVeil(picture = true) { flipUnderVeil(kind, labels, before, done) }
    }
  }

  private fun flipUnderVeil(kind: String, labels: List<String>, before: Boolean?, done: (Boolean) -> Unit) {
    val started = SystemClock.uptimeMillis()
    systemShadeAllowedAt = started
    if (!performGlobalAction(GLOBAL_ACTION_QUICK_SETTINGS)) {
      systemShadeAllowedAt = 0L
      tileBusyUntil = 0L
      removeVeil()
      Log.w(TAG, "Tile $kind: quick settings would not open")
      done(false)
      return
    }
    var finished = false
    var note = ""
    val finish = { ok: Boolean, why: String ->
      if (!finished) {
        finished = true
        tileBusyUntil = SystemClock.uptimeMillis() + 1200
        closeShadeSurely()
        // The cover stays until Android's panel has slid away.
        main.postDelayed({ removeVeil() }, 380)
        main.postDelayed({ systemShadeAllowedAt = 0L }, 900)
        Log.w(TAG, "Tile $kind: $why in ${SystemClock.uptimeMillis() - started} ms; $note")
        done(ok)
      }
    }
    var tries = 0
    var clicked: AccessibilityNodeInfo? = null
    var checkedBefore: Boolean? = null
    var stateBefore: String? = null
    var clickedAt = 0L
    var staleSince = 0L
    var retried = false
    val step = object : Runnable {
      override fun run() {
        if (finished) return
        tries++
        val now = SystemClock.uptimeMillis()
        if (clickedAt == 0L) {
          // Tap the tile the moment the panel shows it (3 s at most). A tile that isn't on the first page of
          // quick settings is looked for on the next pages.
          val tile = findTileNode(labels)
          if (tile != null && before != null && tile.isCheckable && tile.isChecked != before) {
            // The tile can still show the old position for a moment after the setting changed (the Aeroplane tile,
            // flipped a few seconds ago): tapping it then asks for the position the phone is already in. Give it a
            // moment to catch up (1.5 s at most), then tap anyway.
            if (staleSince == 0L) staleSince = now
            if (now - staleSince < 1500) {
              main.postDelayed(this, 50)
              return
            }
          }
          if (tile != null) {
            checkedBefore = if (tile.isCheckable) tile.isChecked else null
            stateBefore = stateText(tile)
            note = "tapped ${describe(tile)}; veil ${veilNote()}; windows ${windowsNote()}"
            if (tile.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
              clicked = tile
              clickedAt = now
            }
          } else if (now - started > 3000) {
            note = "veil ${veilNote()}; windows ${windowsNote()}"
            return finish(false, "tile not found")
          } else if (tries == 24 || tries == 40) {
            nextQuickSettingsPage()
          }
        } else {
          val state = tileState(kind)
          if (before != null && state != null) {
            if (state != before) return finish(true, "switched")
            // The tile already shows the new position while the radio is still catching up (Bluetooth, Wi-Fi,
            // mobile data take a few seconds): what the tile shows is what the person sees.
            val c = clicked
            if (c != null && c.refresh() && checkedBefore != null && c.isChecked != checkedBefore) return finish(true, "tile switched")
          } else {
            // The phone doesn't say: read the tile itself (on/off, or its spoken state).
            val c = clicked
            if (c != null && c.refresh()) {
              if (checkedBefore != null && c.isChecked != checkedBefore) return finish(true, "tile switched")
              if (stateBefore != null && stateText(c) != stateBefore) return finish(true, "tile switched")
            }
            if (checkedBefore == null && stateBefore == null && now - clickedAt > 300) return finish(true, "tapped (state unknown)")
            // The tile doesn't show its state either: the tap is taken as done (opening the settings page
            // instead would be the very thing the button is meant to avoid).
            if (now - clickedAt > 1200) return finish(true, "tapped (no visible change)")
          }
          // The first tap can be swallowed (the tile was still settling after an earlier flip). If nothing moved
          // after 2.5 s, tap the tile once more; the checks above still decide whether anything really changed.
          if (!retried && now - clickedAt > 2500) {
            retried = true
            val again = findTileNode(labels)
            if (again != null && again.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
              clicked = again
              clickedAt = now
              note += "; tapped again"
            }
          }
          // The radios take a few seconds to finish switching; give them that before giving up.
          if (now - clickedAt > (if (kind in SLOW_KINDS) 5000 else 3000)) {
            val c = clicked
            val tileNow = if (c != null && c.refresh()) "checked=${c.isChecked} enabled=${c.isEnabled}" else "gone"
            return finish(false, "no change (tile $tileNow, was checked=$checkedBefore, setting=$state)")
          }
        }
        main.postDelayed(this, 50)
      }
    }
    main.postDelayed(step, 120)
  }

  /**
   * Closes Android's panel and anything it opened (a tile's detail pop-up). Back is pressed only while a
   * system UI window still has the focus, so the app underneath (or this centre) is never closed by it.
   */
  private fun closeShadeSurely() {
    closeSystemShade()
    // The second look comes late enough (and after the first Back had time to move the focus) that the window list
    // is no longer the old one: a Back sent on a stale list would close this centre or the app underneath instead.
    var pressedAt = 0L
    for (delay in listOf(260L, 900L)) {
      main.postDelayed({
        val now = SystemClock.uptimeMillis()
        if (now - pressedAt > 500 && systemUiFocused()) {
          Log.w(TAG, "Android's panel still open: pressing Back")
          pressedAt = now
          performGlobalAction(GLOBAL_ACTION_BACK)
        }
      }, delay)
    }
  }

  private fun systemUiFocused(): Boolean = try {
    windows.any { w -> w.isFocused && w.root?.packageName?.toString() == SYSTEM_UI }
  } catch (e: Exception) {
    false
  }

  /** What the cover is (for the problem report): a picture, plain, or missing. */
  private fun veilNote(): String {
    val v = veil ?: return "none"
    val kind = if (v is ImageView) "picture" else "plain"
    return "$kind shown=${v.isShown} attached=${v.isAttachedToWindow}"
  }

  /** The windows on screen, top first, with their layers (for the problem report). */
  private fun windowsNote(): String = try {
    windows.sortedByDescending { it.layer }.take(6).joinToString(", ") { w ->
      val title = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) w.title?.toString()?.take(24) else null
      "${w.type}/${w.layer}/${title ?: w.root?.packageName ?: "?"}"
    }
  } catch (e: Exception) {
    "?"
  }

  private fun describe(n: AccessibilityNodeInfo): String {
    val name = (n.contentDescription ?: n.text)?.toString()?.take(30)
    return "${n.className?.toString()?.substringAfterLast('.')} \"$name\" checkable=${n.isCheckable}"
  }

  private fun stateText(n: AccessibilityNodeInfo): String? {
    val state = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) n.stateDescription?.toString() else null
    return state ?: n.contentDescription?.toString()
  }

  /** Moves Android's quick settings on to its next page (where the tile may be). */
  private fun nextQuickSettingsPage() {
    val roots = try {
      windows.mapNotNull { it.root }
    } catch (e: Exception) {
      return
    }
    for (root in roots) {
      if (root.packageName?.toString() != SYSTEM_UI) continue
      val pager = findScrollable(root, 0) ?: continue
      if (pager.performAction(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD)) return
    }
  }

  private fun findScrollable(node: AccessibilityNodeInfo, depth: Int): AccessibilityNodeInfo? {
    if (depth > 30) return null
    if (node.isScrollable && node.isVisibleToUser) return node
    for (i in 0 until node.childCount) {
      val found = node.getChild(i)?.let { findScrollable(it, depth + 1) }
      if (found != null) return found
    }
    return null
  }

  /** The current state of the switch behind a tile, or null when it can't be read. */
  private fun tileState(kind: String): Boolean? = switchState(this, kind)

  /** The quick-settings tile whose name matches one of [labels]: the part of it that flips the switch. */
  private fun findTileNode(labels: List<String>): AccessibilityNodeInfo? {
    val roots = try {
      windows.mapNotNull { it.root }
    } catch (e: Exception) {
      return null
    }
    // First a real tile (tappable and long-pressable); some phones' tiles (ColorOS) are only tappable, so then
    // any tappable button with the name below the status bar.
    for (strict in listOf(true, false)) {
      for (root in roots) {
        if (root.packageName?.toString() != SYSTEM_UI) continue
        val tile = findTile(root, labels, 0, strict) ?: continue
        return switchPart(tile)
      }
    }
    return null
  }

  /**
   * Some phones split a tile in two (ColorOS: the round icon flips the switch, the name with a "›" opens a
   * detail pop-up, as for Personal hotspot). Given the part found by name, this finds the part that flips:
   * an on/off control first, else a tappable part beside it (above or to the left of the name).
   */
  private fun switchPart(found: AccessibilityNodeInfo): AccessibilityNodeInfo {
    if (found.isCheckable) return found
    val screen = resources.displayMetrics
    val at = Rect().also { found.getBoundsInScreen(it) }
    // The tile itself: the nearest parent that is still tile-sized.
    var tile: AccessibilityNodeInfo = found
    var p = found.parent
    var up = 0
    val r = Rect()
    while (p != null && up < 2) {
      p.getBoundsInScreen(r)
      if (r.width() > screen.widthPixels * 0.55 || r.height() > screen.heightPixels * 0.3) break
      tile = p
      p = p.parent
      up++
    }
    val parts = mutableListOf<AccessibilityNodeInfo>()
    collectTappable(tile, 0, parts)
    parts.firstOrNull { it.isCheckable }?.let { return it }
    val beside = parts.filter { n ->
      if (n == found) return@filter false
      n.getBoundsInScreen(r)
      val above = r.bottom <= at.top + 8 && r.right > at.left - 8 && r.left < at.right + 8
      val left = r.right <= at.left + 8 && r.bottom > at.top && r.top < at.bottom
      above || left
    }
    return beside.minByOrNull { n -> n.getBoundsInScreen(r); abs(r.centerX() - at.centerX()) + abs(r.centerY() - at.centerY()) }
      ?: found
  }

  private fun collectTappable(node: AccessibilityNodeInfo, depth: Int, into: MutableList<AccessibilityNodeInfo>) {
    if (depth > 5) return
    if (node.isClickable && node.isVisibleToUser) into.add(node)
    for (i in 0 until node.childCount) node.getChild(i)?.let { collectTappable(it, depth + 1, into) }
  }

  /** A visible tile (tappable and long-pressable, which status icons are not) named like a label. */
  private fun findTile(node: AccessibilityNodeInfo, labels: List<String>, depth: Int, strict: Boolean): AccessibilityNodeInfo? {
    if (depth > 30) return null
    val text = ((node.text?.toString() ?: "") + " " + (node.contentDescription?.toString() ?: "")).lowercase()
    if (text.isNotBlank() && labels.any { it in text }) {
      var n: AccessibilityNodeInfo? = node
      var up = 0
      val bounds = Rect()
      val barBottom = statusBarHeight()
      while (n != null && up < 4) {
        if (n.isClickable && n.isVisibleToUser) {
          if (strict && n.isLongClickable) return n
          if (!strict) {
            // Not a status bar icon ("Airplane mode on"): those sit in the top strip.
            n.getBoundsInScreen(bounds)
            if (bounds.top >= barBottom) return n
          }
        }
        n = n.parent
        up++
      }
    }
    for (i in 0 until node.childCount) {
      val found = node.getChild(i)?.let { findTile(it, labels, depth + 1, strict) }
      if (found != null) return found
    }
    return null
  }

  /**
   * What SystemUI itself calls the tile in the phone's language ("Wi-Fi", "वाई-फ़ाई", "WLAN"...), lower case.
   * Empty when SystemUI's strings can't be read: the English names above still apply then.
   */
  private fun systemUiLabels(kind: String): List<String> {
    val names = TILE_STRING_NAMES[kind] ?: return emptyList()
    return systemUiStrings(names)
  }

  /** SystemUI's strings with these names in the phone's language (lower case, blanks to fill in left out). */
  private fun systemUiStrings(names: List<String>): List<String> {
    return try {
      val res = packageManager.getResourcesForApplication(SYSTEM_UI)
      names.mapNotNull { name ->
        val id = res.getIdentifier(name, "string", SYSTEM_UI)
        // Skip texts with a blank to fill in ("%1$s"): they never are a tile's whole name.
        if (id == 0) null else res.getString(id).lowercase().takeIf { it.isNotBlank() && '%' !in it }
      }
    } catch (e: Exception) {
      emptyList()
    }
  }

  private fun statusBarHeight(): Int {
    val id = resources.getIdentifier("status_bar_height", "dimen", "android")
    return if (id > 0) resources.getDimensionPixelSize(id) else (24 * resources.displayMetrics.density).toInt()
  }

  companion object {
    /** How long after waking or unlocking a "shade" window is taken for the lock screen going away. */
    private const val UNLOCK_GRACE_MS = 2500L

    private const val SYSTEM_UI = "com.android.systemui"
    private const val TAG = "PhoneThemes"

    /** What each tile is called in Android's quick settings (lower case; the phone's language is English or close). */
    private val TILE_LABELS = mapOf(
      "wifi" to listOf("wi-fi", "wifi", "wlan", "internet"),
      "bluetooth" to listOf("bluetooth"),
      "airplane" to listOf("airplane", "aeroplane", "flight mode", "flight"),
      "location" to listOf("location"),
      "powersave" to listOf("battery saver", "power saving", "power saver", "battery saving"),
      "hotspot" to listOf("hotspot", "tethering"),
      "nfc" to listOf("nfc"),
      "darktheme" to listOf("dark theme", "dark mode"),
      "mobiledata" to listOf("mobile data", "cellular data", "sim1", "sim 1"),
      // Starts (or stops) the phone's own recorder: apps can't start a screen recording themselves.
      "screenrecord" to listOf("screen recording", "screen record", "screen recorder", "screenrecord")
    )

    /** Switches that run a radio: they take a few seconds to settle, so they get longer before a tap counts as missed. */
    private val SLOW_KINDS = setOf("wifi", "bluetooth", "mobiledata", "airplane", "nfc")

    /** SystemUI's own announcements of its two panels (Android's string names), by the panel they open. */
    private val SHADE_STRING_NAMES = mapOf(
      EdgeTriggerService.PANEL_CONTROLS to listOf("accessibility_desc_quick_settings", "accessibility_desc_qs_notification_shade"),
      EdgeTriggerService.PANEL_NOTIFICATIONS to listOf("accessibility_desc_notification_shade"),
    )

    /** The names of SystemUI's own strings for each tile (Android's, which many phones' SystemUI keeps). */
    private val TILE_STRING_NAMES = mapOf(
      "wifi" to listOf("quick_settings_wifi_label", "quick_settings_internet_label"),
      "bluetooth" to listOf("quick_settings_bluetooth_label"),
      "airplane" to listOf("quick_settings_airplane_mode_label"),
      "location" to listOf("quick_settings_location_label"),
      "powersave" to listOf("battery_detail_switch_title", "quick_settings_battery_saver_label"),
      "hotspot" to listOf("quick_settings_hotspot_label"),
      "nfc" to listOf("quick_settings_nfc_label"),
      "darktheme" to listOf("quick_settings_ui_mode_night_label"),
      "mobiledata" to listOf("quick_settings_cellular_detail_title", "mobile_data"),
      "screenrecord" to listOf("quick_settings_screen_record_label")
    )

    /** Whether a switch is on, where the phone says (null when it doesn't). */
    fun switchState(ctx: Context, kind: String): Boolean? = try {
      when (kind) {
        "wifi" -> ctx.applicationContext.getSystemService(WifiManager::class.java)?.isWifiEnabled
        "bluetooth" -> ctx.getSystemService(BluetoothManager::class.java)?.adapter?.isEnabled
        "airplane" -> Settings.Global.getInt(ctx.contentResolver, Settings.Global.AIRPLANE_MODE_ON, 0) == 1
        "location" ->
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) ctx.getSystemService(LocationManager::class.java)?.isLocationEnabled else null
        "powersave" -> ctx.getSystemService(PowerManager::class.java)?.isPowerSaveMode
        "nfc" -> android.nfc.NfcAdapter.getDefaultAdapter(ctx.applicationContext)?.isEnabled
        // Not public; where the phone allows reading it, the flip can be confirmed.
        "hotspot" -> ctx.applicationContext.getSystemService(WifiManager::class.java)?.let { wm ->
          WifiManager::class.java.getMethod("isWifiApEnabled").invoke(wm) as? Boolean
        }
        "mobiledata" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) ctx.getSystemService(TelephonyManager::class.java)?.isDataEnabled else null
        "darktheme" ->
          (ctx.resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK) ==
            android.content.res.Configuration.UI_MODE_NIGHT_YES
        else -> null
      }
    } catch (e: Exception) {
      null
    }

    @Volatile var instance: TopEdgeAccessibilityService? = null

    private const val GESTURE_PREFS = "gestures"
    private const val KEY_DOUBLE_TAP_STATUS = "doubleTapStatus"

    /** Whether a double tap on the status bar locks the phone (the Gestures switch in Settings). */
    @Volatile var doubleTapStatus = true

    fun saveDoubleTapStatus(context: Context, on: Boolean) {
      doubleTapStatus = on
      context.getSharedPreferences(GESTURE_PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY_DOUBLE_TAP_STATUS, on).apply()
    }

    fun isRunning(): Boolean = instance != null

    /** Whether the user switched the service on in accessibility settings. */
    fun isEnabled(context: Context): Boolean {
      val component = ComponentName(context, TopEdgeAccessibilityService::class.java).flattenToString()
      val enabled = Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: ""
      return enabled.split(':').any { it.equals(component, ignoreCase = true) }
    }
  }
}
