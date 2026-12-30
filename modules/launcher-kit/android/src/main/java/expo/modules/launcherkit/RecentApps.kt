package expo.modules.launcherkit

import android.app.Activity
import android.app.ActivityOptions
import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.graphics.Rect
import android.graphics.RectF
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import android.util.Log
import android.view.Display
import android.view.MotionEvent
import android.view.PixelCopy
import android.view.WindowInsets
import android.view.WindowManager
import android.view.accessibility.AccessibilityWindowInfo
import android.window.OnBackInvokedCallback
import android.window.OnBackInvokedDispatcher
import java.util.concurrent.Executors
import kotlin.math.abs

/**
 * The launcher's own recent apps, over everything, drawn by the accessibility service. A page of the home screen came too
 * late: the phone showed its own list first, for a third of a second. This one lies on top from the moment a finger leaves
 * the bottom edge of the home screen, at first as a picture of that very screen, so that nothing is seen of the change;
 * and over any other app from the moment the phone's own list opens, its cards in the same places. The phone's own list
 * stays open under it, where it can do what no other app may do (PhoneList).
 */
internal object RecentApps : RecentsView.Owner {
  /** With a Home press of our own: the page is to stay as it is. */
  const val QUIET = "phonethemes.quiet"
  /** A page of the launcher's Settings to open. */
  const val PAGE = "phonethemes.page"
  private const val TAG = "PhoneThemes"

  /** READY: there, but nothing is seen of it. PEEK: the home screen goes back. LEAVES: on the way out. */
  private enum class State { AWAY, READY, PEEK, OPEN, LEAVES }

  private val main = Handler(Looper.getMainLooper())
  private val worker by lazy { Executors.newSingleThreadExecutor() }
  /** The picture of the home screen has a thread of its own: behind the reading of the apps it came too late for the finger. */
  private val painter by lazy { Executors.newSingleThreadExecutor { Thread(it, "recents-picture").apply { priority = Thread.MAX_PRIORITY } } }
  @Volatile private var state = State.AWAY
  private var view: RecentsView? = null
  private var service: LockScreenService? = null
  /** Counts the times it was opened: an answer for the time before is not for this one. */
  private var turn = 0
  private var began = 0L
  private var opened = 0L
  private var goneAt = 0L
  /** Opened on the word of the finger alone, not of the phone. */
  private var guessed = false
  /** The phone's own list lies under it. */
  private var beneath = false
  /** The home screen was in front as it was asked for. */
  private var fromHome = false
  private var list: List<Recent>? = null
  /** The app that is to come now ("" for any), and what happens then. */
  private var expected: String? = null
  private var arrived = false
  private var filled = false
  /** When Android was asked for it, and whether its word that it comes was heard. */
  private var askedAt = 0L
  private var told = false
  /** Not the list, but an app on its way out of its icon. */
  private var growing = false
  /** Not to be opened until then: the phone's own list is needed. */
  @Volatile private var pausedUntil = 0L

  /** The app that a finger pushes up from the foot of its own screen, or was pushed up. */
  private var over: String? = null
  /** It came by a finger that the phone knew nothing of (HomeEdge.taken): its own list is not open. */
  private var quietly = false
  private var summoned = 0L

  /** Up on a mere sign that the home screen goes: neither a finger nor the phone has told of the list yet. */
  private var signed = false
  /** The phone took the finger for itself as it came down: then. What is ready stays ready for a moment. */
  private var lostAt = 0L

  val isUp get() = state == State.PEEK || state == State.OPEN

  private fun tune(context: Context) = RecentList.tune(context)

  /** Whether it takes the place of the page drawn in JavaScript. */
  fun works(context: Context): Boolean = LockScreenService.instance != null && tune(context).optBoolean("own", true)

  // ---- The finger at the bottom edge of the home screen ----

  private class Watch(val x: Float, val y: Float, val wide: Int, val tall: Int) {
    var ours = false
    /** It goes along the edge, and the phone may know nothing of it. */
    var along = false
    var still = 0f
    var stillSince = 0L
  }
  private var watch: Watch? = null

  /** The part of the screen at its foot where the phone waits for its own swipe. */
  fun zone(activity: Activity): Float {
    val d = activity.resources.displayMetrics.density
    val own = if (Build.VERSION.SDK_INT >= 30) activity.window.peekDecorView()?.rootWindowInsets?.getInsetsIgnoringVisibility(WindowInsets.Type.mandatorySystemGestures())?.bottom ?: 0 else 0
    return maxOf(own.toFloat(), ZONE * d) + 2 * d
  }

  fun atEdge(activity: Activity, e: MotionEvent) = (activity.window?.peekDecorView()?.height ?: 0).let { it > 0 && e.rawY >= it - zone(activity) }

  /**
   * Every touch on the home screen comes by here first. True: it belongs to the list now, and [stop] was called, so that
   * the page lets go of it. The phone takes the finger away from the page after a few millimetres (CANCEL); from then on only
   * time tells whether it rests or was a flick, for which the phone says "home".
   */
  fun finger(activity: Activity, e: MotionEvent, stop: () -> Unit): Boolean {
    val d = activity.resources.displayMetrics.density
    when (e.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        watch = null
        val page = activity.window?.peekDecorView() ?: return false
        if (page.height < page.width || e.rawY < page.height - zone(activity)) return false
        val own = LockScreenService.instance ?: return false
        if (!RecentsOverride.isOn(activity) || SystemClock.uptimeMillis() < pausedUntil) return false
        // The list from just before is still on its way out: the finger wants it back, not the phone's own.
        if (state == State.LEAVES && !growing && expected.let { it == null || it == HOME }) remove()
        // A second finger, before it was clear what the first one wanted: that one is gone, or this could not come down.
        if (state == State.PEEK && fromHome || state == State.READY) remove()
        if (state != State.AWAY) {
          Log.w(TAG, "recents: a finger at the edge, but still $state")
          return false
        }
        val t = tune(activity)
        if (!t.optBoolean("own", true) || !t.optBoolean("edge", true)) return false
        watch = Watch(e.rawX, e.rawY, page.width, page.height)
        prepare(own, activity)
        return false
      }
      MotionEvent.ACTION_POINTER_DOWN -> {
        val w = watch ?: return false
        if (!w.ours) forget()
        return w.ours
      }
      MotionEvent.ACTION_MOVE -> {
        val w = watch ?: return false
        val up = (w.y - e.rawY) / d
        val aside = abs(e.rawX - w.x) / d
        if (!w.ours) {
          // Along the edge the phone goes from app to app.
          if (w.along) return false
          if (aside > up && aside > START) {
            forget()
            watch = w.also { it.along = true }
            return false
          }
          if (up < START) return false
          w.ours = true
          stop()
          peek()
        }
        // This phone leaves the finger to the page: it can be followed all the way.
        if (state == State.PEEK && up > 48) {
          val now = SystemClock.uptimeMillis()
          if (abs(up - w.still) > 7) { w.still = up; w.stillSince = now }
          view?.recede(((up - 12) / 220f).coerceIn(0.05f, 0.9f))
          main.removeCallbacks(rested)
          main.postDelayed(rested, REST - (now - w.stillSince).coerceIn(0, REST))
        }
        return true
      }
      MotionEvent.ACTION_CANCEL -> {
        val w = watch ?: return false
        watch = null
        if (w.along) return false
        if (w.ours) return true
        val up = (w.y - e.rawY) / d
        if (up > 1.5f && abs(e.rawX - w.x) / d <= up) peek() else if (!lost(e)) forget()
        return false
      }
      MotionEvent.ACTION_UP -> {
        val w = watch ?: return false
        watch = null
        if (w.along) {
          if (HomeEdge.taken && (e.rawX - w.x) / d > 60) LockScreenService.instance?.let { before(it, false) }
          return false
        }
        if (!w.ours) { forget(); return false }
        main.removeCallbacks(rested)
        if (state == State.PEEK) {
          giveUp()
          // The phone has heard nothing of this flick: the home screen is told of it here, as by its Home button.
          if (HomeEdge.taken) goHome(quiet = false)
        }
        return true
      }
    }
    return watch?.ours == true
  }

  private val rested = Runnable { if (state == State.PEEK) rise() }

  // ---- The finger at the foot of any other app ----

  private class Push(val x: Float, val y: Float) {
    var ours = false
    /** Not for this list: it goes sideways, or something else is up. */
    var not = false
    /** The phone has the finger now: nothing more is heard of it. */
    var blind = false
    var up = 0f
    var still = 0f
    var stillSince = 0L
    var speed = 0f
    val tracker: android.view.VelocityTracker = android.view.VelocityTracker.obtain()
  }
  private var push: Push? = null
  private var whole: Bitmap? = null
  private var shownAt = 0L

  /** Asked on the thread of the strip at the foot: whether a finger that comes down now may become the list. */
  fun willing() = SystemClock.uptimeMillis() >= pausedUntil && (state == State.AWAY || state == State.READY || state == State.LEAVES)

  /**
   * How long the finger may lie there before it is taken from the phone: not at all. Taken only once it goes up, a fast flick
   * was lost to the phone's launcher now and then (tried on two phones side by side). Less than nothing: only as it goes up.
   */
  fun haste(own: Context): Long = tune(own).optLong("ahead", 0L)

  /** Every touch on the strip at the foot, while another app is in front. */
  fun foot(e: MotionEvent) {
    val own = LockScreenService.instance ?: return
    val d = own.resources.displayMetrics.density
    when (e.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        val p = Push(e.rawX, e.rawY)
        push = p
        p.tracker.addMovement(e)
        // Back so soon: the one that goes makes room for this one.
        if (state == State.LEAVES || state == State.READY) remove()
        if (state != State.AWAY || SystemClock.uptimeMillis() < pausedUntil || !tune(own).optBoolean("own", true)) {
          Log.w(TAG, "recents: a finger at the foot, but still $state")
          p.not = true
          return
        }
        prepareApp(own)
      }
      MotionEvent.ACTION_POINTER_DOWN -> push?.let { if (!it.ours) { it.not = true; forget() } }
      MotionEvent.ACTION_MOVE -> {
        val p = push ?: return
        p.tracker.addMovement(e)
        if (p.not) return
        val up = (p.y - e.rawY) / d
        val aside = abs(e.rawX - p.x) / d
        p.up = up
        if (!p.ours) {
          if (aside > up && aside > START) { p.not = true; forget(); return }
          if (up < START) return
          p.ours = true
          peekApp(own)
        }
        if (state != State.PEEK) return
        view?.follow(up)
        if (up > 48) {
          val now = SystemClock.uptimeMillis()
          if (abs(up - p.still) > 7) { p.still = up; p.stillSince = now }
          main.removeCallbacks(rested)
          main.postDelayed(rested, REST - (now - p.stillSince).coerceIn(0, REST))
        } else main.removeCallbacks(rested)
      }
      MotionEvent.ACTION_CANCEL -> {
        val p = push ?: return
        speedOf(p, d)
        if (p.not) return done(p)
        if (!p.ours) {
          if (p.up < TAKE) { if (!lost(e)) forget(); return done(p) }
          p.ours = true
          peekApp(own)
        }
        if (state == State.PEEK) alone(own, p) else done(p)
      }
      MotionEvent.ACTION_UP -> {
        val p = push ?: return
        p.tracker.addMovement(e)
        speedOf(p, d)
        val dx = (e.rawX - p.x) / d
        done(p)
        if (p.not) { if (HomeEdge.taken && (dx > 60 || dx < -60 && SystemClock.uptimeMillis() - switched < 10_000)) before(own, dx < 0); return }
        if (!p.ours) {
          forget()
          if (HomeEdge.isTap(e, p.x, p.y, d)) HomeEdge.pass(p.x, p.y)
          return
        }
        main.removeCallbacks(rested)
        if (state != State.PEEK) return
        // Pushed back down, or hardly up at all: it stays where it was. All else is the way home.
        if (p.speed > 250 || p.up < 40 && p.speed > -350) stays() else homeward()
      }
    }
  }

  /** Upwards is less than nothing, in dp a second. */
  private fun speedOf(p: Push, d: Float) { p.tracker.computeCurrentVelocity(1000); p.speed = p.tracker.yVelocity / d }
  private fun done(p: Push) { p.tracker.recycle(); if (push === p) push = null }

  /** The finger on the first millimetre: the window is made, the app pictured, the list read. */
  private fun prepareApp(own: LockScreenService) {
    if (!add(own)) return
    state = State.READY
    val at = turn
    beneath = false
    fromHome = false
    whole = null
    shownAt = 0L
    over = if (OwnScreens.front?.javaClass?.simpleName == "DialerActivity") RecentsOverride.DIALER else OwnScreens.strip?.inFront
    view?.page = over?.let { OwnScreens.strip?.colourOf(it) } ?: 0
    OwnScreens.strip?.whole({ picture -> if (at == turn) { whole = picture; if (state == State.PEEK) shows(own) } })
    read(own, at)
    main.postDelayed(unused, 1600)
  }

  private fun peekApp(own: LockScreenService) {
    if (state == State.AWAY) prepareApp(own)
    if (state != State.READY) return
    state = State.PEEK
    began = SystemClock.uptimeMillis()
    guessed = true
    main.removeCallbacks(unused)
    view?.alpha = 1f
    val at = turn
    if (whole != null) shows(own) else main.postDelayed({ if (at == turn && state == State.PEEK) shows(own) }, 170)
    Log.w(TAG, "recents: up from the foot of ${over ?: "an app"}, picture ${whole != null}")
  }

  /** The app's picture lies over the app from now on, and goes with the finger. */
  private fun shows(own: LockScreenService) {
    val v = view ?: return
    if (shownAt != 0L) return
    shownAt = SystemClock.uptimeMillis()
    val name = over ?: ""
    val known = RecentList.one(own, name)
    val hidden = RecentList.isHidden(own, name)
    val picture = if (hidden) null else whole ?: known?.face
    // Without its picture it comes softly: it is only its colour and its icon.
    if (picture == null) { v.alpha = 0f; v.animate().alpha(1f).setDuration(90).start() }
    v.holds(known ?: Recent(name, "", null, null, locked = false, hidden = false), picture)
    push?.let { v.follow(it.up) }
    OwnScreens.strip?.curtain(true)
  }

  /** The tap has landed: from here on only the finger says what happens. */
  fun taken() {
    if (state == State.PEEK && push != null) main.removeCallbacks(rested)
  }

  /** The phone's launcher has the finger. Under this picture it does what it does, and its word or the time tells what it was. */
  private fun alone(own: LockScreenService, p: Push) {
    done(p)
    p.blind = true
    push = p
    Log.w(TAG, "recents: the phone took the finger, ${p.speed.toInt()} dp/s")
    view?.follow(tall(own) * 0.24f)
    main.postDelayed(rested, tune(own).optLong("holdApp", if (p.speed < FAST) 900 else 560))
  }
  private fun tall(own: Context) = own.resources.displayMetrics.let { it.heightPixels / it.density }

  /** The tap came just after the phone had taken the finger: nobody tells any more how it goes on. */
  fun takenLate() {
    val p = push?.takeIf { it.blind } ?: return
    if (state == State.PEEK && p.speed < FAST) homeward()
  }

  private fun stays() {
    state = State.LEAVES
    expected = null
    waiting = false
    main.removeCallbacks(rested)
    val at = turn
    view?.fillsAgain { if (at == turn) remove() }
    main.postDelayed({ if (at == turn) remove() }, 700)
    if (shownAt == 0L) remove()
  }

  private fun homeward() {
    if (state != State.PEEK) return
    // Quicker than its picture: it is laid over all the same, or nothing would hide how Android changes from one to the other.
    if (shownAt == 0L) service?.let(::shows)
    state = State.LEAVES
    waiting = false
    main.removeCallbacks(rested)
    view?.goesHome()
    expected = HOME
    if (atHome()) return ownCame()
    goHome(quiet = false)
    val at = turn
    // Not there yet: asked for once more, by the phone's own Home button. The app is not to be seen again in between.
    val own = service ?: return
    main.postDelayed({ if (at == turn && state == State.LEAVES && !atHome()) runCatching { own.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_HOME) } }, slowly(own, 900))
    main.postDelayed(late, slowly(own, 3000))
  }

  private var switched = 0L

  /** Along the line, of which the phone was not told: the app before this one, and [back] again to where that began. */
  private fun before(own: LockScreenService, back: Boolean) = worker.execute {
    val front = OwnScreens.strip?.inFront
    val next = runCatching { RecentList.read(own, 3) }.getOrDefault(emptyList()).firstOrNull { it.name != front } ?: return@execute
    main.post {
      val intent = RecentList.opener(own, next.name) ?: return@post
      switched = SystemClock.uptimeMillis()
      val how = if (back) ActivityOptions.makeCustomAnimation(own, R.anim.launcherkit_from_right, R.anim.launcherkit_to_left)
        else ActivityOptions.makeCustomAnimation(own, android.R.anim.slide_in_left, android.R.anim.slide_out_right)
      runCatching { own.startActivity(intent, how.toBundle()) }
    }
  }

  /**
   * The phone's own list opens under this one, unseen: only there can an app really be closed, locked or put into a window.
   * It also gives the app that was in front its rest.
   */
  private val summon = Runnable { calls() }
  private fun calls(): Boolean {
    val own = service ?: return false
    if (state != State.OPEN || beneath || !quietly || !tune(own).optBoolean("beneath", true)) return false
    beneath = true
    summoned = SystemClock.uptimeMillis()
    return runCatching { own.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_RECENTS) }.getOrDefault(false)
  }

  /** What is to be done on the phone's own list, which may have to open for it first. */
  private fun phones(what: () -> Unit) {
    main.removeCallbacks(summon)
    calls()
    if (!beneath) return
    val wait = summoned + 900 - SystemClock.uptimeMillis()
    PhoneList.run { if (summoned != 0L && wait > 0) SystemClock.sleep(wait); what() }
  }

  /** While the finger is still on its first millimetre: the window is made, the page is pictured, the apps are read. */
  private fun prepare(own: LockScreenService, activity: Activity) {
    if (!add(own)) return
    state = State.READY
    val at = turn
    beneath = false
    fromHome = true
    picture(activity, at)
    read(own, at)
    main.postDelayed(unused, 1600)
  }

  private val unused = Runnable { if (state == State.READY) remove() }

  /** A phone that keeps the foot to itself takes the finger before it has moved: nothing tells now where it goes. */
  private fun lost(e: MotionEvent): Boolean {
    if (state != State.READY || e.eventTime - e.downTime > 250) return false
    Log.w(TAG, "recents: the phone took the finger ${e.eventTime - e.downTime} ms after it came down")
    lostAt = SystemClock.uptimeMillis()
    watch = null
    // The screen under it lives on until something comes of it.
    view?.alpha = 0f
    main.removeCallbacks(unused)
    main.postDelayed(unused, LOST_MS)
    return true
  }

  // ---- Ready before anybody asks ----

  /** The newest apps, read while the phone rests. */
  @Volatile private var kept: List<Recent>? = null
  @Volatile private var keptAt = 0L
  /** The home screen as it was when it last rested. */
  private var ahead: Bitmap? = null
  /** Since then another app may have come to the front: [kept] says nothing of that one. */
  @Volatile private var stirred = 0L
  private val fresh get() = kept?.takeIf { keptAt > stirred }
  /** Looks at the windows, which may take a moment while the phone is busy. */
  private val eyes by lazy { Executors.newSingleThreadExecutor() }

  /** The home screen came, or a finger was on it: soon it rests. */
  fun rests(after: Long = 700) {
    main.removeCallbacks(makeReady)
    main.postDelayed(makeReady, after)
  }

  private val makeReady = Runnable {
    val own = LockScreenService.instance ?: return@Runnable
    if (state != State.AWAY || !RecentsOverride.isOn(own) || !works(own) || locked(own) || !tune(own).optBoolean("ready", true)) return@Runnable
    worker.execute { runCatching { RecentList.read(own, 4) }.getOrNull()?.let { kept = it; keptAt = SystemClock.uptimeMillis() } }
    val screen = OwnScreens.front?.takeIf { atHome() && it.hasWindowFocus() }
    val page = screen?.window?.peekDecorView()
    if (screen == null || page == null) { ahead = null; return@Runnable }
    if (Build.VERSION.SDK_INT < 26 || page.width <= 0 || page.height < page.width) return@Runnable
    painter.execute {
      runCatching {
        val copy = Bitmap.createBitmap(page.width, page.height, Bitmap.Config.ARGB_8888)
        PixelCopy.request(screen.window, copy, { result ->
          if (result == PixelCopy.SUCCESS) painter.execute {
            val fast = runCatching { copy.copy(Bitmap.Config.HARDWARE, false) }.getOrNull() ?: copy
            main.post { if (atHome()) ahead = fast }
          }
        }, main)
      }
    }
  }

  /** Another app may be in front now: it is the first of the list then. */
  private fun stirs() {
    stirred = SystemClock.uptimeMillis()
    rests(1100)
  }

  private fun forget() {
    watch = null
    if (state == State.READY) remove()
  }

  /** The page as it is on the screen, point for point. [then]: it lies over everything now. */
  private fun picture(activity: Activity, at: Int, then: () -> Unit = {}) {
    val window = activity.window ?: return
    val page = window.peekDecorView() ?: return
    if (Build.VERSION.SDK_INT < 26 || page.width <= 0) return
    painter.execute {
      val copy = runCatching { Bitmap.createBitmap(page.width, page.height, Bitmap.Config.ARGB_8888) }.getOrNull() ?: return@execute
      runCatching {
        PixelCopy.request(window, copy, { result ->
          if (result == PixelCopy.SUCCESS && at == turn) painter.execute {
            // On the graphics chip before it is drawn: the first picture is then as quick as any other.
            val fast = runCatching { copy.copy(Bitmap.Config.HARDWARE, false) }.getOrNull() ?: copy
            main.post { if (at == turn && (state == State.READY || (growing || state == State.PEEK) && SystemClock.uptimeMillis() - began < tune(activity).optLong("late", LATE))) { view?.shows(fast); then() } }
          }
        }, main)
      }
    }
  }

  private fun read(own: Context, at: Int) = worker.execute {
    // Those in sight first; the older ones follow while the first come in.
    val few = runCatching { RecentList.read(own, 4) }.onFailure { Log.w(TAG, "recents: no list (${it.javaClass.simpleName})") }.getOrDefault(emptyList())
    main.post { if (at == turn) { list = few; if (waiting) { waiting = false; rise() } } }
    val all = runCatching { RecentList.read(own) }.getOrDefault(few)
    main.post { if (at == turn) { list = all; if (state == State.OPEN) view?.more(all) } }
  }

  /** The finger is on its way up: from now on this lies over everything. */
  private fun peek() {
    if (state != State.READY) return
    state = State.PEEK
    began = SystemClock.uptimeMillis()
    guessed = true
    main.removeCallbacks(unused)
    OwnScreens.strip?.curtain(true)
    val own = service ?: return
    val t = tune(own)
    Log.w(TAG, "recents: up from the edge, picture ${view?.hasHome}")
    main.postDelayed(goesBack, t.optLong("wait", 80))
    main.postDelayed(rested, t.optLong("hold", 380))
  }

  private val goesBack = Runnable { if (state == State.PEEK) view?.recede(0.85f) }

  /** Lifted before it had rested. */
  private fun giveUp() {
    if (!fromHome && over != null) return homeward()
    state = State.LEAVES
    // The apps may only be read by now: they are not to come up any more.
    waiting = false
    main.removeCallbacks(goesBack)
    main.removeCallbacks(rested)
    val at = turn
    view?.comeBack { if (at == turn) fade(110) }
    main.postDelayed({ if (at == turn) remove() }, 900)
  }

  private var waiting = false

  /** The finger rests: the cards come. */
  private fun rise() {
    val apps = list ?: fresh?.takeIf { fromHome }
    if (apps == null) { waiting = true; return }
    state = State.OPEN
    signed = false
    opened = SystemClock.uptimeMillis()
    Log.w(TAG, "recents: ${apps.size} cards ${opened - began} ms after the finger, home screen behind them ${view?.hasHome}")
    main.removeCallbacks(goesBack)
    if (over != null && shownAt == 0L) service?.let(::shows)
    view?.list(apps, rise = true)
    quietly = HomeEdge.taken
    if (quietly) {
      // The phone knows of no finger: nothing of its own will come in between.
      guessed = false
      touchable(true)
      main.postDelayed(summon, 750)
      return
    }
    touchable(false)
    val at = turn
    // The phone has done by then what it does with the finger: Back is for this list now.
    main.postDelayed({ if (at == turn && state == State.OPEN) touchable(true) }, 700)
  }

  // ---- Opened by the phone, or by the launcher itself ----

  /** The phone's own list has opened. True: this one lies over it, or will at once. */
  fun phoneOpened(own: LockScreenService): Boolean {
    if (SystemClock.uptimeMillis() < pausedUntil) return true
    if (!works(own)) return false
    // Straight from the home screen: its picture lies over the phone's cards at once, and ours rise out of it.
    if (state == State.LEAVES && signed) remove()
    if (state == State.AWAY && SystemClock.uptimeMillis() - goneAt >= 450 || state == State.READY && fromHome) homeNow()?.let { cover(it, "the phone's own list", sure = true) }
    // Out of an app, with a finger that the phone has kept: that app's picture is ready.
    if (state == State.READY && over != null && SystemClock.uptimeMillis() - lostAt < LOST_MS) peekApp(own)
    if (state == State.PEEK || state == State.OPEN) {
      Log.w(TAG, "recents: the phone's own is open too, ${SystemClock.uptimeMillis() - began} ms after the finger")
      beneath = true
      guessed = false
      main.removeCallbacks(nothing)
      main.removeCallbacks(noList)
      if (state == State.PEEK) { main.removeCallbacks(rested); rise() }
      touchable(true)
      return true
    }
    if (growing) remove()
    // The phone's own tells of itself once more as this one goes.
    if (state == State.LEAVES || SystemClock.uptimeMillis() - goneAt < 450) { lookAgain(own); return true }
    if (state == State.READY) remove()
    return open(own, home = false)
  }

  /** When the launcher itself last had a finger on it: what comes after that was asked for there. */
  private var asked = 0L
  fun noteTouch() { asked = SystemClock.uptimeMillis() }

  /** The home screen, as long as it is in front, or was a moment ago. */
  private var homeGone = 0L
  private fun homeNow(): Activity? =
    if (atHome()) OwnScreens.front else OwnScreens.homePage?.takeIf { OwnScreens.front == null && SystemClock.uptimeMillis() - homeGone < 900 }

  /**
   * The home screen goes, and no finger was seen on it: as a rule the phone's own list is on its way. A picture of the home
   * screen lies over everything from this moment, so that nothing is seen of the phone's cards until ours rise out of it.
   * Where something else came after all, the picture goes softly after a third of a second.
   */
  fun homeLeft(activity: Activity) {
    HomeEdge.off()
    homeGone = SystemClock.uptimeMillis()
    rests(1100)
    cover(activity, "it has paused")
  }

  /** It loses the focus before it pauses, and before anything of the phone's list is seen. */
  fun homeFocus(activity: Activity, has: Boolean) {
    if (!has) {
      if (OwnScreens.front === activity && LockScreenService.instance?.let { tune(it).optBoolean("focus", true) } == true) cover(activity, "it lost the focus")
    } else {
      if (state == State.PEEK && signed) nothing.run()
      rests()
    }
  }

  /**
   * [sure]: the phone's list is there. Else it is only a sign, and what has come is looked at until that is known; the picture
   * looks like the home screen itself meanwhile.
   */
  private fun cover(activity: Activity, why: String, sure: Boolean = false) {
    val own = LockScreenService.instance ?: return
    val now = SystemClock.uptimeMillis()
    val blind = state == State.READY && fromHome && (sure || now - lostAt < LOST_MS && asked < lostAt)
    if (state != State.AWAY && !blind || now < pausedUntil || !sure && !blind && now - asked < 1200) return
    if (!RecentsOverride.isOn(own) || !tune(own).optBoolean("own", true) || !tune(own).optBoolean("cover", true)) return
    if (locked(own) || own.getSystemService(android.os.PowerManager::class.java)?.isInteractive != true) return
    val page = activity.window?.peekDecorView() ?: return
    if (page.height < page.width) return
    if (!blind) prepare(own, activity)
    if (state != State.READY) return
    main.removeCallbacks(unused)
    state = State.PEEK
    signed = true
    began = now
    guessed = true
    val v = view
    v?.alpha = 1f
    if (v != null && !v.hasHome) ahead?.let(v::shows)
    if (sure && v != null && !v.hasHome) v.hides()
    OwnScreens.strip?.curtain(true)
    Log.w(TAG, "recents: the home screen went without a finger on it: $why, picture ${v?.hasHome}, blind $blind")
    if (!sure) looks(own, turn, tune(own).optLong("look", 700))
  }

  /** The phone's own launcher, of which the list of recent apps is a part. */
  private fun isPhones(name: String, own: Context) = name != own.packageName && (name == PhoneList.name || name.contains("launcher") || name.contains("recents"))

  /** What has come in front of the home screen. */
  private fun top(own: LockScreenService): Pair<String?, Boolean> = runCatching {
    val all = own.windows
    val app = all.filter { it.type == AccessibilityWindowInfo.TYPE_APPLICATION }.maxByOrNull { it.layer }?.root?.packageName?.toString()
    app to all.any { it.type == AccessibilityWindowInfo.TYPE_SYSTEM && it.isFocused }
  }.getOrDefault(null to false)

  private fun looks(own: LockScreenService, at: Int, most: Long) {
    if (at != turn || state != State.PEEK || !signed) return
    eyes.execute {
      val (name, panel) = top(own)
      main.post {
        if (at != turn || state != State.PEEK || !signed) return@post
        val since = SystemClock.uptimeMillis() - began
        when {
          name != null && isPhones(name, own) -> if (since > 180) phoneOpened(own) else main.postDelayed({ looks(own, at, most) }, 40)
          panel || name != null && name != own.packageName || since > most -> nothing.run()
          else -> main.postDelayed({ looks(own, at, most) }, 40)
        }
      }
    }
  }

  /** A window came over the home screen. Some phones never name their list so that it can be known by that. */
  private var looking = false
  fun windowCame(own: LockScreenService) {
    if (looking || state != State.AWAY || !atHome() || SystemClock.uptimeMillis() - asked < 1200 || OwnScreens.front?.hasWindowFocus() != false || !works(own) || !RecentsOverride.isOn(own)) return
    looking = true
    eyes.execute {
      val (name, _) = top(own)
      main.post {
        looking = false
        if (state == State.AWAY && atHome() && !locked(own) && name != null && isPhones(name, own)) phoneOpened(own)
      }
    }
  }

  private val nothing: Runnable = Runnable { if (state == State.PEEK) { state = State.LEAVES; waiting = false; fade(120) } }

  /**
   * The phone's list says that it opens while ours is on its way out, or has just gone: mostly the one that goes. Wanted
   * again at once it is a new one, and would stay in front.
   */
  private var doubts = 0
  private fun lookAgain(own: LockScreenService, looks: Int = 0, mine: Int = ++doubts) {
    main.postDelayed({
      if (mine != doubts) return@postDelayed
      if (state == State.LEAVES && looks < 8) return@postDelayed lookAgain(own, looks + 1, mine)
      if (state != State.AWAY || OwnScreens.front != null || locked(own)) return@postDelayed
      val front = runCatching { own.windows.filter { it.type == android.view.accessibility.AccessibilityWindowInfo.TYPE_APPLICATION }.maxByOrNull { it.layer }?.root?.packageName?.toString() }.getOrNull()
      if (front == null || front != PhoneList.name) return@postDelayed
      Log.w(TAG, "recents: the phone's own is still there")
      open(own, home = false)
    }, 180)
  }

  /** Asked for on the home screen, by a swipe up that rests or by its button. */
  fun ask(): Boolean {
    val own = LockScreenService.instance ?: return false
    if (!works(own) || locked(own)) return false
    main.post { if (state == State.AWAY || state == State.READY) { if (state == State.READY) remove(); open(own, home = true) } }
    return true
  }

  private fun open(own: LockScreenService, home: Boolean): Boolean {
    if (!add(own)) return false
    val at = turn
    val v = view ?: return false
    state = State.PEEK
    guessed = false
    began = SystemClock.uptimeMillis()
    opened = began
    beneath = !home
    fromHome = home
    if (home) OwnScreens.strip?.curtain(true) else {
      // Quickly over the phone's own cards, which are in the same places.
      v.alpha = 0f
      main.postDelayed({ if (at == turn && isUp) OwnScreens.strip?.curtain(true) }, 50)
      v.hides()
      v.animate().alpha(1f).setDuration(QUICKLY).start()
      fresh?.let { apps ->
        state = State.OPEN
        list = apps
        v.list(apps, rise = false)
        touchable(true)
        worker.execute {
          val all = runCatching { RecentList.read(own) }.getOrDefault(apps)
          main.post { if (at == turn && state == State.OPEN) v.more(all) }
        }
        return true
      }
    }
    worker.execute {
      val few = runCatching { RecentList.read(own, 4) }.getOrDefault(emptyList())
      main.post {
        if (at != turn || state != State.PEEK) return@post
        state = State.OPEN
        list = few
        v.list(few, rise = true)
        touchable(true)
      }
      val all = runCatching { RecentList.read(own) }.getOrDefault(few)
      main.post { if (at == turn && state == State.OPEN) v.more(all) }
    }
    return true
  }

  // ---- The window ----

  private fun params(own: LockScreenService, flags: Int): WindowManager.LayoutParams {
    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      flags or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS or
        WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
      // Never solid for Android: what lies under it stays awake.
      PixelFormat.TRANSLUCENT,
    )
    params.title = "PhoneThemesRecents"
    params.windowAnimations = 0
    if (Build.VERSION.SDK_INT >= 30) {
      params.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
      params.fitInsetsTypes = 0
      if (RecentList.options(own).optBoolean("fastScreen", true)) own.getSystemService(android.hardware.display.DisplayManager::class.java)?.getDisplay(Display.DEFAULT_DISPLAY)?.let { display ->
        val now = display.mode
        params.preferredRefreshRate = display.supportedModes.filter { it.physicalWidth == now.physicalWidth && it.physicalHeight == now.physicalHeight }.maxOf { it.refreshRate }
      }
    } else if (Build.VERSION.SDK_INT >= 28) params.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
    return params
  }

  private const val STILL = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE

  private fun add(own: LockScreenService): Boolean {
    remove()
    val o = RecentList.options(own)
    val pace = when (o.optString("movement")) { "softest" -> 0.8f; "quick" -> 1.3f; else -> 1f } * tune(own).optDouble("pace", 1.0).toFloat()
    val corner = when (o.optString("iconShape")) { "circle" -> 0.5f; "rounded" -> 0.32f; "square" -> 0.06f; else -> 0.22f }
    val calm = Build.VERSION.SDK_INT >= 26 && !android.animation.ValueAnimator.areAnimatorsEnabled()
    val v = RecentsView(own, this, corner, pace, calm)
    v.ground = RecentsOverride.softGround(own)
    v.colours = RecentsOverride.colours(own)
    v.line = line(own)
    return runCatching {
      own.getSystemService(WindowManager::class.java).addView(v, params(own, STILL))
      view = v
      service = own
      turn++
      // Asked for before it has the say over Android's own bar: that one came up under ours for a moment else.
      if (Build.VERSION.SDK_INT >= 30 && OwnScreens.strip?.working == true) v.windowInsetsController?.hide(WindowInsets.Type.statusBars())
      if (Build.VERSION.SDK_INT >= 33) runCatching {
        v.findOnBackInvokedDispatcher()?.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, back as OnBackInvokedCallback)
      }
      true
    }.onFailure { Log.w(TAG, "recents: couldn't be shown (${it.javaClass.simpleName})") }.getOrDefault(false)
  }

  private val back: Any? = if (Build.VERSION.SDK_INT >= 33) OnBackInvokedCallback { view?.backOut() } else null

  /** The phone's line at the foot, where it shows one: this window lies over it, and it is not to blink. */
  private fun line(own: Context): RectF? {
    if (Build.VERSION.SDK_INT < 30 || Settings.Secure.getInt(own.contentResolver, "navigation_mode", 0) != 2) return null
    val d = own.resources.displayMetrics.density
    val screen = own.getSystemService(WindowManager::class.java).maximumWindowMetrics
    val foot = screen.windowInsets.getInsetsIgnoringVisibility(WindowInsets.Type.navigationBars()).bottom / d
    if (foot < 8 || foot > 32) return null
    val w = screen.bounds.width() / d
    val h = screen.bounds.height() / d
    return RectF(w / 3, h - 10.5f, w * 2 / 3, h - 7f)
  }

  /** [keys]: Back is told to it too. */
  private fun touchable(keys: Boolean) {
    val v = view ?: return
    val own = service ?: return
    runCatching {
      own.getSystemService(WindowManager::class.java).updateViewLayout(
        v, params(own, if (keys) WindowManager.LayoutParams.FLAG_ALT_FOCUSABLE_IM else WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE),
      )
      if (!keys) return@runCatching
      v.requestFocus()
      // Android's own bar would come back with the say over it, under ours.
      if (Build.VERSION.SDK_INT >= 30 && OwnScreens.strip?.working == true) v.windowInsetsController?.hide(WindowInsets.Type.statusBars())
    }
  }

  private fun still() {
    val v = view ?: return
    val own = service ?: return
    runCatching { own.getSystemService(WindowManager::class.java).updateViewLayout(v, params(own, STILL)) }
  }

  private fun fade(time: Long) {
    val v = view ?: return
    val at = turn
    OwnScreens.strip?.curtain(false)
    v.animate().alpha(0f).setDuration(time).withEndAction { if (at == turn) remove() }.start()
    main.postDelayed({ if (at == turn) remove() }, time + 400)
  }

  private fun remove() {
    listOf(unused, goesBack, rested, late, nothing, summon, noList).forEach(main::removeCallbacks)
    turn++
    waiting = false
    val bySign = signed
    signed = false
    over = null
    whole = null
    quietly = false
    summoned = 0L
    val v = view
    val was = state
    view = null
    list = null
    expected = null
    state = State.AWAY
    if (v != null) {
      // One that came on a mere sign has shown nothing of a list.
      if (was != State.READY && !growing && !bySign) goneAt = SystemClock.uptimeMillis()
      growing = false
      runCatching { service?.getSystemService(WindowManager::class.java)?.removeViewImmediate(v) }
      runCatching { OwnScreens.strip?.curtain(false) }
    }
  }

  // ---- The way out ----

  private fun atHome() = OwnScreens.front?.javaClass?.simpleName == "MainActivity"

  private fun goHome(page: String? = null, quiet: Boolean = true) {
    val own = service ?: return
    runCatching {
      own.startActivity(
        Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).setPackage(own.packageName)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION)
          .putExtra(QUIET, quiet).apply { if (page != null) putExtra(PAGE, page) },
        ActivityOptions.makeCustomAnimation(own, 0, 0).toBundle(),
      )
    }.onFailure { Log.w(TAG, "recents: not home (${it.javaClass.simpleName})") }
  }

  /** The cards go, and the home screen is there again. */
  override fun leave() = leaveTo(null)

  private fun leaveTo(page: String?) {
    if (state == State.PEEK) return giveUp()
    if (state != State.OPEN) return
    state = State.LEAVES
    still()
    view?.sink()
    if (atHome() && !beneath && page == null) return clear()
    // It takes a moment until the home screen has drawn itself under this one.
    expected = HOME
    goHome(page, quiet = fromHome || page != null)
    if (atHome()) ownCame() else main.postDelayed(late, 900)
  }

  private fun clear() {
    val at = turn
    main.removeCallbacks(late)
    OwnScreens.strip?.curtain(false)
    view?.clear { if (at == turn) remove() }
    main.postDelayed({ if (at == turn) remove() }, 1500)
  }

  /** The home screen is in front again. */
  fun ownCame() {
    val screen = OwnScreens.front ?: return
    if (atHome()) {
      HomeEdge.on(screen)
      rests()
    } else {
      stirs()
      if (state == State.PEEK && signed) nothing.run()
    }
    if (state == State.PEEK && over != null && atHome()) {
      // The phone went home with the finger that it took. It shows the home screen for a moment on the way to its list too.
      main.removeCallbacks(noList)
      main.postDelayed(noList, if ((push?.speed ?: 0f) < FAST) 0 else 280)
      return
    }
    if (state == State.LEAVES && expected == HOME && atHome()) {
      expected = null
      val at = turn
      // Drawn is not yet seen: out of an app the home screen needs a few pictures more, and is black until then.
      whenDrawn(screen) { if (fromHome) { if (at == turn) clear() } else main.postDelayed({ if (at == turn) clear() }, slowly(screen, 50)) }
    } else if (state == State.LEAVES && expected == RecentsOverride.DIALER && screen.javaClass.simpleName == "DialerActivity") {
      val at = turn
      whenDrawn(screen) { if (at == turn) filledIn(screen, at) }
    } else if (growing && atHome()) fade(140) // back already, before the app was there
    else if (state == State.OPEN && !atHome()) other()
  }

  private val noList = Runnable { homeward() }

  /** The phone app of the launcher draws its page a moment after its window is there. */
  private fun filledIn(screen: Activity, at: Int, looks: Int = 0) {
    if (at != turn) return
    val page = screen.findViewById<android.view.ViewGroup>(android.R.id.content)
    var root: android.view.View? = page
    repeat(3) { root = (root as? android.view.ViewGroup)?.getChildAt(0) }
    if (root != null && root!!.height > 0 || looks > 24) return came()
    main.postDelayed({ filledIn(screen, at, looks + 1) }, 40)
  }

  // ---- An app opened on the home screen ----

  /**
   * It comes out of its icon and fills the screen on a spring, over whatever the phone itself does meanwhile (ColorOS pushes
   * the home screen aside and lets black be seen between the two, whatever it is asked for). [icon]: in pixels. [start] opens
   * it, without a movement of the phone's own. False: the phone's own way, please.
   */
  fun grow(screen: Activity, name: String, own: Boolean, icon: Rect, start: () -> Boolean): Boolean? {
    val service = LockScreenService.instance ?: return null
    val t = tune(service)
    val calm = Build.VERSION.SDK_INT >= 26 && !android.animation.ValueAnimator.areAnimatorsEnabled()
    if (!t.optBoolean("grow", true) || calm || state == State.OPEN || state == State.PEEK || locked(service) || OwnScreens.strip?.working != true) return null
    val page = screen.window?.peekDecorView() ?: return null
    if (page.height < page.width || page.width <= 0 || icon.width() <= 0) return null
    if (Build.VERSION.SDK_INT >= 24 && screen.isInMultiWindowMode) return null
    val app = RecentList.one(service, name) ?: return null
    if (!add(service)) return null
    val v = view ?: return null
    val d = service.resources.displayMetrics.density
    growing = true
    state = State.LEAVES
    expected = name
    arrived = false
    told = false
    askedAt = 0L
    filled = false
    beneath = false
    began = SystemClock.uptimeMillis()
    val at = turn
    v.page = OwnScreens.strip?.colourOf(name) ?: 0
    v.line = null
    // The bar stays above it.
    OwnScreens.strip?.over()
    // Android lays its own movement under this, a page from the right, whatever it is asked for: not before the home screen's
    // picture hides all of that. It takes a few hundredths of a second, and is not waited for much longer.
    var asked = false
    val go = {
      if (!asked && at == turn) {
        asked = true
        askedAt = SystemClock.uptimeMillis()
        val started = runCatching(start).onFailure { Log.w(TAG, "opening: ${it.javaClass.simpleName}") }.getOrDefault(false)
        if (started) main.postDelayed(late, slowly(service, t.optLong("most", 1500))) else {
          v.goBack { if (at == turn) remove() }
          main.postDelayed({ if (at == turn) remove() }, 900)
        }
      }
    }
    picture(screen, at) { v.postOnAnimation { main.post(go) } }
    main.postDelayed(go, t.optLong("cover", 140))
    v.grow(app, RectF(icon.left / d, icon.top / d, icon.right / d, icon.bottom / d)) { if (at == turn) { filled = true; if (arrived) fade(170) } }
    main.postDelayed({ if (at == turn) runCatching { OwnScreens.strip?.lands(name, null) } }, t.optLong("lands", 230))
    return true
  }

  private fun whenDrawn(screen: Activity, then: () -> Unit) {
    val page = screen.window?.peekDecorView()
    if (Build.VERSION.SDK_INT >= 29 && page != null && page.isAttachedToWindow) {
      page.viewTreeObserver.registerFrameCommitCallback { main.post(then) }
      page.invalidate()
    } else main.postDelayed(then, 60)
  }

  /** It never told: it is there all the same, or never comes. */
  private val late = Runnable { if (state == State.LEAVES) { if (expected == HOME) clear() else { arrived = true; if (filled) fade(180) } } }

  /**
   * A press of Home. Just after a finger that rested too shortly for the phone, it is the phone's word for "a flick": but
   * the cards have come, and are what was wanted.
   */
  fun homePressed() {
    if (state == State.PEEK) return giveUp()
    if (growing) return fade(140)
    if (state != State.OPEN) return
    val since = SystemClock.uptimeMillis() - began
    if (guessed && since in KEEP) return
    leave()
  }

  override fun open(app: Recent) {
    if (state != State.OPEN) return
    val own = service ?: return
    val v = view ?: return
    val card = v.cardOf(app) ?: return
    val intent = RecentList.opener(own, app.name)
    if (intent == null) { feel("no"); return v.say("This app can’t be opened") }
    feel("tap")
    state = State.LEAVES
    expected = app.name
    arrived = false
    told = false
    askedAt = 0L
    filled = false
    val at = turn
    still()
    if (app.name == over && quietly && !beneath) {
      // It is still there, just under this: nothing has to be opened.
      main.removeCallbacks(summon)
      v.fill(card) { if (at == turn) fade(90) }
      main.postDelayed({ if (at == turn) runCatching { OwnScreens.strip?.curtain(false) } }, 170)
      main.postDelayed({ if (at == turn) remove() }, slowly(own, 1300))
      return
    }
    v.fill(card) { if (at == turn) { filled = true; if (arrived) fade(150) } }
    // The bar is that of the app as its picture reaches it.
    main.postDelayed({ if (at == turn) runCatching { OwnScreens.strip?.lands(app.name, intent.component?.className) } }, 170)
    // All of the screen at once: asked for no movement at all, Android would play its own, a page from the right.
    askedAt = SystemClock.uptimeMillis()
    val started = runCatching { own.startActivity(intent, Launching.whole(v).toBundle()) }.onFailure { Log.w(TAG, "recents: not opened (${it.javaClass.simpleName})") }.isSuccess
    main.postDelayed(late, if (started) slowly(own, 1300) else 200)
  }

  private fun came() {
    if (state != State.LEAVES || arrived || told) return
    told = true
    main.removeCallbacks(late)
    val at = turn
    // Its first picture is on the screen a moment after its word; an app's that Android opens, once it has moved it there. Gone
    // sooner, this would let what lies behind be seen in between.
    val stay = service?.takeIf { askedAt > 0 }?.let { askedAt + slowly(it, STAYS) - SystemClock.uptimeMillis() } ?: 0L
    main.postDelayed({
      if (at == turn && state == State.LEAVES) {
        arrived = true
        if (filled) fade(150)
      }
    }, maxOf(70L, stay))
  }

  /** So long, and longer on a very slow phone (`patience`). */
  private fun slowly(context: Context, time: Long) = (time * tune(context).optDouble("patience", 1.0)).toLong()

  /** Another window came to the front, says Android. */
  fun window(from: String, own: LockScreenService) {
    if (!atHome() && !isUp && from != "com.android.systemui" && !isPhones(from, own)) stirs()
    if (state == State.LEAVES) {
      if (from == expected || expected == "") came()
      return
    }
    if (state != State.OPEN && state != State.PEEK) return
    if (from == own.packageName || from == "android" || from == "com.android.systemui" || from == PhoneList.name) return
    // The phone's own list on its way, that this one has asked for.
    if (summoned != 0L && SystemClock.uptimeMillis() - summoned < 2500 && (from.contains("launcher") || from.contains("recents"))) return
    // Its own page, or only something of an app that lies behind?
    val at = turn
    main.postDelayed({
      if (at != turn || state != State.OPEN) return@postDelayed
      val front = runCatching { own.windows.filter { it.type == android.view.accessibility.AccessibilityWindowInfo.TYPE_APPLICATION }.maxByOrNull { it.layer }?.root?.packageName?.toString() }.getOrNull()
      if (front == from) other()
    }, 160)
  }

  /** A call, an alarm: something else is on the screen now. */
  private fun other() {
    if (state != State.OPEN) return
    Log.w(TAG, "recents: something else came to the front")
    state = State.LEAVES
    still()
    fade(160)
  }

  /** The screen goes off, or turns: gone at once, and nothing of the phone's own is left open. */
  fun drop() {
    HomeEdge.off()
    if (state == State.AWAY) return
    if (state == State.OPEN && !atHome()) goHome()
    remove()
  }

  private fun locked(own: Context) = own.getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true

  // ---- What is chosen ----

  override fun touched() {
    if (guessed && state == State.OPEN) { guessed = false; touchable(true) }
  }

  override fun feel(kind: String) {
    val own = service ?: return
    val how = RecentList.options(own).optString("vibration", "soft")
    if (how != "off") Feel.play(own, view, kind, how == "strong")
  }

  override fun closed(apps: List<Recent>) {
    kept = null
    val own = service ?: return
    val v = view
    val all = v != null && v.cards.none { !it.gone && it.app !in apps }
    worker.execute { RecentList.close(own, apps.map { it.name }) }
    phones { if (all && apps.size > 1 && PhoneList.closeAll(own)) return@phones; apps.take(6).forEach { PhoneList.close(own, it.label) } }
  }

  override fun locked(app: Recent, on: Boolean) {
    kept = null
    val own = service ?: return
    worker.execute { RecentList.lock(own, app.name, on) }
    // The phone's cleaner only heeds its own lock.
    phones { PhoneList.menu(own, app.label, if (on) "Lock" else "Unlock") }
  }

  override fun chosen(app: Recent, deed: Deed) {
    if (deed == Deed.HIDE) kept = null
    val own = service ?: return
    when (deed) {
      Deed.HIDE -> {
        worker.execute { RecentList.hide(own, app.name, app.hidden) }
        phones { PhoneList.menu(own, app.label, if (app.hidden) "Hide content" else "Show content") }
      }
      Deed.INFO -> page(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", if (app.name == RecentsOverride.DIALER) own.packageName else app.name, null)))
      Deed.MANAGE -> leaveTo("recents")
      Deed.FLOAT -> float(own, app)
      Deed.SPLIT -> split(own, app)
      Deed.LOCK -> {}
    }
  }

  /** One of Android's pages. */
  private fun page(intent: Intent) {
    val own = service ?: return
    if (state != State.OPEN) return
    state = State.LEAVES
    expected = ""
    arrived = false
    told = false
    askedAt = SystemClock.uptimeMillis()
    filled = true
    still()
    val v = view ?: return
    v.sink()
    runCatching { own.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), Launching.whole(v).toBundle()) }
    main.postDelayed(late, slowly(own, 1100))
  }

  private fun float(own: LockScreenService, app: Recent) {
    val v = view ?: return
    val card = v.cardOf(app) ?: return
    val at = turn
    v.shrink(card)
    phones {}
    AppWindows.float(own, app, beneath) { ok ->
      if (at != turn) return@float
      if (ok) {
        state = State.LEAVES
        still()
        fade(200)
      } else {
        v.again()
        feel("no")
        v.say("Your phone doesn’t allow this for ${app.label}", 3200)
      }
    }
  }

  private fun split(own: LockScreenService, app: Recent) {
    val v = view ?: return
    val at = turn
    // The phone's own way first: it opens its own page for the other half, which is not to be covered.
    phones {}
    if (beneath) return PhoneList.run {
      pausedUntil = SystemClock.uptimeMillis() + 1500
      val ok = PhoneList.menu(own, app.label, "Split")
      main.post {
        if (at != turn || state != State.OPEN) return@post
        if (ok) {
          pausedUntil = SystemClock.uptimeMillis() + 20_000
          state = State.LEAVES
          still()
          v.sink()
          fade(220)
        } else {
          pausedUntil = 0
          v.cardOf(app)?.let(v::pick)
        }
      }
    }
    v.cardOf(app)?.let(v::pick)
  }

  override fun paired(first: Recent, second: Recent) {
    val own = service ?: return
    val v = view ?: return
    if (state != State.OPEN) return
    val card = v.cardOf(second) ?: return
    feel("tap")
    state = State.LEAVES
    expected = "/"
    arrived = false
    told = false
    askedAt = 0L
    filled = false
    still()
    pausedUntil = SystemClock.uptimeMillis() + 5000
    val at = turn
    v.fill(card) {}
    AppWindows.pair(own, first, second) { ok ->
      if (at == turn) { filled = true; fade(200) }
      if (!ok) AppWindows.tell(own, "Your phone doesn’t split the screen for these two apps")
    }
  }

  private const val HOME = "home"
  /** The least the edge is wide, in dp. */
  private const val ZONE = 24f
  /** This far up (dp), and it is on its way. The phone takes the finger a little later. */
  private const val START = 5f
  private const val REST = 260L
  /** The finger is taken from the phone as soon as it goes up at all: its launcher takes it for itself after some 11 dp. */
  private const val TAKE = 1.4f
  /** As fast as this (dp a second, upwards) it is a flick home. */
  private const val FAST = -1100f
  /** A picture that comes later than this would only be seen to come. */
  private const val LATE = 110L
  /** How long Android takes from being asked for an app until that is on the screen, in ms. */
  private const val STAYS = 430L
  private const val QUICKLY = 60L
  /** A finger that the phone took at once: how long what was made ready for it is kept. */
  private const val LOST_MS = 2600L
  private val KEEP = 620L..1700L
}

/** Whole pictures of the launcher's own phone app, for its card: it has just been left. */
internal fun pictureOwn(activity: Activity) {
  if (Build.VERSION.SDK_INT < 26) return
  val window = activity.window ?: return
  val page = window.peekDecorView() ?: return
  if (page.width <= 0 || !page.isAttachedToWindow || RecentList.isHidden(activity, RecentsOverride.DIALER)) return
  val (w, h) = AppPictures.size(page.width, page.height)
  runCatching {
    val copy = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
    PixelCopy.request(window, Rect(0, 0, page.width, page.height), copy, { if (it == PixelCopy.SUCCESS) AppPictures.put(RecentsOverride.DIALER, copy) }, Handler(Looper.getMainLooper()))
  }
}
