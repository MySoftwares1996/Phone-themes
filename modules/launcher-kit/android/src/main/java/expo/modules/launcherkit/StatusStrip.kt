package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.app.Activity
import android.app.KeyguardManager
import android.content.ComponentName
import android.content.Context
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Picture
import android.graphics.PixelFormat
import android.graphics.Rect
import android.graphics.RectF
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.provider.Settings
import android.util.Log
import android.util.TypedValue
import android.view.Display
import android.view.Gravity
import android.view.PixelCopy
import android.view.View
import android.view.ViewTreeObserver
import android.view.WindowInsets
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityWindowInfo
import java.util.concurrent.Executors
import kotlin.math.abs

/**
 * The launcher's status bar in place of Android's, over every screen. Android lets no app restyle its bar, so this lies
 * on top of it. The launcher's own screens put Android's bar away ([OwnScreens]) and are seen through this one; over any
 * other app it carries a picture of the top of that app, so that it is clear glass there too and Android's bar stays
 * hidden behind it. Only those few rows are kept, in memory, until the next picture. It takes no touches. Where an app
 * fills the screen and hides Android's bar (a film, a game), this one goes too. Switched off with the "statusBar"
 * setting.
 */
class StatusStrip(private val service: AccessibilityService) {
  private enum class Mode { AWAY, CLEAR, SOLID }

  /** What the bar lies on: the top of a page, and whether that is light. */
  private class Look(val picture: Bitmap?, val colour: Int, val light: Boolean)

  private val main = Handler(Looper.getMainLooper())
  private val windows = service.getSystemService(WindowManager::class.java)
  private val prefs = service.getSharedPreferences("launcher_kit", Context.MODE_PRIVATE)
  private val readings = StatusReadings(service) { view?.now = it }
  private var running = false
  private var view: StatusStripView? = null
  /** Bars that another has taken the place of, still up until that one is drawn. */
  private val leaving = mutableListOf<View>()
  private var mode = Mode.AWAY
  private var size = Size(0, 0, 0)

  private data class Size(val wide: Int, val tall: Int, val bar: Int)

  /** Another app in front, and its screen's class where Android said it. */
  private var app: String? = null
  private var screen: String? = null
  /** Shown for a moment before it is known whether the new app keeps Android's bar. */
  private var trustUntil = 0L
  /** Android lists its own bar among the windows on this phone: then its absence means that an app hid it. */
  private var barSeen = false
  /** This phone lists the bar even where it is hidden, so on the launcher's own screens the list is not asked. */
  private var listedAnyway = false
  private var overOwnSince = 0L
  /** Screens seen to hide Android's bar: the next time, this one does not come up over them first. */
  private val full = HashSet<String>()

  /** The last look of each app, so that it is right at once the next time. */
  private val looks = object : LinkedHashMap<String, Look>(16, 0.75f, true) {
    override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Look>?) = size > 24
  }
  private var latest: Look? = null
  /** The look of the app that one of the launcher's panels lies over. */
  private var under: Look? = null

  /** Drawn over everything. Only then do the launcher's own screens put Android's bar away. */
  val working: Boolean get() = view != null

  private fun wanted() = running && prefs.getString("setting:$SETTING", "on") != "off"

  private val changed = SharedPreferences.OnSharedPreferenceChangeListener { _, key ->
    if (key == "setting:$SETTING") main.post { restart() }
  }

  fun start() {
    running = true
    prefs.registerOnSharedPreferenceChangeListener(changed)
    OwnScreens.strip = this
    OwnScreens.install(service)
    restart()
  }

  fun stop() {
    running = false
    prefs.unregisterOnSharedPreferenceChangeListener(changed)
    main.removeCallbacksAndMessages(null)
    due = false
    unwatch()
    remove()
    readings.stop()
    OwnScreens.front?.let(OwnScreens::bars)
    if (OwnScreens.strip === this) OwnScreens.strip = null
  }

  /** Switched on or off, or the screen has another size. */
  private fun restart() {
    remove()
    size = measure()
    if (wanted()) {
      readings.start()
      add()
    } else {
      readings.stop()
    }
    unwatch()
    OwnScreens.front?.let {
      OwnScreens.bars(it)
      if (working) watch(it)
    }
    refresh()
  }

  /** The phone's settings changed: the bar is made again only if the screen turned or has another size. */
  fun configured() {
    if (measure() != size) restart() else refresh()
  }

  fun screen(awake: Boolean) {
    if (awake) {
      trustUntil = SystemClock.uptimeMillis() + TRUST_MS
      readings.read()
    }
    refresh()
  }

  // ---- The window ----

  private fun add(): StatusStripView? {
    val made = StatusStripView(service)
    made.now = readings.now
    made.hole = camera()
    made.upright = upright()
    made.visibility = View.INVISIBLE
    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT,
      size.bar,
      WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS or
        WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
      PixelFormat.TRANSLUCENT,
    )
    params.gravity = Gravity.TOP or Gravity.START
    params.title = "PhoneThemesStatusBar"
    params.windowAnimations = 0
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      params.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
      // Android's bar would push the window down below itself.
      params.fitInsetsTypes = 0
    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      params.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
    }
    return runCatching {
      windows.addView(made, params)
      view = made
      made
    }.onFailure { Log.w(TAG, "Status bar: couldn't be shown (${it.javaClass.simpleName})") }.getOrNull()
  }

  private fun remove() {
    (leaving + listOfNotNull(view)).forEach { runCatching { windows.removeViewImmediate(it) } }
    leaving.clear()
    view = null
    mode = Mode.AWAY
  }

  /** Lies on top again: of windows like this one, the last to come is the highest. The two are up together for a moment. */
  private fun raise() {
    val old = view ?: return
    val made = add() ?: return
    made.like(old)
    leaving.add(old)
    main.postDelayed({ if (leaving.remove(old)) runCatching { windows.removeViewImmediate(old) } }, 120)
  }

  // ---- Sheets of the launcher's own that lie over everything ----

  private var curtain = false
  private var frozenUntil = 0L

  /** A plain sheet hides the change to recent apps: the bar goes on above it. */
  fun curtain(up: Boolean) {
    if (curtain == up) return
    curtain = up
    if (up) raise()
    refresh()
  }

  /** The charging animation dims the whole screen: the bar goes on above it, dimmed as much. */
  fun over() = raise()

  fun shade(colour: Int) {
    view?.shade = colour
  }

  /**
   * A still picture of the whole screen, this bar in it, lies over everything while a switch is pressed in Android's
   * panel: nothing is to be seen of what goes on underneath. [bare]: the picture has no bar in it.
   */
  fun freeze(on: Boolean, bare: Boolean = false) {
    frozenUntil = if (on) SystemClock.uptimeMillis() + FROZEN_MS else 0L
    if (on && bare) raise()
    if (!on) refresh()
  }

  // ---- What is in front ----

  /** One of the launcher's own screens came to the front. */
  fun ownCame(activity: Activity) {
    app = null
    screen = null
    overOwnSince = 0L
    // The panels lie over an app, dimmed, which is there again when they go. Anything else hides what was there.
    if (activity is PanelActivity) {
      under = latest
      latest = latest?.let { Look(null, dimmed(it.colour), false) }
    } else {
      under = null
      latest = null
    }
    if (!working) return
    watch(activity)
    refresh()
    // React Native shows Android's bar once as it starts, and a pop-up can bring it back.
    longArrayOf(300, 700, 1600).forEach { main.postDelayed(refreshing, it) }
  }

  /** It went, to another of the launcher's or to another app: what follows says which. */
  fun ownLeft(activity: Activity) {
    unwatch()
    if (!working) return
    // How its top looked, for the moment before the next app has drawn its own.
    if (activity is PanelActivity) latest = under else pageOf(activity) { if (app == null || latest == null) latest = it }
    main.postDelayed(refreshing, OWN_LEAVES_MS)
  }

  private var touchedUntil = 0L

  /**
   * A finger on the top edge: Android may bring its own bar back for a moment. On the launcher's own screens a picture
   * of the page is laid under the words first, so that there are never two bars.
   */
  fun touched() {
    val own = OwnScreens.front ?: return
    if (mode != Mode.CLEAR || curtain || own is PanelActivity) return
    pageOf(own) {
      if (mode != Mode.CLEAR || OwnScreens.front !== own) return@pageOf
      latest = it
      touchedUntil = SystemClock.uptimeMillis() + TOUCHED_MS
      refresh()
      main.postDelayed(refreshing, TOUCHED_MS + 20)
    }
  }

  private var watched: Pair<Activity, ViewTreeObserver.OnPreDrawListener>? = null
  private var askedAt = 0L

  /** A page of the launcher's can turn light or dark while it is in front: the words turn with it, in the same frame. */
  private fun watch(activity: Activity) {
    unwatch()
    val listener = ViewTreeObserver.OnPreDrawListener {
      if (mode == Mode.CLEAR && !curtain) view?.dark = OwnScreens.wantsDark(activity)
      val now = SystemClock.uptimeMillis()
      if (now - askedAt > ASK_MS && OwnScreens.asksForBar(activity)) {
        askedAt = now
        main.post { if (OwnScreens.front === activity) OwnScreens.bars(activity) }
      }
      true
    }
    runCatching {
      activity.window.decorView.viewTreeObserver.addOnPreDrawListener(listener)
      watched = activity to listener
    }
  }

  private fun unwatch() {
    watched?.let { (activity, listener) -> runCatching { activity.window.decorView.viewTreeObserver.removeOnPreDrawListener(listener) } }
    watched = null
  }

  private val refreshing = Runnable { refresh() }
  private var due = false

  /** Once for the many changes that come together. */
  private fun soon() {
    if (due) return
    due = true
    main.postDelayed({
      due = false
      refresh()
    }, 40)
  }

  fun onEvent(event: AccessibilityEvent) {
    if (view == null) return
    when (event.eventType) {
      AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED -> {
        val from = event.packageName?.toString() ?: return
        if (OwnScreens.front != null || from == "com.android.systemui" || from == "android" || from == keyboard()) return soon()
        came(from, event.className?.toString())
      }
      AccessibilityEvent.TYPE_WINDOWS_CHANGED -> {
        soon()
        if (mode == Mode.SOLID) look(300)
      }
      AccessibilityEvent.TYPE_VIEW_CLICKED -> if (mode == Mode.SOLID) {
        activeAt = SystemClock.uptimeMillis()
        look(400, 1000)
      }
      AccessibilityEvent.TYPE_VIEW_SCROLLED -> if (mode == Mode.SOLID) {
        activeAt = SystemClock.uptimeMillis()
        main.removeCallbacks(settled)
        main.postDelayed(settled, SETTLED_MS)
      }
    }
  }

  /** Another app's window came to the front. */
  private fun came(from: String, name: String?) {
    activeAt = SystemClock.uptimeMillis()
    // A menu or a pop-up says the name of its own class; only a screen of the app says that the app is in front.
    val info = name?.let { runCatching { service.packageManager.getActivityInfo(ComponentName(from, it), PackageManager.MATCH_DISABLED_COMPONENTS) }.getOrNull() }
    if (info == null && app != null) {
      refresh()
      return look(120, 450, 1100)
    }
    val another = from != app
    app = from
    if (info != null) screen = name
    if (another) {
      trustUntil = if ("$from/$name" in full) 0L else activeAt + TRUST_MS
      main.removeCallbacks(taking)
    }
    refresh()
    if (another) {
      val known = looks[from]
      if (known != null) dress(known, true) else plain(from, name) { if (app == from && looks[from] == null) dress(it, true) }
    }
    look(120, 450, 1100)
  }

  private fun keyboard() =
    Settings.Secure.getString(service.contentResolver, Settings.Secure.DEFAULT_INPUT_METHOD)?.substringBefore('/')

  private fun locked() = service.getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true

  private fun upright() = service.resources.configuration.orientation != Configuration.ORIENTATION_LANDSCAPE

  private var panel = false

  private fun choose(): Mode {
    if (service.getSystemService(PowerManager::class.java)?.isInteractive == false) return Mode.AWAY
    if (curtain) return Mode.CLEAR
    val now = SystemClock.uptimeMillis()
    var bar = false
    var banner: AccessibilityWindowInfo? = null
    panel = false
    val at = Rect()
    for (w in runCatching { service.windows }.getOrDefault(emptyList())) {
      if (w.type != AccessibilityWindowInfo.TYPE_SYSTEM) continue
      w.getBoundsInScreen(at)
      if (at.isEmpty || at.top >= size.bar) continue
      val held = w.isFocused || w.isActive
      when {
        // Android's panel, the PIN pad, the power menu.
        at.height() > size.tall / 2 -> if (held) panel = true
        at.width() >= size.wide * 0.9 && at.top <= 0 && at.height() <= size.bar * 1.5 -> bar = true
        at.width() > size.wide / 2 && at.bottom > size.bar * 1.4 && !held -> banner = w
      }
    }
    if (bar) barSeen = true
    if (banner != null && covers(banner)) return Mode.AWAY

    val own = OwnScreens.front
    val since = now - OwnScreens.since
    if (own != null && !panel) {
      if (now < touchedUntil) return Mode.SOLID
      // Android's bar takes a moment to slide away.
      if (!bar || since < OWN_MS || listedAnyway) return Mode.CLEAR
      OwnScreens.bars(own)
      if (overOwnSince == 0L) overOwnSince = now
      // One that a swipe brought back is gone again after a few seconds.
      if (now - overOwnSince > LISTED_MS && !OwnScreens.asksForBar(own)) {
        listedAnyway = true
        Log.w(TAG, "Status bar: this phone lists its own bar where it is hidden")
        return Mode.CLEAR
      }
      return Mode.SOLID
    }
    overOwnSince = 0L
    // One own screen is on its way out, and nothing has taken its place yet.
    if (own == null && app == null && !bar && !panel && since < OWN_LATER_MS && !locked()) return Mode.CLEAR
    if (bar || panel || now < trustUntil) {
      if (bar && !panel) full.remove("$app/$screen")
      return Mode.SOLID
    }
    // No bar of Android's: a film or a game over the whole screen.
    if (!barSeen && upright()) return Mode.SOLID
    if (app != null && full.size < 200) full.add("$app/$screen")
    return Mode.AWAY
  }

  private fun refresh() {
    val v = view ?: return
    if (SystemClock.uptimeMillis() < frozenUntil) return
    v.upright = upright()
    val next = choose()
    if (next == Mode.CLEAR) v.dark = !curtain && (OwnScreens.front?.let(OwnScreens::wantsDark) ?: v.dark)
    if (next != mode) {
      Log.i(TAG, "Status bar: ${next.name.lowercase()}${if (next == Mode.SOLID) " over ${app ?: OwnScreens.front?.javaClass?.simpleName ?: "Android"}" else ""}")
      mode = next
      if (next == Mode.SOLID) latest?.let { dress(it, false) }
      v.animate().cancel()
      if (next == Mode.AWAY) {
        v.animate().alpha(0f).setDuration(110).withEndAction { if (mode == Mode.AWAY) v.visibility = View.INVISIBLE }
      } else {
        v.alpha = 1f
        v.visibility = View.VISIBLE
        v.cover(next == Mode.SOLID)
      }
      if (next == Mode.SOLID) look(0, 350)
    }
    again()
  }

  /** When something last happened in the app in front. */
  private var activeAt = 0L

  /** Looked at again as the time for a new app runs out, and now and then for what no event tells of. */
  private fun again() {
    main.removeCallbacks(later)
    val now = SystemClock.uptimeMillis()
    if (now < trustUntil) main.postDelayed(later, trustUntil - now + 20)
    else if (mode == Mode.SOLID) main.postDelayed(later, if (now - activeAt < 60_000) 10_000 else 30_000)
  }

  private val later = Runnable {
    refresh()
    picture()
  }

  // ---- A notification's banner ----

  private var bannerId = -1
  private var bannerCovers = false

  /**
   * Whether Android's banner reaches into the bar's rows, where the bar would hide its top (as on ColorOS). Android's
   * own begins below the bar, though its window is said to begin at the top: then a picture of that window tells.
   */
  private fun covers(banner: AccessibilityWindowInfo): Boolean {
    val at = Rect().also(banner::getBoundsInScreen)
    if (at.top > 0) return at.top < size.bar * 0.7
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return true
    if (banner.id == bannerId) return bannerCovers
    val id = banner.id
    bannerId = id
    bannerCovers = false
    main.postDelayed({
      shoot(id) { rows, error ->
        // Not to be seen: better Android's bar for a moment than a banner with its top cut off.
        val now = rows == null || reached(rows)
        Log.i(TAG, "Status bar: banner ${if (now) "over" else "below"} the bar${if (rows == null) " (no picture, $error)" else ""}")
        if (now != bannerCovers) {
          bannerCovers = now
          refresh()
        }
        // Another banner may use the same window.
        main.postDelayed({ if (bannerId == id) bannerId = -1 }, 3000)
      }
    }, 260)
    return false
  }

  /** Something solid is drawn in the lower rows. */
  private fun reached(rows: Bitmap): Boolean {
    val y = (rows.height * 0.6f).toInt().coerceAtMost(rows.height - 1)
    return (1 until 8).count { Color.alpha(rows.getPixel(rows.width * it / 8, y)) > 120 } >= 3
  }

  // ---- What is seen through the glass over another app ----

  private var lastShot = 0L
  private var shooting = 0L
  private var wantedAgain = false

  private fun dress(look: Look, soft: Boolean) {
    latest = look
    if (mode != Mode.SOLID) return
    val v = view ?: return
    v.ground(StatusStripView.Ground(look.picture, look.colour), soft)
    v.dark = look.light
  }

  private val taking = Runnable { picture() }
  private val settled = Runnable { picture() }

  private fun look(vararg after: Long) = after.forEach { main.postDelayed(taking, it) }

  private fun picture() {
    if (mode != Mode.SOLID || Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return
    val now = SystemClock.uptimeMillis()
    if (now < frozenUntil) return
    // One at a time; one that never came does not block the next for good.
    if (shooting != 0L && now - shooting < 3000) {
      wantedAgain = true
      return
    }
    val wait = SHOT_GAP_MS - (now - lastShot)
    if (wait > 0) {
      main.removeCallbacks(settled)
      main.postDelayed(settled, wait)
      return
    }
    lastShot = now
    shooting = now
    val of = app
    val front = if (panel) null else frontWindow()
    if (front == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return below(of)
    shoot(front) { rows, error ->
      val look = rows?.let(::lookOf)
      when {
        look != null -> took(of, look)
        // A bank's page, say: Android gives no picture of it, so the app's own colour is used.
        error == AccessibilityService.ERROR_TAKE_SCREENSHOT_SECURE_WINDOW && of != null -> {
          done()
          plain(of, screen) { took(of, it) }
        }
        // See-through (a menu over another app): what is just under the bar.
        else -> below(of)
      }
    }
  }

  private fun done() {
    shooting = 0L
    if (!wantedAgain) return
    wantedAgain = false
    picture()
  }

  private fun took(of: String?, look: Look) {
    // Unless the app in front changed while the picture was taken.
    if (of == app && mode == Mode.SOLID) {
      of?.let { looks[it] = look }
      dress(look, true)
    }
    done()
  }

  /** The app window that reaches the top of the screen. */
  private fun frontWindow(): Int? = runCatching {
    val at = Rect()
    service.windows.filter { it.type == AccessibilityWindowInfo.TYPE_APPLICATION }.sortedByDescending { it.layer }.firstOrNull {
      it.getBoundsInScreen(at)
      at.top <= 0 && at.width() >= size.wide * 0.9
    }?.id
  }.getOrNull()

  /** The top rows of one window alone: no bar, and nothing of the launcher's, is in it. [then] on the main thread. */
  private fun shoot(window: Int, then: (Bitmap?, Int) -> Unit) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return then(null, -1)
    runCatching {
      service.takeScreenshotOfWindow(window, worker, Shot(0, size.bar, then))
    }.onFailure { then(null, -1) }
  }

  /** The colours just under the bar, drawn on up behind it. */
  private fun below(of: String?) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return done()
    runCatching {
      service.takeScreenshot(Display.DEFAULT_DISPLAY, worker, Shot(size.bar + 2, size.bar + 8) { rows, _ ->
        val look = rows?.let { lookOf(Bitmap.createScaledBitmap(it, 24, 1, true)) }
        // All black over the lock screen: Android leaves a PIN pad out of pictures.
        if (look == null || (panel && latest != null && look.colour == Color.BLACK)) done() else took(of, look)
      })
    }.onFailure { done() }
  }

  /** The top of one of the launcher's own screens, straight from its window. Nothing for a see-through one. */
  private fun pageOf(activity: Activity, then: (Look) -> Unit) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val window = activity.window ?: return
    val page = window.peekDecorView() ?: return
    if (page.width <= 0 || page.height <= size.bar || size.bar < 2) return
    val rows = Bitmap.createBitmap(half(page.width), size.bar / 2, Bitmap.Config.ARGB_8888)
    val from = Rect(0, 0, page.width, size.bar)
    // Not on the main thread, which is starting an app just then.
    worker.execute {
      runCatching {
        PixelCopy.request(window, from, rows, { result ->
          if (result == PixelCopy.SUCCESS) lookOf(rows)?.let(then)
        }, main)
      }
    }
  }

  private inner class Shot(private val top: Int, private val bottom: Int, private val then: (Bitmap?, Int) -> Unit) : AccessibilityService.TakeScreenshotCallback {
    override fun onSuccess(result: AccessibilityService.ScreenshotResult) {
      val rows = runCatching {
        result.hardwareBuffer.use { buffer ->
          Bitmap.wrapHardwareBuffer(buffer, result.colorSpace)?.let { cut(it, top, bottom) }
        }
      }.getOrNull()
      main.post { then(rows, 0) }
    }

    override fun onFailure(error: Int) {
      main.post { then(null, error) }
    }
  }

  /** Half as wide, and a multiple of 64: some graphics chips draw only part of other widths. */
  private fun half(wide: Int) = (wide / 2 + 63) / 64 * 64

  /** The rows from [top] to [bottom] at half size. The graphics chip cuts them out: the whole screen is never copied. */
  private fun cut(whole: Bitmap, top: Int, bottom: Int): Bitmap? {
    val end = bottom.coerceAtMost(whole.height)
    if (end <= top) return null
    val w = half(whole.width)
    val h = ((end - top) / 2).coerceAtLeast(1)
    val small = runCatching {
      val drawing = Picture()
      drawing.beginRecording(w, h).drawBitmap(whole, Rect(0, top, whole.width, end), Rect(0, 0, w, h), Paint(Paint.FILTER_BITMAP_FLAG))
      drawing.endRecording()
      Bitmap.createBitmap(drawing, w, h, Bitmap.Config.HARDWARE).copy(Bitmap.Config.ARGB_8888, false)
    }.getOrNull()
    if (small != null) return small
    val copy = whole.copy(Bitmap.Config.ARGB_8888, false) ?: return null
    return Bitmap.createScaledBitmap(Bitmap.createBitmap(copy, 0, top, copy.width, end - top), w, h, true)
  }

  /** These rows as something for the bar to lie on; null when they are see-through. */
  private fun lookOf(rows: Bitmap): Look? {
    var r = 0
    var g = 0
    var b = 0
    var count = 0
    for (part in 0 until 24) {
      val x = (part + 0.5f) / 24
      // The black pill is in the middle.
      if (x > 0.34f && x < 0.66f) continue
      val c = rows.getPixel((rows.width * x).toInt().coerceIn(0, rows.width - 1), rows.height / 2)
      if (Color.alpha(c) < 250) return null
      r += Color.red(c)
      g += Color.green(c)
      b += Color.blue(c)
      count++
    }
    val colour = Color.rgb(r / count, g / count, b / count)
    return Look(rows, colour, light(colour))
  }

  /** Under the panels' dark blue (rgba(10,18,34,0.65) in Panel.tsx). */
  private fun dimmed(c: Int): Int {
    fun part(of: Int, with: Int) = (of * 0.35f + with * 0.65f).toInt()
    return Color.rgb(part(Color.red(c), 10), part(Color.green(c), 18), part(Color.blue(c), 34))
  }

  private fun light(c: Int) = (Color.red(c) * 299 + Color.green(c) * 587 + Color.blue(c) * 114) / 1000 > LIGHT

  /**
   * The colour an app gives its own top in its theme, where there is no picture of it yet or never will be. Nothing for
   * a see-through screen, such as a question over another app.
   */
  private fun plain(name: String, screen: String?, then: (Look) -> Unit) = worker.execute {
    val colour = runCatching {
      val pm = service.packageManager
      val info = pm.getApplicationInfo(name, 0)
      val theme = screen?.let { runCatching { pm.getActivityInfo(ComponentName(name, it), 0).themeResource }.getOrNull() }?.takeIf { it != 0 } ?: info.theme
      val its = service.createPackageContext(name, 0)
      its.setTheme(theme)
      // In the order of their numbers, as Android wants them.
      val found = its.obtainStyledAttributes(
        intArrayOf(
          android.R.attr.colorBackground, android.R.attr.windowBackground, android.R.attr.windowIsFloating,
          android.R.attr.windowIsTranslucent, android.R.attr.statusBarColor,
        ),
      )
      fun colour(i: Int) = found.peekValue(i)?.takeIf { it.type in TypedValue.TYPE_FIRST_COLOR_INT..TypedValue.TYPE_LAST_COLOR_INT }?.data?.takeIf { Color.alpha(it) == 255 }
      // Since Android 15 an app draws up to the top itself, and that colour is no longer used.
      val old = Build.VERSION.SDK_INT < 35 || info.targetSdkVersion < 35
      val top = if (found.getBoolean(2, false) || found.getBoolean(3, false)) null else (if (old) colour(4) else null) ?: colour(1) ?: colour(0)
      found.recycle()
      top
    }.getOrNull() ?: return@execute
    main.post { then(Look(null, colour, light(colour))) }
  }

  // ---- The screen ----

  private fun measure(): Size {
    val all = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) windows.maximumWindowMetrics.bounds
    else service.resources.displayMetrics.let { Rect(0, 0, it.widthPixels, it.heightPixels) }
    return Size(all.width(), all.height(), heightOf(service))
  }

  /** The camera's hole near the middle of the top edge, if the phone has one there. */
  private fun camera(): RectF? = runCatching {
    val cut = when {
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.R -> windows.maximumWindowMetrics.windowInsets.displayCutout
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q -> @Suppress("DEPRECATION") windows.defaultDisplay.cutout
      else -> null
    }
    cut?.boundingRects
      ?.firstOrNull { it.top < size.bar / 2 && it.width() < size.wide * 0.35f && abs(it.exactCenterX() - size.wide / 2f) < size.wide * 0.15f }
      ?.let { RectF(it) }
  }.getOrNull()

  companion object {
    const val SETTING = "statusBar"
    private const val TAG = "PhoneThemes"
    /** Lighter than this: black words. */
    private const val LIGHT = 150
    private const val TRUST_MS = 900L
    private const val OWN_MS = 650L
    private const val OWN_LEAVES_MS = 60L
    private const val OWN_LATER_MS = 1500L
    private const val LISTED_MS = 8000L
    private const val TOUCHED_MS = 700L
    private const val FROZEN_MS = 9000L
    private const val ASK_MS = 250L
    private const val SETTLED_MS = 160L
    /** Android takes no more than three pictures a second. */
    private const val SHOT_GAP_MS = 350L
    /** Never shut down: a picture asked for earlier may still arrive on it. */
    private val worker by lazy { Executors.newSingleThreadExecutor() }

    /** How tall Android's status bar is, in pixels. */
    fun heightOf(context: Context): Int {
      val id = context.resources.getIdentifier("status_bar_height", "dimen", "android")
      val named = if (id > 0) context.resources.getDimensionPixelSize(id) else 0
      val real = if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) 0 else runCatching {
        context.getSystemService(WindowManager::class.java).maximumWindowMetrics.windowInsets
          .getInsetsIgnoringVisibility(WindowInsets.Type.statusBars()).top
      }.getOrDefault(0)
      return maxOf(named, real, (24 * context.resources.displayMetrics.density).toInt())
    }
  }
}
