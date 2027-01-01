package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.app.Activity
import android.app.KeyguardManager
import android.app.NotificationManager
import android.content.ComponentName
import android.content.Context
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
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
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.PixelCopy
import android.view.View
import android.view.ViewTreeObserver
import android.view.WindowInsets
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityWindowInfo
import android.view.inspector.WindowInspector
import androidx.annotation.RequiresApi
import java.lang.ref.WeakReference
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.sqrt

/**
 * The launcher's status bar in place of Android's, over every screen. Android lets no app restyle its bar, so this lies
 * on top of it. The launcher's own screens put Android's bar away ([OwnScreens]) and are seen through this one, once it
 * is surely gone; everywhere else the bar carries a picture of the top of what is behind it, so that it is clear glass
 * there too and there are never two bars. Only those few rows are kept, in memory, until the next picture. It takes no
 * touches; what is touched of the pill round the camera ([Island]) has a window of its own. Where an app fills the
 * screen and hides Android's bar (a film, a game), this one goes too. Switched off with the "statusBar" setting.
 */
internal class StatusStrip(private val service: AccessibilityService) : Island.Home, Running.Told {
  private enum class Mode { AWAY, CLEAR, SOLID }

  /** What the bar lies on: the top of a page, whether that is light, and how many of the picture's rows are the bar's. */
  private class Look(val picture: Bitmap?, val colour: Int, val light: Boolean, val rows: Int = picture?.height ?: 0) {
    /** Without what lies below the bar, to be kept. */
    fun short() = if (picture == null || rows >= picture.height) this else Look(Bitmap.createBitmap(picture, 0, 0, picture.width, rows), colour, light)
  }

  private val main = Handler(Looper.getMainLooper())
  private val windows = service.getSystemService(WindowManager::class.java)
  private val prefs = service.getSharedPreferences("launcher_kit", Context.MODE_PRIVATE)
  private val density = service.resources.displayMetrics.density
  private val readings = StatusReadings(service) {
    view?.now = it
    room.told(it)
  }
  /** What stands in the bar's free room by itself. */
  private val room = BarRoom(service) { view?.useful = it }
  private val island = Island(service, this)
  private val running = Running(service, this)
  private var look = BarLook()
  private var started = false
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
  /** This phone does take the bar off the list where it is hidden: while it is listed it is really there, however long. */
  private var unlists = false
  private var overOwnSince = 0L
  /** Screens seen to hide Android's bar: the next time, this one does not come up over them first. */
  private val full = HashSet<String>()

  /** The last look of each app, so that it is right at once the next time. */
  private val looks = object : LinkedHashMap<String, Look>(16, 0.75f, true) {
    override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Look>?) = size > 24
  }
  private var latest: Look? = null
  /** How the top of each of the launcher's own screens looked last: there at once as it comes back. */
  private val tops = HashMap<String, Look>()
  /** The look of what one of the launcher's centres lies over. */
  private var under: Look? = null

  /** Drawn over everything. Only then do the launcher's own screens put Android's bar away. */
  val working: Boolean get() = view != null

  private fun wanted() = started && prefs.getString("setting:$SETTING", "on") != "off"

  private val changed = SharedPreferences.OnSharedPreferenceChangeListener { _, key ->
    if (key == "setting:$SETTING") main.post { restart() }
    // The strips at the top edge come and go with it, and what lies on top is touched first.
    if (key == "setting:${TopSwipe.SETTING}") main.postDelayed({ touchable(true) }, 100)
    if (key == "setting:pillHidden") running.read()
    if (key == "setting:${BarLook.SETTING}") main.post(::looks)
  }

  /** The person's own choices, as they are now. */
  private fun looks() {
    val next = BarLook.read(prefs)
    if (next == look) return
    look = next
    island.look = next
    running.look = next
    room.look = next
    running.read()
    view?.look = next
    view?.middle = middle(view?.hole)
    posed()
    refresh()
  }

  fun start() {
    started = true
    looks()
    island.settle()
    prefs.registerOnSharedPreferenceChangeListener(changed)
    OwnScreens.strip = this
    OwnScreens.install(service)
    restart()
  }

  fun stop() {
    started = false
    prefs.unregisterOnSharedPreferenceChangeListener(changed)
    main.removeCallbacksAndMessages(null)
    due = false
    paging = 0L
    unwatch()
    lookBehind(null)
    remove()
    readings.stop()
    room.stop()
    running.stop()
    OwnScreens.front?.let(OwnScreens::bars)
    if (OwnScreens.strip === this) OwnScreens.strip = null
  }

  /** Switched on or off, or the screen has another size. */
  private fun restart() {
    remove()
    size = measure()
    if (wanted()) {
      room.start()
      readings.start()
      running.start()
      add()
    } else {
      readings.stop()
      room.stop()
      running.stop()
    }
    unwatch()
    OwnScreens.front?.let {
      OwnScreens.bars(it)
      if (working) {
        keep(OWN_MS)
        watch(it)
        // Begun again under an open centre: what is behind that is not known any more, and Android's bar is not to be seen.
        if (it is PanelActivity) {
          if (latest == null) latest = Look(null, Color.rgb(28, 26, 32), false)
          lookBehind(OwnScreens.behind)
        }
      }
    }
    refresh()
  }

  /** Its windows went with a connection that is no more. */
  fun anew() = restart()

  /** The phone's settings changed: the bar is made again only if the screen turned or has another size. */
  fun configured() {
    if (measure() != size) restart() else {
      refresh()
      touchable(true)
    }
  }

  fun screen(awake: Boolean) {
    if (awake) {
      trustUntil = SystemClock.uptimeMillis() + TRUST_MS
      if (OwnScreens.front != null) keep(OWN_MS)
      readings.read()
      running.read()
    }
    room.awake(awake)
    view?.awake = awake
    refresh()
  }

  /** The pill tells and opens things again. */
  fun unlocked() = refresh()

  // ---- The window ----

  private fun params(wide: Int, tall: Int, flags: Int): WindowManager.LayoutParams {
    val params = WindowManager.LayoutParams(
      wide, tall, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      flags or WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
        WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
      PixelFormat.TRANSLUCENT,
    )
    params.gravity = Gravity.TOP or Gravity.START
    params.windowAnimations = 0
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      params.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
      // Android's bar would push the window down below itself.
      params.fitInsetsTypes = 0
    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      params.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
    }
    return params
  }

  /** As far down as the pill reaches, and no further. */
  private fun reach(large: Boolean = island.large): Int {
    val foot = ceil((view?.middle ?: middle(camera())) + (PILL_HALF + PILL_EDGE + 2) * barUnit(size.bar, density)).toInt()
    if (island.whole) return size.tall
    return maxOf(size.bar, foot, if (large) size.bar / 2 + (LARGE_DP * density).toInt() else 0)
  }

  private fun add(): StatusStripView? {
    val made = StatusStripView(service, island)
    made.bar = size.bar
    made.tall = size.tall
    made.now = readings.now
    made.useful = room.list
    made.look = look
    made.many = many
    made.apps = icons
    made.hole = camera()
    made.middle = middle(made.hole)
    made.upright = upright()
    made.visibility = View.INVISIBLE
    val params = params(
      WindowManager.LayoutParams.MATCH_PARENT, reach(),
      WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
    )
    params.title = "PhoneThemesStatusBar"
    return runCatching {
      windows.addView(made, params)
      view = made
      ExtraDim.over()
      made
    }.onFailure { Log.w(TAG, "Status bar: couldn't be shown (${it.javaClass.simpleName})") }.getOrNull()
  }

  private fun remove() {
    (leaving + listOfNotNull(view, pad)).forEach { runCatching { windows.removeViewImmediate(it) } }
    leaving.clear()
    pad = null
    view = null
    mode = Mode.AWAY
  }

  /** Lies on top again: of windows like this one, the last to come is the highest. The two are up together for a moment. */
  private fun raise(drawn: (() -> Unit)? = null) {
    // The charging clock fills the screen.
    if (StandBy.on) return
    val old = view ?: return
    val made = add() ?: return
    made.like(old)
    if (drawn != null && Build.VERSION.SDK_INT >= 29) made.viewTreeObserver.registerFrameCommitCallback { main.post(drawn) }
    leaving.add(old)
    main.postDelayed({ if (leaving.remove(old)) runCatching { windows.removeViewImmediate(old) } }, 120)
  }

  // ---- The pill ----

  /** Everything that runs, and the icons of the apps with a notification. */
  private var all: List<Act> = emptyList()
  private var icons: List<Pic> = emptyList()
  private var many = 0
  private var pad: Pad? = null

  /** The calls of the launcher's own phone app stand in the bar: no other pill for them is needed. */
  val takesCalls: Boolean
    get() = working && running.sees(RecentsOverride.DIALER) &&
      service.getSystemService(NotificationManager::class.java)?.areNotificationsEnabled() != false

  override fun running(acts: List<Act>, quiet: Boolean) {
    val before = all
    all = acts
    if (acts.none { it.call }) CallFlight.none()
    show(quiet)
    if (!quiet) begun(before)
  }

  /** A call or an alarm whose own app is in front fills the screen there already. */
  private fun show(quiet: Boolean) {
    island.set(all.filter { !((it.call || it.alarm) && it.app == Copies.inFront(app) && it.id != goesIn) }, quiet)
    touchable()
  }

  // ---- Any app into the pill, and out of it (AppFlight) ----

  /** What the app in front goes into just now, though it is still in front. */
  private var goesIn: String? = null
  private val gone = Runnable { goesIn = null; show(true) }

  /** What runs in this app and would stand in the pill as it is left; null: it goes as every other one. */
  fun carries(name: String): Act? {
    if (!moves || island.shy) return null
    val a = all.filter { AppFlight.belongs(it, name) }.maxWithOrNull(compareBy<Act> { it.call }.thenBy { it.since }) ?: return null
    // A call, or what rings, keeps its place in the pill.
    return a.takeIf { all.none { o -> o.id != a.id && (o.call && !a.call || o.alarm) } }
  }

  /**
   * The app's card, held by recent apps, is the pill's from now on. [a]: what it goes into; nothing for the call screen, whose call
   * comes by itself. [place]: where it is. [drawn], once the pill shows it there. False: it can't be.
   */
  fun takes(a: Act?, page: Island.Page, place: RectF, behind: Bitmap, drawn: () -> Unit): Boolean {
    if (!moves || island.shy) return false
    if (a != null) {
      goesIn = a.id
      main.removeCallbacks(gone)
      main.postDelayed(gone, 1600)
      show(true)
    }
    return lays({ island.holds(page, behind, true, 1f, place, a?.id) }, drawn)
  }

  /** A timer that a tap in its own app has just begun: the app goes into the pill by itself (the owner, 31 Dec: "on click that timer should show on the pill"). */
  private fun begun(before: List<Act>) {
    val name = Copies.inFront(app) ?: return
    if (OwnScreens.front != null || !ClockWatch.tapped(name)) return
    val a = all.firstOrNull { it.kind == "timers" && it.down && it.clock != 0L && AppFlight.belongs(it, name) } ?: return
    if (before.none { it.id == a.id }) RecentApps.tucks(name)
  }

  override fun waiting(icons: List<Pic>, many: Int) {
    this.icons = icons
    this.many = many
    view?.apps = icons
    view?.many = many
  }

  override fun wake() {
    view?.postInvalidateOnAnimation()
  }

  override fun posed() {
    val v = view ?: return
    val p = v.layoutParams as? WindowManager.LayoutParams ?: return
    if (p.height != reach()) {
      p.height = reach()
      runCatching { windows.updateViewLayout(v, p) }
    }
    touchable()
  }

  override fun felt() {
    view?.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
  }

  // ---- The call screen in the pill (CallFlight) ----

  /** The pill is there to be seen, and may move. */
  val flies: Boolean get() = moves && !curtain
  private val moves: Boolean
    get() = view != null && mode != Mode.AWAY && !StandBy.on && upright() && lit() && !locked() &&
      SystemClock.uptimeMillis() >= frozenUntil && Build.VERSION.SDK_INT >= 26 && ValueAnimator.areAnimatorsEnabled()
  val backed: Boolean get() = island.backed
  /** What was tapped comes out of the pill just now: no movement of the phone's own is wanted. */
  val grown: Boolean get() = island.growing

  /** Laid over the screen; [drawn] once it is seen there. */
  fun holds(page: Island.Page, behind: Bitmap?, dark: Boolean, part: Float, drawn: () -> Unit): Boolean {
    if (!flies || island.shy) return false
    return lays({ island.holds(page, behind, dark, part) }, drawn)
  }

  private fun lays(what: () -> Unit, drawn: () -> Unit): Boolean {
    val v = view ?: return false
    what()
    var done = false
    val once = {
      if (!done) {
        done = true
        drawn()
      }
    }
    // The window has to be as tall as the screen first: before that, part of the page would be seen to go.
    fun look() {
      if (Build.VERSION.SDK_INT < 29 || done || !v.isAttachedToWindow) return
      v.viewTreeObserver.registerFrameCommitCallback { main.post { if (v.height >= size.tall) once() else look() } }
      v.invalidate()
    }
    look()
    main.postDelayed(once, 150)
    v.invalidate()
    return true
  }

  fun pulls(up: Float) = island.pulls(up)
  fun stays() = island.stays()
  fun lands() = island.lands()
  fun bares() = island.bares()
  fun clears() = island.clears()
  /** The page in it as it is now. */
  fun wears(page: Island.Page) = island.wears(page)
  /** The pill has the call screen only as far as this may go on: animations are on, nothing is locked. */
  val may: Boolean get() = moves && !island.shy

  override fun grows(a: Act, same: Boolean, then: () -> Unit): Boolean {
    if (!flies || island.shy) return false
    if (!CallFlight.opens(a)) {
      if (!same || !AppFlight.opens(a, if (OwnScreens.front == null) Copies.inFront(app) else null)) return false
      island.grows(a, AppFlight.pageOf(a)) {
        then()
        AppFlight.awaited(a.app)
      }
      return true
    }
    island.grows(a, CallFlight.pageOf(a, same)) {
      then()
      CallFlight.awaited(same && a.rings)
    }
    return true
  }

  /** What runs is read again, as something about it has changed that no notification tells. */
  fun reread() = running.read()

  /** The card goes: something else takes the screen. */
  fun fold() = island.close()

  @SuppressLint("ViewConstructor")
  private inner class Pad : View(service) {
    override fun onTouchEvent(e: MotionEvent): Boolean {
      // What this may open is no list of recent apps.
      RecentApps.noteTouch()
      if (e.actionMasked == MotionEvent.ACTION_UP) performClick()
      island.touch(e)
      return true
    }

    /** From a screen reader: it opens or closes. */
    override fun performAccessibilityAction(action: Int, arguments: android.os.Bundle?): Boolean {
      if (action != android.view.accessibility.AccessibilityNodeInfo.ACTION_CLICK) return super.performAccessibilityAction(action, arguments)
      if (island.opened) island.close() else island.open()
      return true
    }
  }

  /**
   * Where the pill is touched: the whole screen while a card is open (a tap beside it closes it), and nothing else. Round
   * the small pill the strips of [TopSwipe] tell of the taps; without them it has its own window then too. [anew]: put on
   * top of what has come since.
   */
  private fun touchable(anew: Boolean = false) {
    val strips = prefs.getString("setting:${TopSwipe.SETTING}", "on") != "off"
    val v = view
    // On the lock screen only a call can be touched: that leads back to it.
    val here = if (island.shy) v?.upright == true && island.calls else island.opened || island.growing || (!strips && !island.whole)
    val on = v != null && mode != Mode.AWAY && !island.empty && here
    if (!on || anew) {
      pad?.let { runCatching { windows.removeViewImmediate(it) } }
      pad = null
      if (!on) return
    }
    val area = island.area()
    val p = pad?.layoutParams as? WindowManager.LayoutParams ?: params(0, 0, WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL).also { it.title = "PhoneThemesPill" }
    val at = Rect()
    if (area == null) at.set(0, 0, WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT)
    else at.set(area.left.toInt(), 0, area.width().toInt(), area.bottom.toInt())
    val same = p.x == at.left && p.y == 0 && p.width == at.right && p.height == at.bottom
    p.x = at.left
    p.y = 0
    p.width = at.right
    p.height = at.bottom
    runCatching {
      val there = pad ?: Pad().also {
        windows.addView(it, p)
        pad = it
      }
      there.contentDescription = island.says()
      if (!same) windows.updateViewLayout(there, p)
    }.onFailure { Log.w(TAG, "Pill: can't be touched (${it.javaClass.simpleName})") }
  }

  // From the strips at the top edge, which lie over the small pill.

  /** Whether a finger came down on it. */
  fun press(x: Float, y: Float): Boolean {
    if (view == null || mode == Mode.AWAY || !island.covers(x, y)) return false
    island.held(true, x)
    return true
  }

  fun release() = island.held(false)

  fun tap(x: Float) = island.tap(x)

  /** Whether a finger came down on the icons of the apps with a notification, or just beside them. */
  fun onIcons(x: Float): Boolean {
    val v = view ?: return false
    if (mode == Mode.AWAY || v.iconsEnd <= v.iconsFrom) return false
    return x >= v.iconsFrom - 7 * density && x <= v.iconsEnd + 5 * density
  }

  /** What a finger came down on in the bar's free room, or null. */
  fun onUseful(x: Float): String? {
    val v = view ?: return null
    if (mode == Mode.AWAY || v.usefulEnd <= v.usefulFrom) return null
    return v.usefulKind.takeIf { x >= v.usefulFrom - 6 * density && x <= v.usefulEnd + 5 * density }
  }

  fun openUseful(kind: String) {
    felt()
    fold()
    room.open(kind)
  }

  fun missedSeen() {
    main.post { room.missedSeen() }
  }

  /** Android's own panel, its PIN pad or its power menu lies over the app. */
  val covered: Boolean get() = panel
  /** The other app in front, as far as it is known. */
  val inFront: String? get() = app

  /**
   * The app in front, whole and as sharp as it is, for the moment a finger pushes it up into recent apps. [then] on the main
   * thread, with no picture where Android gives none, or where the phone's own list of recent apps would be on it: it was quicker.
   * Two halves of a screen, what is see-through ([all]), and older phones: the screen as it is, with everything on it.
   */
  fun whole(then: (Bitmap?) -> Unit, tries: Int = 0, all: Boolean = false) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return then(null)
    // A busy phone takes its time to tell which windows there are: a finger waits on the main thread.
    if (Looper.myLooper() === Looper.getMainLooper()) return asker.execute { whole(then, tries, all) }
    val at = Rect()
    val window = if (all || Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) null else runCatching {
      service.windows.filter { it.type == AccessibilityWindowInfo.TYPE_APPLICATION }.sortedByDescending { it.layer }.firstOrNull {
        it.getBoundsInScreen(at)
        at.top <= 0 && at.width() >= size.wide * 0.9 && at.height() >= size.tall * 0.9
      }
    }.getOrNull()
    // One window's own picture has nothing over it.
    val alone = window != null
    val shot = object : AccessibilityService.TakeScreenshotCallback {
      override fun onSuccess(result: AccessibilityService.ScreenshotResult) {
        val picture = runCatching { result.hardwareBuffer.use { Bitmap.wrapHardwareBuffer(it, result.colorSpace) } }.getOrNull()?.let { if (alone) it else ExtraDim.clear(it) }
        val late = runCatching { RecentApps.isPhonesPage(service, window ?: service.windows.filter { it.type == AccessibilityWindowInfo.TYPE_APPLICATION }.maxByOrNull { it.layer }) }.getOrDefault(false)
        main.post { then(picture.takeUnless { late }) }
      }

      override fun onFailure(error: Int) {
        // Asked twice within a third of a second, as the bar has just looked too.
        if (error == AccessibilityService.ERROR_TAKE_SCREENSHOT_INTERVAL_TIME_SHORT && tries < 3) main.postDelayed({ whole(then, tries + 1, all) }, 90)
        else main.post { then(null) }
      }
    }
    runCatching {
      if (window != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) service.takeScreenshotOfWindow(window.id, worker, shot)
      else service.takeScreenshot(Display.DEFAULT_DISPLAY, worker, shot)
    }.onFailure { main.post { then(null) } }
  }

  /** A camera is in front: there the volume keys take the picture. */
  val camera: Boolean get() = app?.contains("camera", true) == true

  // ---- Sheets of the launcher's own that lie over everything ----

  private var curtain = false
  private var frozenUntil = 0L

  /** A plain sheet hides the change to recent apps: the bar goes on above it. [drawn]: from now on it is seen there. */
  fun curtain(up: Boolean, drawn: (() -> Unit)? = null) {
    if (curtain == up) return
    curtain = up
    if (up) {
      island.close()
      raise(drawn)
    }
    refresh()
  }

  /** Until then an app that the launcher opens counts as being in front, though Android has not said so yet. */
  private var landsUntil = 0L

  /**
   * The launcher opens this app, and what it showed last fills the screen already: from now on the bar is that of the app,
   * however long the app itself takes.
   */
  fun lands(id: String, screen: String?) {
    Copies.lands(service, id)
    val name = Copies.packageOf(id)
    curtain = false
    // Its own colour from the first moment, also when it was in front before the list: not the last one that was seen.
    (OwnApps.screen(name)?.let(tops::get) ?: looks[name])?.let { if (mode == Mode.SOLID) dress(it, true) else latest = it }
    landsUntil = SystemClock.uptimeMillis() + LANDS_MS
    main.postDelayed(refreshing, LANDS_MS + 20)
    val own = OwnApps.screen(name) ?: return came(name, screen)
    app = null
    refresh()
    tops[own]?.let { dress(it, true) }
  }

  /** This app is in front, and was pictured since it came there: it still looks like that, or nearly. */
  fun knows(name: String) = name == Copies.known(app) && cameAt > 0L && AppPictures.at(name) >= cameAt

  /** The other copy of the app in front has come in place of it: for the bar the same, but what it showed is no longer there. */
  fun copied() {
    cameAt = SystemClock.uptimeMillis()
    activeAt = cameAt
    look(120, 450, 1100)
  }

  /** As far down as the bar and the small pill reach, in dp. */
  val depth: Float get() = reach(large = false) / density
  /** It lies over the list of recent apps, or over what came before that. */
  val lifted get() = curtain

  /** How this app looks at its top, when it was seen before. */
  fun colourOf(name: String): Int? = if (OwnApps.isOne(name)) tops[OwnApps.screen(name)]?.colour else looks[Copies.packageOf(name)]?.colour

  /** It did not come after all. */
  fun landsNot() {
    landsUntil = 0L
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

  // ---- The launcher's own screens ----

  /** Until then Android's bar may still be seen on the launcher's own screen in front: this one is not see-through yet. */
  private var coveredUntil = 0L
  /**
   * The screen in front has not been given the say over Android's bar yet, and that only goes when it is. On a busy phone
   * this takes longer than any fixed time.
   */
  private var undecided = false

  private fun keep(time: Long) {
    // The phone's own animations may be set to be slower.
    val scale = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) ValueAnimator.getDurationScale().coerceIn(1f, 10f) else 1f
    val until = SystemClock.uptimeMillis() + (time * scale).toLong()
    if (until <= coveredUntil) return
    coveredUntil = until
    main.removeCallbacks(uncover)
    main.postAtTime(uncover, until + 10)
  }

  private val uncover = Runnable { refresh() }

  /** One of the launcher's own screens came to the front. */
  fun ownCame(activity: Activity) {
    if (activity.javaClass.simpleName == "MainActivity") ClockWatch.came(null)
    // Turned to the other centre: what it lies over is the same.
    val turned = staying != null && under != null
    landsUntil = 0L
    staying = null
    passing = null
    app = null
    screen = null
    overOwnSince = 0L
    island.close()
    // Nothing was drawn under the words: there is nothing to come from.
    if (mode != Mode.SOLID) latest = null
    if (activity is PanelActivity) {
      // At once, or Android's bar would be seen through this one until there is a picture of what is behind.
      if (latest == null) latest = ahead?.takeIf { SystemClock.uptimeMillis() - aheadAt < AHEAD_MS }
      // Over a film it is still being taken: black until then, as most films are at the edge.
      unseen = latest == null
      if (unseen) latest = BLACK
      if (!turned) under = latest
      frost(activity)
      lookBehind(OwnScreens.behind)
      tinted?.let { (centre, part) -> if (centre.get() === activity && part > 0) veil(part, 140, false) }
    } else {
      under = null
      dressed = null
      behind = null
      // As its top looked last, until there is a picture: never the colour of the app before it. That goes for a bar that
      // was away over a film, or clear over another own screen, too.
      val top = if (activity.javaClass.simpleName == "InCallActivity" && !CallFlight.comesBack) CALL else tops[activity.javaClass.simpleName]
      top.let { if (mode != Mode.SOLID) latest = it else if (it != null) dress(it, true) }
    }
    if (!working) return
    OwnApps.of(activity)?.let(room::front)
    watch(activity)
    undecided = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && activity !is PanelActivity
    keep(OWN_MS)
    // It may have had the say all along (a question of Android's lay over it), and is not told again then.
    if (undecided) main.postDelayed({
      if (undecided && OwnScreens.front === activity) {
        undecided = false
        refresh()
      }
    }, DECIDED_MS)
    show(true)
    refresh()
    page()
    // React Native shows Android's bar once as it starts, and a pop-up can bring it back.
    longArrayOf(300, 700, 1600).forEach { main.postDelayed(refreshing, it) }
  }

  /** The app the launcher opens just now, and when it was asked to. */
  @Volatile private var opening: Pair<String, Long>? = null

  /**
   * The launcher opens this app: the bar looks as it did when that was last in front, as its window reaches the top. Android
   * tells of the app only once it has drawn its own page.
   */
  fun opens(name: String) {
    opening = name to SystemClock.uptimeMillis()
  }

  private fun arrives() {
    val name = opening?.takeIf { SystemClock.uptimeMillis() - it.second < OPENS_MS }?.first
    opening = null
    val known = name?.let { looks[it] } ?: return
    // Over a centre the bar stays as it is until the app is really there.
    main.postDelayed({ if (staying == null && OwnScreens.front == null && (app == null || app == name)) dress(known, true) }, ARRIVES_MS)
  }

  /** It went, to another of the launcher's or to another app: what follows says which. */
  fun ownLeft(activity: Activity) {
    unwatch()
    lookBehind(null)
    val told = early?.takeIf { SystemClock.uptimeMillis() - it.at < EARLY_MS }
    early = null
    if (!working) return
    if (activity is PanelActivity) {
      passing = activity to (runCatching { activity.window.decorView.createAccessibilityNodeInfo()?.windowId }.getOrNull() ?: -1)
      main.postDelayed({ if (passing?.first === activity) gone(activity) }, STAYS_MS)
      if (activity.isFinishing) bared() else staying = activity
    } else pageOf(activity, true, 1) { look ->
      // How its top looked: under a centre that opens over it, or for the moment before the next app has drawn its own.
      val front = OwnScreens.front
      look?.let { tops[activity.javaClass.simpleName] = it.short() }
      when {
        look == null -> {}
        front is PanelActivity -> {
          under = look
          frost(front)
        }
        front == null && (app == null || latest == null) -> dress(look, false)
      }
    }
    main.postDelayed(refreshing, OWN_LEAVES_MS)
    arrives()
    // A busy phone tells of the app long after its page is there: looked for until then. Its word (`came`) ends this.
    look(450, 1000, 1800, 3000, 5000)
    // Once it is known that none of the launcher's own took its place.
    told?.let { main.post { if (OwnScreens.front == null && app == null) came(it.from, it.name) } }
  }

  /**
   * A centre from which something was opened: it is seen until that has drawn its own page, and until then the bar stays as
   * it is over it.
   */
  private var staying: Activity? = null

  /**
   * A centre that was left, with the number of its window: it lies over the app that comes for some moments more. A picture
   * of the screen would show that app under the centre's tint, and the bar would keep that colour for it.
   */
  private var passing: Pair<Activity, Int>? = null

  /** This one is not seen any more. */
  fun gone(activity: Activity) {
    if (passing?.first === activity) passing = null
    if (staying !== activity) return
    staying = null
    bared()
  }

  /** What a centre lay over is there again. */
  private fun bared() {
    veil(0f, 140, true)
    under?.let { dress(it, true) }
    under = null
    // Or something else is, which no event may tell of.
    look(300, 900)
  }

  /** An app's window that Android told of while the launcher's own screen was still said to be in front. */
  private class Early(val from: String, val name: String?, val at: Long)
  private var early: Early? = null

  /**
   * Android says who decides about its bar. Where this screen does ([has]), the bar slides away just now; where it no
   * longer does though it is in front, a swipe has brought the bar back for some seconds.
   */
  fun decides(activity: Activity, has: Boolean) {
    if (OwnScreens.front !== activity || activity is PanelActivity) return
    if (has) {
      undecided = false
      keep(GOES_MS)
    } else if (activity.hasWindowFocus()) keep(BACK_MS) else return
    refresh()
    page()
  }

  /** A finger goes down from the top edge: Android may bring its own bar back for a few seconds. */
  fun pulled() {
    val own = OwnScreens.front ?: return
    if (own is PanelActivity || curtain || !working) return
    keep(BACK_MS)
    refresh()
    page()
  }

  private var fingerY = -1f
  /** The top of the launcher's own screen as a finger last came down on it: a centre that the finger opens lies over that. */
  private var ahead: Look? = null
  private var aheadAt = 0L
  /** The centre in front has come before there was a picture of what it lies over. */
  private var unseen = false

  /**
   * A finger comes down at the upper edge while this bar is away, over a film or a game. A centre that it opens lies over that,
   * and with the same swipe Android's own bar comes back over it: so the film's top is looked at now, while neither is there.
   */
  fun touched() {
    if (mode != Mode.AWAY || OwnScreens.front != null || Build.VERSION.SDK_INT < Build.VERSION_CODES.R || locked()) return
    val of = app
    ahead = null
    val tall = size.bar + (BELOW_DP * density).toInt()
    worker.execute {
      val window = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) frontWindow() else null
      val shot = Shot(0, tall, null, window == null) { rows, _ ->
        val look = rows?.let { lookOf(it, size.bar / 2) } ?: return@Shot
        ahead = look
        aheadAt = SystemClock.uptimeMillis()
        of?.let { looks[it] = look.short() }
        val centre = OwnScreens.front as? PanelActivity
        if (centre == null || !unseen) return@Shot
        unseen = false
        under = look
        frost(centre)
      }
      runCatching {
        if (window != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) service.takeScreenshotOfWindow(window, worker, shot)
        else service.takeScreenshot(Display.DEFAULT_DISPLAY, worker, shot)
      }
    }
  }

  /** Where a finger goes on the launcher's own screen in front; it only looks. */
  fun finger(e: MotionEvent) {
    when (e.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        fingerY = if (e.rawY < size.bar * 1.3f) e.rawY else -1f
        val own = OwnScreens.front
        if (own != null && own !is PanelActivity && mode == Mode.CLEAR && !locked()) pageOf(own, true, 2) {
          ahead = it
          aheadAt = SystemClock.uptimeMillis()
        }
      }
      MotionEvent.ACTION_MOVE -> if (fingerY >= 0 && e.rawY - fingerY > 7 * density) {
        fingerY = -1f
        pulled()
      }
    }
  }

  /** Ends the watching of the screen in front. */
  private var watched: (() -> Unit)? = null
  private var askedAt = 0L

  /** A page of the launcher's can turn light or dark while it is in front: the words turn with it, in the same frame. */
  private fun watch(activity: Activity) {
    unwatch()
    var up = false
    val listener = ViewTreeObserver.OnPreDrawListener {
      drawn(activity)
      if (activity !is PanelActivity) {
        val was = up
        up = OwnScreens.asksForBar(activity)
        val now = SystemClock.uptimeMillis()
        if (up && now - askedAt > ASK_MS) {
          askedAt = now
          keep(GOES_MS)
          main.post { if (OwnScreens.front === activity) OwnScreens.bars(activity) }
        }
        // Android's own bar has come over the page or gone again: it is covered from then on, or no longer.
        if (up != was) main.post { refresh() }
      }
      true
    }
    // Something pops up over it, or has gone again.
    val focus = ViewTreeObserver.OnWindowFocusChangeListener { drawn(activity) }
    runCatching {
      val page = activity.window.decorView
      page.viewTreeObserver.addOnPreDrawListener(listener)
      page.viewTreeObserver.addOnWindowFocusChangeListener(focus)
      watched = {
        page.viewTreeObserver.removeOnPreDrawListener(listener)
        page.viewTreeObserver.removeOnWindowFocusChangeListener(focus)
      }
    }
  }

  private fun drawn(activity: Activity) {
    if (mode == Mode.CLEAR && !curtain) {
      view?.dark = black(activity)
      gaze()
    } else if (mode == Mode.SOLID && !pageDue && activity !is PanelActivity) {
      pageDue = true
      main.post(paged)
    }
  }

  private var above: Pair<View, ViewTreeObserver.OnPreDrawListener>? = null

  /**
   * What pops up over the page is a window of its own, and the page does not draw again for it: looked at before that had
   * drawn anything, a light one kept the white words of the wallpaper behind it. It is followed as the page is. Whether
   * there is one.
   */
  private fun follow(activity: Activity): Boolean {
    val over = activity.window?.peekDecorView()?.let(::popups)?.lastOrNull()?.first
    if (above?.first !== over) {
      leave()
      above = over?.let { v ->
        val listener = ViewTreeObserver.OnPreDrawListener {
          if (OwnScreens.front === activity) drawn(activity)
          true
        }
        runCatching { v.viewTreeObserver.addOnPreDrawListener(listener) }
        v to listener
      }
    }
    return over != null
  }

  private fun leave() {
    above?.let { (v, listener) -> runCatching { v.viewTreeObserver.removeOnPreDrawListener(listener) } }
    above = null
  }

  /**
   * What the page in front asked for when its top was last looked at, and whether that was light. The page tells of a
   * change at once; what is really behind the words (a photo's bright sky, a page that forgot to tell) has the last word.
   */
  private var behind: Pair<Boolean, Boolean>? = null
  private var gazeBy = 0L
  /** How often it was looked again by itself. */
  private var again = 0

  private fun black(own: Activity): Boolean {
    val asks = OwnScreens.wantsDark(own)
    return behind?.takeIf { it.first == asks }?.second ?: asks
  }

  /** Looked at once the page rests: never in the middle of a movement, unless that goes on and on. */
  private fun gaze() {
    val now = SystemClock.uptimeMillis()
    if (gazeBy == 0L) gazeBy = now + GAZE_BY_MS
    again = 0
    main.removeCallbacks(gazing)
    main.postAtTime(gazing, minOf(now + GAZE_MS, gazeBy))
  }

  private val gazing = Runnable(::peek)

  private fun peek() {
    gazeBy = 0L
    val own = OwnScreens.front
    if (own == null || own is PanelActivity || mode != Mode.CLEAR) return
    val asks = OwnScreens.wantsDark(own)
    // Before Android 14 a pop-up is not in the picture: then what it asked for stands.
    if (follow(own) && Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      behind = null
      view?.dark = !curtain && asks
      return
    }
    pageOf(own, false, 2) { look ->
      if (OwnScreens.front !== own || mode != Mode.CLEAR) return@pageOf
      // Not what was asked for, or no picture to be had: something may still be on its way there or off again, and once it
      // rests nothing tells of it.
      if (look?.light != asks && again < LOOKS.size) main.postDelayed(gazing, LOOKS[again++])
      if (look == null) {
        // Never to be had: an older picture says nothing of what is there now. What the page asked for stands.
        if (again >= LOOKS.size) { behind = null; view?.dark = !curtain && asks }
        return@pageOf
      }
      // Where the bar has to be solid again (Android's comes back under a pop-up), it begins with this, not with an older page.
      latest = look
      val now = asks to look.light
      if (now != behind && look.light != asks) Log.w(TAG, "Bar: ${own.javaClass.simpleName} asks for ${if (asks) "black" else "white"} words over ${"#%06X".format(look.colour and 0xFFFFFF)}")
      behind = now
      view?.dark = !curtain && black(own)
    }
  }

  private fun unwatch() {
    watched?.let { runCatching(it) }
    watched = null
    leave()
  }

  // While Android's bar may still be there, the page itself is drawn under the words: a picture of its top, again and
  // again while it changes.

  /** Since when one is being taken; 0 for none. */
  private var paging = 0L
  private var pagedAt = 0L
  private var pageDue = false
  /** The own screen whose picture is there already. */
  private var dressed: Activity? = null
  private val paged = Runnable {
    pageDue = false
    page()
  }

  private fun page() {
    val own = OwnScreens.front ?: return
    if (own is PanelActivity || mode != Mode.SOLID || panel) return
    val now = SystemClock.uptimeMillis()
    val wait = PAGE_GAP_MS - (now - pagedAt)
    // One at a time; one that never came does not hold up those after it.
    if ((paging != 0L && now - paging < 1500) || wait > 0) {
      main.removeCallbacks(paged)
      pageDue = true
      main.postDelayed(paged, maxOf(wait, 16))
      return
    }
    paging = now
    pagedAt = now
    follow(own)
    val asks = OwnScreens.wantsDark(own)
    pageOf(own, false, 1) { look ->
      if (paging != now) return@pageOf
      paging = 0L
      if (OwnScreens.front !== own || mode != Mode.SOLID) return@pageOf
      if (look == null) return@pageOf page()
      behind = asks to look.light
      tops[own.javaClass.simpleName] = look
      dress(look, dressed !== own)
      dressed = own
    }
  }

  /**
   * The top of one of the launcher's own screens, straight from its window, with what pops up over it. [deep]: with some
   * of what is below the bar, for a centre's blur. [small]: 2 for half its size. [then] on the main thread.
   */
  private fun pageOf(activity: Activity, deep: Boolean, small: Int, then: (Look?) -> Unit) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return then(null)
    val window = activity.window ?: return then(null)
    val page = window.peekDecorView() ?: return then(null)
    val tall = if (deep) (size.bar + (BELOW_DP * density).toInt()).coerceAtMost(page.height) else size.bar
    if (page.width <= 0 || page.height <= size.bar || size.bar < 2 || !page.isAttachedToWindow) return then(null)
    val from = Rect(0, 0, page.width, tall)
    val over = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) popups(page) else emptyList()
    // Not on the main thread, which may be starting an app just then.
    worker.execute {
      val rows = runCatching { Bitmap.createBitmap(from.width() / small, tall / small, Bitmap.Config.ARGB_8888) }.getOrNull()
      if (rows == null) main.post { then(null) }
      else runCatching {
        PixelCopy.request(window, from, rows, { result ->
          if (result != PixelCopy.SUCCESS) return@request then(null)
          if (over.isEmpty()) then(lookOf(rows, size.bar / small)) else worker.execute {
            val look = runCatching {
              // One of them could not be had on a busy phone: what lies behind it is not what is seen.
              if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE && !lay(rows, over, from)) null
              else lookOf(rows, size.bar / small)
            }.getOrNull()
            main.post { then(look) }
          }
        }, main)
      }.onFailure { main.post { then(null) } }
    }
  }

  /** Sheets and questions over a page of the launcher's: windows of the same screen that reach its top. */
  private fun popups(page: View): List<Pair<View, Float>> = runCatching {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return emptyList()
    val token = (page.layoutParams as? WindowManager.LayoutParams)?.token
    val at = IntArray(2)
    WindowInspector.getGlobalWindowViews().mapNotNull { v ->
      val p = v.layoutParams as? WindowManager.LayoutParams
      if (v === page || p == null || token == null || p.token !== token || !v.isShown || v.width <= 0) return@mapNotNull null
      v.getLocationOnScreen(at)
      if (at[1] > 0 || at[0] > 0) null else v to if (p.flags and WindowManager.LayoutParams.FLAG_DIM_BEHIND != 0) p.dimAmount else 0f
    }
  }.getOrDefault(emptyList())

  @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
  private fun lay(rows: Bitmap, over: List<Pair<View, Float>>, from: Rect): Boolean {
    val canvas = Canvas(rows)
    for ((v, dim) in over) {
      if (dim > 0) canvas.drawColor(Color.argb((255 * dim).toInt(), 0, 0, 0))
      val its = Bitmap.createBitmap(rows.width, rows.height, Bitmap.Config.ARGB_8888)
      val ask = PixelCopy.Request.Builder.ofWindow(v).setSourceRect(from).setDestinationBitmap(its).build()
      // Android only takes the wish and goes on, the picture comes a moment later. Not waited for, the light page behind a dark
      // sheet was taken for what is seen now and then, and the words of the bar turned dark on it.
      val came = CountDownLatch(1)
      var good = false
      PixelCopy.request(ask, { it.run() }) {
        good = it.status == PixelCopy.SUCCESS
        came.countDown()
      }
      if (!came.await(LAY_MS, TimeUnit.MILLISECONDS) || !good) return false
      canvas.drawBitmap(its, 0f, 0f, null)
    }
    return true
  }

  // ---- The centres: still what is behind them, blurred, under their own tint ----

  /** The phone blurs what is behind a centre: the same is done to the picture, so that the bar is one with the page. */
  private fun frost(activity: PanelActivity) {
    val behind = under ?: return
    val radius = activity.radius
    worker.execute {
      val look = runCatching { if (radius > 0) blur(behind, radius) else behind }.getOrDefault(behind)
      main.post {
        if (OwnScreens.front !== activity) return@post
        dress(Look(look.picture, look.colour, behind.light, look.rows), true)
      }
    }
  }

  private var rear: Pair<Activity, ViewTreeObserver.OnPreDrawListener>? = null
  private var rearAt = 0L
  private var rearDue = false

  /**
   * What a centre lies over is still seen through it, and may change under it: the wallpaper comes a moment after the home
   * screen as the launcher starts, a page turns light. The glass of the bar goes along. Null: no centre any more.
   */
  private fun lookBehind(page: Activity?) {
    rear?.let { (own, listener) -> runCatching { own.window.decorView.viewTreeObserver.removeOnPreDrawListener(listener) } }
    rear = null
    main.removeCallbacks(rearDrawn)
    rearDue = false
    if (page == null || !working) return
    val listener = ViewTreeObserver.OnPreDrawListener {
      if (!rearDue) {
        rearDue = true
        main.postDelayed(rearDrawn, maxOf(REAR_MS - (SystemClock.uptimeMillis() - rearAt), 60))
      }
      true
    }
    runCatching {
      page.window.decorView.viewTreeObserver.addOnPreDrawListener(listener)
      rear = page to listener
      // The picture it began with may have been an old one.
      rearDue = true
      main.postDelayed(rearDrawn, 300)
    }
  }

  private val rearDrawn = Runnable {
    rearDue = false
    rearAt = SystemClock.uptimeMillis()
    val page = rear?.first ?: return@Runnable
    pageOf(page, true, 2) { look ->
      val centre = OwnScreens.front as? PanelActivity
      if (look == null || centre == null || rear?.first !== page) return@pageOf
      under = look
      frost(centre)
    }
  }

  private var veiled = false
  /** The centre that last said how dark it is, and how dark: it says so once, but may be left and come back. */
  private var tinted: Pair<WeakReference<Activity>, Float>? = null

  /** The tint of the centre in front goes to [part] in [time] milliseconds; it says so as its own does. */
  fun tint(part: Float, time: Long) {
    val centre = OwnScreens.front as? PanelActivity ?: return
    tinted = WeakReference<Activity>(centre) to part
    veil(part, time, part <= 0f && time > 0)
  }

  private fun veil(part: Float, time: Long, leaves: Boolean) {
    veiled = part > 0
    view?.let {
      it.veil(part, time, leaves)
      if (veiled) it.dark = false
    }
  }

  /** Soft as Android makes it: at an eighth of the size, three times over, which comes to the same as its own way. */
  private fun blur(look: Look, radius: Int): Look {
    val picture = look.picture ?: return look
    val scale = 8f * picture.width / size.wide
    val w = (picture.width / scale).toInt().coerceAtLeast(2)
    val h = (picture.height / scale).toInt().coerceAtLeast(2)
    var small = picture
    while (small.width >= w * 2) small = Bitmap.createScaledBitmap(small, small.width / 2, (small.height / 2).coerceAtLeast(1), true)
    small = Bitmap.createScaledBitmap(small, w, h, true)
    val sigma = radius * 0.577f / 8
    val wide = sqrt(4 * sigma * sigma + 1).toInt().coerceAtLeast(1) / 2
    var from = IntArray(w * h)
    var to = IntArray(w * h)
    small.getPixels(from, 0, w, 0, 0, w, h)
    repeat(3) {
      smear(from, to, w, h, wide, true)
      smear(to, from, w, h, wide, false)
    }
    val made = Bitmap.createBitmap(from, w, h, Bitmap.Config.ARGB_8888)
    return Look(made, look.colour, look.light, (h * look.rows / picture.height.toFloat()).toInt().coerceAtLeast(1))
  }

  // ---- What is in front ----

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

  /** Which app a window belongs to, as what happened in it told. */
  private val owners = object : LinkedHashMap<Int, String>(32, 0.75f, true) {
    override fun removeEldestEntry(eldest: MutableMap.MutableEntry<Int, String>?) = size > 40
  }

  fun onEvent(event: AccessibilityEvent) {
    if (view == null) return
    if (event.windowId >= 0) event.packageName?.let { owners[event.windowId] = it.toString() }
    when (event.eventType) {
      AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED -> {
        val from = event.packageName?.toString() ?: return
        if (from == "com.android.systemui" || from == "android" || from == keyboard()) return soon()
        val name = event.className?.toString()
        // These tell of themselves; Android's word of them may come when they are gone again.
        if (from == service.packageName && OwnScreens.has(name)) return soon()
        if (OwnScreens.front != null) {
          early = Early(from, name, SystemClock.uptimeMillis())
          return soon()
        }
        came(from, name)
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
    if (another) room.front(from)
    if (staying != null) under = null
    staying = null
    app = from
    if (info != null) screen = name
    if (another) {
      cameAt = activeAt
      trustUntil = if ("$from/$name" in full) 0L else activeAt + TRUST_MS
      main.removeCallbacks(taking)
      island.close()
      goesIn = null
      show(true)
      ClockWatch.came(from)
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

  private fun lit() = service.getSystemService(PowerManager::class.java)?.isInteractive != false

  private var panel = false

  private fun choose(): Mode {
    if (!lit()) return Mode.AWAY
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

    val own = if (now < landsUntil) null else OwnScreens.front
    val since = now - OwnScreens.since
    if (own != null && !panel) {
      // A centre is see-through itself: what is behind it, with Android's bar, would be seen through both.
      if (own is PanelActivity || undecided || now < coveredUntil) return Mode.SOLID
      if (!bar && barSeen) unlists = true
      // In a call or under a banner Android may keep its bar up whatever the page asks for. The page itself is told of that.
      if ((!bar || listedAnyway) && !OwnScreens.asksForBar(own)) return Mode.CLEAR
      OwnScreens.bars(own)
      if (overOwnSince == 0L) overOwnSince = now
      // One that a swipe brought back is gone again after a few seconds; a banner keeps it up as long as it rings.
      if (!unlists && now - overOwnSince > LISTED_MS && !OwnScreens.asksForBar(own)) {
        listedAnyway = true
        Log.w(TAG, "Status bar: this phone lists its own bar where it is hidden")
        return Mode.CLEAR
      }
      return Mode.SOLID
    }
    overOwnSince = 0L
    if (staying != null) return Mode.SOLID
    // One own screen is on its way out, and nothing has taken its place yet: an app may take seconds to start, with
    // Android's bar there again but not told of.
    if (own == null && app == null && !bar && !panel && since < OWN_LATER_MS && !locked()) return if (since < OWN_LEAVES_MS || latest == null) Mode.CLEAR else Mode.SOLID
    if (bar || panel || now < trustUntil) {
      if (bar && !panel) full.remove("$app/$screen")
      return Mode.SOLID
    }
    // No bar of Android's: a film or a game over the whole screen.
    if (!barSeen && upright()) return Mode.SOLID
    // Or it is only not told of yet, as on a busy phone: gone now, this one would leave Android's to be seen.
    if (now < trustUntil + LISTS_LATE_MS && bars()) return Mode.SOLID
    // Only one that has kept it away for a while: Android tells late of its bar on a busy phone.
    if (app != null && full.size < 200 && now > trustUntil + SURE_MS) full.add("$app/$screen")
    return Mode.AWAY
  }

  /** Whether Android's bar is up, asked of the window manager itself. */
  private fun bars(): Boolean = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R &&
    runCatching { windows.currentWindowMetrics.windowInsets.isVisible(WindowInsets.Type.statusBars()) }.getOrDefault(false)

  private fun refresh() {
    val v = view ?: return
    if (SystemClock.uptimeMillis() < frozenUntil) return
    v.upright = upright()
    val paneled = panel
    var next = choose()
    // Meant to be gone for one moment only, as on the way home from an app, it left Android's bar to be seen: asked again first.
    if (next == Mode.AWAY && mode != Mode.AWAY) {
      val now = SystemClock.uptimeMillis()
      if (goneSince == 0L) goneSince = now
      if (now - goneSince < GONE_MS) {
        main.removeCallbacks(sure)
        main.postDelayed(sure, GONE_MS - (now - goneSince) + 10)
        next = mode
      }
    } else goneSince = 0L
    // Android's panel lay over a centre and has gone: the bar kept that one's colour, as a band with an edge.
    if (paneled && !panel) (OwnScreens.front as? PanelActivity)?.let(::frost)
    // Whatever way a centre went, its tint goes with it.
    if (v.veiled && staying == null && OwnScreens.front !is PanelActivity) veil(0f, 140, true)
    if (next == Mode.CLEAR) v.dark = !curtain && (OwnScreens.front?.let(::black) ?: v.dark)
    if (next != mode) {
      Log.i(TAG, "Status bar: ${next.name.lowercase()}${if (next == Mode.SOLID) " over ${app ?: OwnScreens.front?.javaClass?.simpleName ?: "Android"}" else ""}")
      mode = next
      if (next == Mode.SOLID) {
        // Over a film that has shown its bar again there is no picture yet, and with nothing there both bars would be seen.
        (latest ?: BLACK.takeIf { OwnScreens.front == null })?.let { dress(it, false) }
        // The first picture of what is there now comes in softly over that.
        dressed = null
      }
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
    // Nothing is counted for a speed nobody sees.
    readings.awake(mode != Mode.AWAY && look.speed)
    // Nothing opens on the lock screen or beside a film, and there is no pill when the screen lies on its side.
    island.shy = mode == Mode.AWAY || !v.upright || locked()
    if (mode == Mode.AWAY || island.shy != wasShy) touchable()
    wasShy = island.shy
    again()
  }

  private var wasShy = false

  /** Since when the bar is meant to be gone, 0 while it is not; and the look that makes sure of it. */
  private var goneSince = 0L
  private val sure = Runnable { refresh() }

  /** When something last happened in the app in front, and when it came there. */
  private var activeAt = 0L
  private var cameAt = 0L

  /** Looked at again as the time for a new app runs out, and now and then for what no event tells of. */
  private fun again() {
    main.removeCallbacks(later)
    val now = SystemClock.uptimeMillis()
    if (now < trustUntil) main.postDelayed(later, trustUntil - now + 20)
    else if (mode == Mode.AWAY && now < trustUntil + SURE_MS) main.postDelayed(later, trustUntil + SURE_MS - now + 20)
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
      shoot(id, size.bar) { rows, error ->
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
    v.ground(StatusStripView.Ground(look.picture, look.colour, look.rows), soft)
    v.dark = look.light && !veiled
  }

  private val taking = Runnable { picture() }
  private val settled = Runnable { picture() }

  private fun look(vararg after: Long) = after.forEach { main.postDelayed(taking, it) }

  private fun picture() {
    if (mode != Mode.SOLID || staying != null || Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return
    val own = if (SystemClock.uptimeMillis() < landsUntil) null else OwnScreens.front
    if (own != null && !panel) return page()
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
    val of = app
    val front = if (panel) null else frontWindow()
    // The app that comes has not drawn its window yet: what is seen is still the one before, and not to be shown as its.
    val whose = front?.let { owners[it] }
    if (whose != null && of != null && whose != of && now - activeAt < PASSES_MS) return look(150)
    lastShot = now
    shooting = now
    if (front == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return below(of)
    // Some of what is below the bar too: a centre that opens over it blurs that into the bar's rows.
    val card = Copies.known(of?.takeIf { it == whose })?.takeIf { !RecentList.isHidden(service, it) }
    shoot(front, size.bar + (BELOW_DP * density).toInt(), card) { rows, error ->
      val look = rows?.let { lookOf(it, size.bar / 2) }
      if (error == AccessibilityService.ERROR_TAKE_SCREENSHOT_SECURE_WINDOW) Copies.inFront(of)?.let(AppPictures::forget)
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
    if (of == app && mode == Mode.SOLID && (OwnScreens.front == null || panel)) {
      // With Android's panel over the app, it is the panel's.
      if (!panel) of?.let { looks[it] = look.short() }
      dress(look, true)
    }
    done()
  }

  /** The app window that reaches the top of the screen. */
  private fun frontWindow(): Int? = runCatching {
    val at = Rect()
    val not = passing?.second
    service.windows.filter { it.type == AccessibilityWindowInfo.TYPE_APPLICATION && it.id != not }.sortedByDescending { it.layer }.firstOrNull {
      it.getBoundsInScreen(at)
      at.top <= 0 && at.width() >= size.wide * 0.9
    }?.id
  }.getOrNull()

  /**
   * The top rows of one window alone: no bar, and nothing of the launcher's, is in it. [then] on the main thread. [card]: the
   * app whose whole picture is kept for recent apps, now that it is there.
   */
  private fun shoot(window: Int, tall: Int, card: String? = null, then: (Bitmap?, Int) -> Unit) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return then(null, -1)
    runCatching {
      service.takeScreenshotOfWindow(window, worker, Shot(0, tall, card, false, then))
    }.onFailure { then(null, -1) }
  }

  /** The colours just under the bar, drawn on up behind it. */
  private fun below(of: String?) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return done()
    // The app that comes may not have drawn its window yet. Later on a see-through one lies over the centre for good (a
    // question about a permission), and what is seen there is right.
    if (passing != null && SystemClock.uptimeMillis() - activeAt < PASSES_MS) {
      done()
      return look(200)
    }
    runCatching {
      service.takeScreenshot(Display.DEFAULT_DISPLAY, worker, Shot(size.bar + 2, size.bar + 8, null, true) { rows, _ ->
        val look = rows?.let { lookOf(calm(Bitmap.createScaledBitmap(it, 24, 1, true)), 1) }
        // All black over the lock screen: Android leaves a PIN pad out of pictures.
        if (look == null || (panel && latest != null && look.colour == Color.BLACK)) done() else took(of, look)
      })
    }.onFailure { done() }
  }

  /** Letters and signs in that row would stand as stripes behind the bar: where most of it has one colour, all of it gets that. */
  private fun calm(row: Bitmap): Bitmap {
    val c = IntArray(row.width).also { row.getPixels(it, 0, row.width, 0, 0, row.width, 1) }
    val usual = c.sortedBy { 3 * Color.red(it) + 6 * Color.green(it) + Color.blue(it) }[c.size / 2]
    fun other(a: Int) =
      maxOf(abs(Color.red(a) - Color.red(usual)), abs(Color.green(a) - Color.green(usual)), abs(Color.blue(a) - Color.blue(usual))) > 20
    if (c.count(::other) > c.size / 2) return row
    return Bitmap.createBitmap(IntArray(c.size) { if (other(c[it])) usual else c[it] }, row.width, 1, Bitmap.Config.ARGB_8888)
  }

  private inner class Shot(private val top: Int, private val bottom: Int, private val card: String?, private val all: Boolean, private val then: (Bitmap?, Int) -> Unit) : AccessibilityService.TakeScreenshotCallback {
    override fun onSuccess(result: AccessibilityService.ScreenshotResult) {
      val rows = runCatching {
        result.hardwareBuffer.use { buffer ->
          Bitmap.wrapHardwareBuffer(buffer, result.colorSpace)?.let { whole ->
            card?.let { name -> runCatching { AppPictures.keep(name, whole, SystemClock.uptimeMillis()) } }
            cut(if (all) ExtraDim.clear(whole) else whole, top, bottom)
          }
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

  /** These rows as something for the bar to lie on, the first [bar] of them its own; null when they are see-through. */
  private fun lookOf(rows: Bitmap, bar: Int): Look? {
    var r = 0
    var g = 0
    var b = 0
    var count = 0
    val own = bar.coerceIn(1, rows.height)
    for (part in 0 until 24) {
      val x = (part + 0.5f) / 24
      // The black pill is in the middle.
      if (x > 0.34f && x < 0.66f) continue
      val c = rows.getPixel((rows.width * x).toInt().coerceIn(0, rows.width - 1), own / 2)
      if (Color.alpha(c) < 250) return null
      r += Color.red(c)
      g += Color.green(c)
      b += Color.blue(c)
      count++
    }
    val colour = Color.rgb(r / count, g / count, b / count)
    return Look(rows, colour, light(colour), own)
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

  /**
   * How far down the middle of the bar is, and of the pill round the camera, in pixels. The rectangle a phone gives for its
   * camera often begins at the screen's very edge, so the middle of that is above the camera's own, which then sticks out
   * under the pill: all of it goes a little lower, but stays in the bar. Where the phone tells the hole's real shape, no
   * higher than that. From there the person can move it ([BarLook.down]).
   */
  private fun middle(hole: RectF?): Float {
    val u = barUnit(size.bar, density)
    val said = hole?.centerY()?.takeIf { it > size.bar * 0.25f && it < size.bar * 0.75f } ?: (size.bar / 2f)
    val low = minOf(said + DOWN_DP * u, maxOf(said, size.bar - (PILL_HALF + PILL_EDGE) * u))
    val place = maxOf(low, hole?.let(::lens) ?: 0f)
    return maxOf(place + look.down * u, minOf(place, (PILL_HALF + PILL_EDGE) * u))
  }

  /** The middle of the hole's real shape, where Android tells it and it does not hang on the screen's edge. */
  private fun lens(hole: RectF): Float? = runCatching {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return null
    val all = windows.maximumWindowMetrics.windowInsets.displayCutout?.cutoutPath ?: return null
    val near = Path().apply { addRect(hole, Path.Direction.CW) }
    if (!near.op(all, Path.Op.INTERSECT) || near.isEmpty) return null
    val shape = RectF().also { @Suppress("DEPRECATION") near.computeBounds(it, true) }
    shape.centerY().takeIf { shape.top > 1f && shape.height() > 6 * density && it < size.bar * 0.8f }
  }.getOrNull()

  companion object {
    const val SETTING = "statusBar"
    /** How much lower than the middle of the camera's rectangle, in dp. */
    private const val DOWN_DP = 4f
    private const val TAG = "PhoneThemes"
    /** Lighter than this: black words. */
    private const val LIGHT = 150
    /** The open card, with the round ones under it. */
    private const val LARGE_DP = 256f
    /** Where there is no picture yet of what lies behind. */
    private val BLACK = Look(null, Color.BLACK, false, 1)
    /** The top of a call screen that has only just come: the last call may have ended in red there. */
    private val CALL = Look(null, CallFlight.NIGHT, false, 1)
    /** Of what is below the bar, as much as a centre's blur reaches. */
    private const val BELOW_DP = 60f
    private const val TRUST_MS = 1600L
    private const val SURE_MS = 1500L
    /** A film keeps the bar this much longer (ms). */
    private const val GONE_MS = 300L
    /** How long the list of windows may still lack Android's bar after that, on a busy phone. */
    private const val LISTS_LATE_MS = 15_000L
    /** From a screen's coming until Android's bar is surely gone: it goes as that screen gets the say, which can take a moment. */
    private const val OWN_MS = 950L
    private const val DECIDED_MS = 6000L
    /** From when it goes. Android's own way takes a third of a second. */
    private const val GOES_MS = 600L
    /** How long the picture taken as a finger came down is good for. */
    private const val AHEAD_MS = 10_000L
    /** A bar that a swipe brought back stays about four seconds. */
    private const val BACK_MS = 5000L
    private const val PAGE_GAP_MS = 90L
    /** So long the picture of a sheet over the page is waited for; later than that it is looked again. */
    private const val LAY_MS = 700L
    private const val GAZE_MS = 180L
    /** What a centre lies over is looked at no more often than this. */
    private const val REAR_MS = 900L
    private const val GAZE_BY_MS = 2500L
    /** Looked again so long after a look that did not match what the page asked for. */
    private val LOOKS = longArrayOf(400, 900, 2000)
    private const val EARLY_MS = 2500L
    private const val OWN_LEAVES_MS = 60L
    /** The longest that a centre is taken to be still seen after something was opened from it: Android says when it is not. */
    private const val STAYS_MS = 10_000L
    /** An app that was told of has drawn its own window by then. */
    private const val PASSES_MS = 900L
    /** From the tap on an icon until the launcher is told to make way. */
    private const val OPENS_MS = 2500L
    /** From then until the window that grows out of the icon is at the top of the screen. */
    private const val ARRIVES_MS = 330L
    /** The longest that an app takes to come while a picture of it is shown. */
    private const val LANDS_MS = 1600L
    private const val OWN_LATER_MS = 20_000L
    private const val LISTED_MS = 8000L
    private const val FROZEN_MS = 9000L
    private const val ASK_MS = 250L
    private const val SETTLED_MS = 160L
    /** Android takes no more than three pictures a second. */
    private const val SHOT_GAP_MS = 350L
    /** Never shut down: a picture asked for earlier may still arrive on it. */
    private val worker by lazy { Executors.newSingleThreadExecutor() }
    /** Only for the picture that a finger waits for. */
    private val asker by lazy { Executors.newSingleThreadExecutor { Thread(it, "strip-asks").apply { priority = Thread.MAX_PRIORITY } } }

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
