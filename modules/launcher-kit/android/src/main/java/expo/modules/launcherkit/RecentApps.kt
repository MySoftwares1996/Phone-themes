package expo.modules.launcherkit

import android.app.Activity
import android.app.ActivityOptions
import android.app.KeyguardManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.BitmapFactory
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
import java.io.ByteArrayOutputStream
import java.util.concurrent.Executors
import kotlin.math.abs

/**
 * The launcher's own recent apps, over everything, drawn by the accessibility service. A page of the home screen came too
 * late: the phone showed its own list first, for a third of a second. This one lies on top from the moment a finger leaves
 * the bottom edge of the home screen, at first as a picture of that very screen, so that nothing is seen of the change;
 * and over any other app from the moment a finger leaves its foot. The phone's own list is opened under it, unseen, only where it
 * is needed: it can do what no other app may do (PhoneList).
 *
 * No phone lets an app switch its own list off, and each takes the finger in another way. So there are several signs that a list is
 * wanted, the first of which counts: the finger at the foot (HomeEdge), Android's word that its panels are to close, the home screen
 * that loses the focus or pauses, a window of the phone's launcher in front, and at last that list's own word.
 */
internal object RecentApps : RecentsView.Owner {
  /** With a Home press of our own: the page is to stay as it is. */
  const val QUIET = "phonethemes.quiet"
  /** With one that this list lies over: nobody has pressed Home. */
  const val UNSEEN = "phonethemes.unseen"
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
  /** When the phone's own list was last asked for from here, to lie under this one, and when it has told that it is there. */
  @Volatile private var called = 0L
  @Volatile private var cameAt = 0L
  private val waits get() = called != 0L && cameAt < called && SystemClock.uptimeMillis() - called < 6000
  /** What is not to happen before that list is there: it would come over it. */
  private var held: (() -> Unit)? = null
  /** Asked for by the phone's own button, or by one of ours: no finger is under way. */
  private var pressed = false
  /** The home screen has been laid under this one, so that the app in front has its rest. */
  private var lulled = false
  /** What this list was last left for, an app or home, and when. */
  private var leftFor: String? = null
  private var leftAt = 0L
  private var brought = 0

  /** Up on a mere sign: neither a finger nor the phone has told of the list yet. */
  @Volatile private var signed = false
  /** What is up on a sign has begun to move: the phone's launcher follows a finger. */
  private var moved = false
  /** When the phone's launcher said so, and when a finger was last seen to go along the line, from app to app. */
  private var signedAt = 0L
  private var sideways = 0L
  /** The phone took the finger for itself as it came down: then. */
  private var lostAt = 0L
  /** Out of another app, or out of a page of ours that is not the home screen. */
  private var fromApp = false

  val isUp get() = state == State.PEEK || state == State.OPEN

  private fun tune(context: Context) = RecentList.tune(context)

  /** Whether it takes the place of the page drawn in JavaScript. */
  fun works(context: Context): Boolean = LockScreenService.instance != null && tune(context).optBoolean("own", true)

  // ---- The finger at the bottom edge of the home screen ----

  private class Watch(val x: Float, val y: Float, val wide: Int, val tall: Int) {
    var ours = false
    /** It goes along the edge, and the phone may know nothing of it. */
    var along = false
    /** Heard only from somewhere on its way: the page knows it not at all. */
    var adopted = false
    var still = 0f
    var stillSince = 0L
  }
  private var watch: Watch? = null
  /** The phone took this one away; it is followed all the same, and may be heard of again (HomeEdge). */
  private var parked: Watch? = null
  /** This one came down above the part of the phone: how far from the foot, in dp. */
  private var above = 0f
  /** When a finger was last heard that may become the list, and whether one is heard just now. */
  private var fingerAt = 0L
  private val hearsOne get() = (watch != null || push?.blind == false) && SystemClock.uptimeMillis() - fingerAt < 700

  /** The part of the screen at its foot where the phone waits for its own swipe. */
  fun zone(activity: Activity): Float {
    val d = activity.resources.displayMetrics.density
    val own = if (Build.VERSION.SDK_INT >= 30) activity.window.peekDecorView()?.rootWindowInsets?.getInsetsIgnoringVisibility(WindowInsets.Type.mandatorySystemGestures())?.bottom ?: 0 else 0
    return maxOf(own.toFloat(), ZONE * d, higher(activity) * d) + 2 * d
  }

  /** So far up (dp) this phone was seen to take a finger, though it says that its part is less. */
  private var highest = -1f
  fun higher(own: Context): Float {
    if (highest < 0) highest = own.getSharedPreferences("launcherkit_recents", Context.MODE_PRIVATE).getFloat("zone", 0f)
    return highest
  }
  private fun learnZone(own: Context, dp: Float) {
    if (dp <= higher(own)) return
    highest = dp.coerceAtMost(HIGHEST)
    Log.w(TAG, "recents: this phone takes a finger $dp dp above the foot")
    own.getSharedPreferences("launcherkit_recents", Context.MODE_PRIVATE).edit().putFloat("zone", highest).apply()
  }

  fun atEdge(activity: Activity, e: MotionEvent) = (activity.window?.peekDecorView()?.height ?: 0).let { it > 0 && e.rawY >= it - zone(activity) }

  /**
   * Every touch on the home screen comes by here first. True: it belongs to the list now, and [stop] was called, so that
   * the page lets go of it. The phone takes the finger away from the page after a few millimetres (CANCEL); from then on only
   * time tells whether it rests or was a flick, for which the phone says "home".
   */
  fun finger(activity: Activity, e: MotionEvent, stop: () -> Unit): Boolean {
    val d = activity.resources.displayMetrics.density
    fingerAt = SystemClock.uptimeMillis()
    when (e.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        watch = null
        parked = null
        above = 0f
        val page = activity.window?.peekDecorView() ?: return false
        if (page.height < page.width) return false
        if (e.rawY < page.height - zone(activity)) {
          // Not at the sides, where Back begins.
          above = ((page.height - e.rawY) / d).takeIf { it < HIGHEST && e.rawX / d > 44 && (page.width - e.rawX) / d > 44 } ?: 0f
          return false
        }
        if (HomeEdge.heardAt < SystemClock.uptimeMillis() - 200) HomeEdge.noted()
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
        above = 0f
        val w = watch ?: return false
        if (!w.ours) forget()
        return w.ours
      }
      MotionEvent.ACTION_MOVE -> {
        val w = watch ?: parked?.also { watch = it; parked = null } ?: return false
        val up = (w.y - e.rawY) / d
        val aside = abs(e.rawX - w.x) / d
        if (w.adopted) { w.adopted = false; main.removeCallbacks(rested); stop() }
        if (!w.ours) {
          // Along the edge the phone goes from app to app.
          if (w.along) return false
          if (aside > up && aside > START) {
            sideways = SystemClock.uptimeMillis()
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
        val w = watch
        if (w == null) {
          // It came down higher up than the phone says that its part reaches, and the phone has taken it all the same.
          val from = above
          above = 0f
          if (from > 0 && e.eventTime - e.downTime < 700 && LockScreenService.instance != null) { learnZone(activity, from); cover(activity, "the phone took a finger $from dp up", told = true) }
          return false
        }
        watch = null
        if (w.along) return false
        if (HomeEdge.listens) parked = w
        if (w.ours) return true
        val up = (w.y - e.rawY) / d
        if (up > 1.5f && abs(e.rawX - w.x) / d <= up) peek() else if (!lost(activity, e)) forget()
        return false
      }
      MotionEvent.ACTION_UP -> {
        above = 0f
        val w = watch ?: parked ?: return false
        watch = null
        parked = null
        if (w.adopted) stop()
        if (w.along) {
          if (HomeEdge.taken && (e.rawX - w.x) / d > 60) LockScreenService.instance?.let { before(it, false) }
          return false
        }
        val way = (w.y - e.rawY) / d
        if (!w.ours && w.adopted && way > START && way > abs(e.rawX - w.x) / d) {
          w.ours = true
          if (state == State.PEEK && signed) knows()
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
    /** Heard only from somewhere on its way. */
    var adopted = false
    var up = 0f
    var still = 0f
    var stillSince = 0L
    var speed = 0f
    val tracker: android.view.VelocityTracker = android.view.VelocityTracker.obtain()
    private var over = false
    fun end() { if (!over) tracker.recycle(); over = true }
  }
  private var push: Push? = null
  private var whole: Bitmap? = null
  private var shownAt = 0L

  /** Asked on the thread of the strip at the foot: whether a finger that comes down now may become the list. */
  fun willing() = SystemClock.uptimeMillis() >= pausedUntil && (state == State.AWAY || state == State.READY || state == State.LEAVES || state == State.PEEK && signed)

  /**
   * How long the finger may lie there before it is taken from the phone: not at all. Taken only once it goes up, a fast flick
   * was lost to the phone's launcher now and then (tried on two phones side by side). Less than nothing: only as it goes up.
   */
  fun haste(own: Context): Long = tune(own).optLong("ahead", 0L)

  /** Every touch on the strip at the foot, while another app is in front. */
  fun foot(e: MotionEvent) {
    val own = LockScreenService.instance ?: return
    val d = own.resources.displayMetrics.density
    fingerAt = SystemClock.uptimeMillis()
    when (e.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        val p = Push(e.rawX, e.rawY)
        push = p
        p.tracker.addMovement(e)
        // Back so soon: the one that goes makes room for this one.
        if (state == State.LEAVES || state == State.READY || state == State.PEEK && signed) remove()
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
        // Heard of again, though the phone had taken it.
        if (p.blind) { p.blind = false; main.removeCallbacks(rested) }
        val up = (p.y - e.rawY) / d
        val aside = abs(e.rawX - p.x) / d
        p.up = up
        if (!p.ours) {
          if (aside > up && aside > START) { sideways = SystemClock.uptimeMillis(); p.not = true; forget(); return }
          if (up < START) return
          p.ours = true
          if (state == State.PEEK && signed) knows() else peekApp(own)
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
          if (p.up < TAKE) {
            if (!lost(null, e)) { forget(); return done(p) }
            if (!HomeEdge.listens) done(p)
            return
          }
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
        // Nothing but its end was heard: that is far from the foot.
        val way = (p.y - e.rawY) / d
        if (!p.ours && p.adopted && way > START && way > abs(dx)) {
          p.ours = true
          p.up = way
          if (state == State.PEEK && signed) knows()
        }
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
  private fun done(p: Push) { p.end(); if (push === p) push = null }

  /** The finger on the first millimetre: the window is made, the app pictured, the list read. */
  private fun prepareApp(own: LockScreenService) {
    if (!add(own)) return
    state = State.READY
    val at = turn
    beneath = false
    fromHome = false
    fromApp = true
    shownAt = 0L
    val screen = OwnScreens.front
    val call = CallFlight.over(screen)
    whole = if (call) CallFlight.known else null
    over = if (call) CallFlight.NAME else if (screen != null) OwnApps.of(screen) else Copies.inFront(OwnScreens.strip?.takeIf { it.working }?.inFront ?: last)
    view?.page = if (call) CallFlight.NIGHT else over?.let { OwnScreens.strip?.colourOf(it) } ?: 0
    recalls(own, at)
    val pictured = { picture: Bitmap? ->
      if (at == turn) {
        whole = picture ?: whole
        if (state == State.PEEK && (picture != null || !signed || moved)) {
          if (shownAt == 0L) shows(own)
          // Only a picture of that window alone: in one of the whole screen this would be seen.
          else if (picture != null && Build.VERSION.SDK_INT >= 34 && over?.let { !RecentList.isHidden(own, it) } == true) view?.wears(picture)
        }
        if (pressed && state == State.PEEK) rise()
      }
    }
    // The call screen gives its own, with the caller's picture out of it. A centre is see-through: with what lies behind it.
    if (call) CallFlight.pictured(screen!!, pictured) else OwnScreens.strip?.whole(pictured, all = screen is PanelActivity)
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
    showsSoon(own)
    Log.w(TAG, "recents: up from the foot of ${over ?: "an app"}, picture ${whole != null}")
  }

  /**
   * With its picture, or after a moment without. On a mere sign the phone's own list is on its way already, and no moment is to be
   * lost: what the app looked like when the bar last saw it does until its picture is there.
   */
  private fun showsSoon(own: LockScreenService) {
    val at = turn
    val known = signed && tune(own).optBoolean("soon", true) && over?.let { OwnScreens.strip?.knows(it) } == true
    if (whole != null || known) shows(own) else main.postDelayed({ if (at == turn && state == State.PEEK) shows(own) }, 170)
  }

  /**
   * The bar goes above this. That is a new window, and takes the phone a moment: what is to be hidden is hidden first. Until then
   * the bar's place is left out, and it is seen there as it was.
   */
  private fun bar(own: LockScreenService) {
    val v = view ?: return
    val strip = OwnScreens.strip ?: return
    if (strip.lifted) return
    if (Build.VERSION.SDK_INT < 29 || !strip.working || !tune(own).optBoolean("first", true)) return strip.curtain(true)
    val at = turn
    val lifts = Runnable {
      if (lifting == null || at != turn) return@Runnable
      lifting = null
      val closes = { if (at == turn) v.gap = 0f }
      strip.curtain(true, closes)
      main.postDelayed(closes, slowly(own, 120))
    }
    lifting = lifts
    v.gap = strip.depth
    v.viewTreeObserver.registerFrameCommitCallback { main.post(lifts) }
    v.invalidate()
    main.postDelayed(lifts, slowly(own, 220))
  }
  /** The bar is about to go above this. */
  private var lifting: Runnable? = null
  /** The phone's own list is there: nothing of it is to be seen in the bar's place, and the bar may come a moment later for once. */
  private fun closesGap() {
    val v = view ?: return
    if (v.gap <= 0f) return
    lifting?.let { lifting = null; OwnScreens.strip?.curtain(true) }
    v.gap = 0f
    v.invalidate()
  }
  /** It has its place under everything again, as it is without a list. */
  private fun lowers() {
    lifting = null
    OwnScreens.strip?.curtain(false)
  }

  /** The finger is heard after all: from now on that says what happens, and no sign. */
  private fun knows() {
    signed = false
    main.removeCallbacks(nothing)
    main.removeCallbacks(rested)
    if (fromApp && shownAt == 0L) service?.let(::showsSoon)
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
    val finger = push
    // Nobody knows where the finger is: as far up as it mostly is by now.
    if (signed) { if (moved) v.follow(tall(own) * FAR) } else if (finger != null) v.follow(finger.up)
    bar(own)
  }

  /** The tap has landed: from here on only the finger says what happens. One that is not heard of, though, may lie still. */
  fun taken() {
    if (state == State.PEEK && push?.blind == false) main.removeCallbacks(rested)
  }

  /** The phone's launcher has the finger. Under this picture it does what it does, and its word or the time tells what it was. */
  private fun alone(own: LockScreenService, p: Push) {
    push = p
    p.blind = true
    p.tracker.clear()
    Log.w(TAG, "recents: the phone took the finger, ${p.speed.toInt()} dp/s")
    view?.follow(tall(own) * 0.24f)
    main.postDelayed(rested, tune(own).optLong("holdApp", if (p.speed < FAST) 900 else 560))
  }
  private fun tall(own: Context) = own.resources.displayMetrics.let { it.heightPixels / it.density }

  /** The tap came just after the phone had taken the finger: nobody tells any more how it goes on, unless it is heard here. */
  fun takenLate() {
    val p = push?.takeIf { it.blind && !HomeEdge.listens } ?: return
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
    val at = turn
    // A finger quicker than the picture could be opened: a moment for it now is better than half a second without it.
    if (homeWas == null) homeKept?.let { kept -> if (service?.let(::lies) == false) homeWas = opened(kept) }
    val picture = homeWas?.takeIf { service?.let { own -> tune(own).optBoolean("homePicture", true) } == true }
    // The app may have gone already: nothing is to be seen through this.
    if (picture != null) view?.let { it.animate().cancel(); it.alpha = 1f }
    if (picture != null && intoPill(picture)) return
    closes(picture)
  }

  /** The app grows small and is gone, and the home screen is there. */
  private fun closes(picture: Bitmap?) {
    val at = turn
    view?.goesHome(picture)
    expected = HOME
    if (atHome()) return ownCame()
    if (picture == null) goHome(quiet = false)
    else main.postDelayed({ if (at == turn && state == State.LEAVES && !atHome()) goHome(quiet = false) }, tune(service ?: return).optLong("asks", AHEAD_MS))
    // Not there yet: asked for once more, by the phone's own Home button. The app is not to be seen again in between.
    val own = service ?: return
    main.postDelayed({ if (at == turn && state == State.LEAVES && !atHome()) runCatching { own.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_HOME) } }, slowly(own, 900))
    main.postDelayed(late, slowly(own, 3000))
  }

  // ---- Into the black pill (AppFlight) ----

  /** An app with something running in the pill goes into that, and the call screen always. The card is handed over where the finger has let go of it. */
  private fun intoPill(picture: Bitmap): Boolean {
    val own = service ?: return false
    val v = view ?: return false
    val name = over ?: return false
    val strip = OwnScreens.strip ?: return false
    val call = name == CallFlight.NAME
    if (!fromApp || !call && (OwnScreens.front != null && !atHome() || !AppFlight.may(own)) || call && !strip.may) return false
    val a = if (call) null else strip.carries(name) ?: return false
    // The call is told of from now on, so that it stands in the pill as its page comes there.
    if (call) CallFlight.goes()
    val at = turn
    val from = SystemClock.uptimeMillis()
    expected = null
    v.goesOn()
    fun go() {
      if (at != turn || state != State.LEAVES) return
      // The bar is on its way to its place above this.
      if (!strip.lifted && SystemClock.uptimeMillis() - from < 280) { main.postDelayed(::go, 8); return }
      if (!strip.lifted) lifting?.run()
      val place = v.stops()
      val page = if (a == null) CallFlight.card() else AppFlight.page(a, name, if (RecentList.isHidden(own, name)) null else whole ?: RecentList.one(own, name)?.face)
      if (place == null || page == null || !strip.takes(a, page, place, picture) { inPill(own, strip, v, at) }) closes(picture)
    }
    go()
    Log.w(TAG, "recents: $name goes into the pill (${a?.kind ?: "the call"})")
    return true
  }

  private fun inPill(own: LockScreenService, strip: StatusStrip, v: RecentsView, at: Int) {
    strip.lands()
    leftFor = HOME
    leftAt = SystemClock.uptimeMillis()
    if (at == turn) {
      v.handsOver()
      // What lay behind the card goes on being there until the home screen's picture has come in its place.
      main.postDelayed({ if (at == turn) remove() }, 340)
    }
    if (!atHome()) main.postDelayed({ if (!atHome()) goHome(quiet = false) }, tune(own).optLong("asks", AHEAD_MS))
    homeUnder(own, strip, SystemClock.uptimeMillis())
  }

  /** The home screen is there, and drawn: nothing has to lie in its place any more. */
  private fun homeUnder(own: LockScreenService, strip: StatusStrip, from: Long) {
    var asked = false
    fun look() {
      val now = SystemClock.uptimeMillis() - from
      val screen = OwnScreens.front?.takeIf { atHome() && it.hasWindowFocus() }
      if (screen != null && now > 340) return whenDrawn(screen) { whenDrawn(screen) { main.postDelayed({ strip.bares() }, slowly(own, 50)) } }
      if (now > slowly(own, 2400)) return strip.bares()
      if (!asked && now > slowly(own, 900) && !atHome()) {
        asked = true
        runCatching { own.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_HOME) }
      }
      main.postDelayed(::look, 32)
    }
    look()
  }

  /** The app in front goes into the pill by itself, as if a finger had pushed it up. Only where all of that is ready. */
  fun tucks(name: String) {
    val own = LockScreenService.instance ?: return
    if (state != State.AWAY || push != null || watch != null || OwnScreens.front != null || !works(own) || locked(own) || lies(own) || !AppFlight.may(own)) return
    if (homeKept == null || OwnScreens.strip?.carries(name) == null || !AppFlight.free(own)) return
    prepareApp(own)
    if (state != State.READY) return
    if (over != name) return remove()
    val at = turn
    val from = SystemClock.uptimeMillis()
    fun go() {
      if (at != turn || state != State.READY) return
      val now = SystemClock.uptimeMillis() - from
      if ((whole == null || homeWas == null) && now < 600) { main.postDelayed(::go, 16); return }
      if (homeWas == null || OwnScreens.front != null) return remove()
      main.removeCallbacks(unused)
      state = State.PEEK
      began = SystemClock.uptimeMillis()
      guessed = false
      view?.alpha = 1f
      shows(own)
      homeward()
    }
    go()
  }

  /**
   * Back on the first page of one of the launcher's own apps that was opened from the home screen: it goes as with a swipe up, small and
   * into its icon. By Android's own way the home screen came in from the side, with black all round it (the owner's film of 1 January).
   * False: it is Android's to do.
   */
  fun backs(): Boolean {
    val own = LockScreenService.instance ?: return false
    val screen = OwnScreens.front ?: return false
    fun may() = OwnApps.of(screen) != null && OwnScreens.front === screen && OwnScreens.fromHome(screen) && state == State.AWAY && push == null && watch == null &&
      works(own) && !locked(own) && !lies(own) && homeKept != null && tune(own).optBoolean("backs", true)
    if (!may()) return false
    // Without its picture, and in the worst case: the phone's own way, as with its Home button.
    fun plain() { runCatching { own.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_HOME) } }
    main.post {
      if (!may()) { plain(); return@post }
      prepareApp(own)
      if (state != State.READY) { plain(); return@post }
      val at = turn
      val from = SystemClock.uptimeMillis()
      fun go() {
        if (at != turn || state != State.READY) return
        if ((whole == null || homeWas == null) && SystemClock.uptimeMillis() - from < 400) { main.postDelayed(::go, 16); return }
        if (homeWas == null) { remove(); return plain() }
        main.removeCallbacks(unused)
        state = State.PEEK
        began = SystemClock.uptimeMillis()
        guessed = false
        view?.alpha = 1f
        shows(own)
        homeward()
      }
      go()
    }
    return true
  }

  private var switched = 0L

  /** Along the line, of which the phone was not told: the app before this one, and [back] again to where that began. */
  private fun before(own: LockScreenService, back: Boolean) = worker.execute {
    val front = Copies.inFront(OwnScreens.strip?.inFront)
    val next = runCatching { RecentList.read(own, 3) }.getOrDefault(emptyList()).firstOrNull { it.name != front } ?: return@execute
    main.post {
      switched = SystemClock.uptimeMillis()
      val how = if (back) ActivityOptions.makeCustomAnimation(own, R.anim.launcherkit_from_right, R.anim.launcherkit_to_left)
        else ActivityOptions.makeCustomAnimation(own, android.R.anim.slide_in_left, android.R.anim.slide_out_right)
      runCatching { RecentList.start(own, next.name, how.toBundle()) }
    }
  }

  /**
   * The app that was in front has its rest, as under the phone's own list: the home screen comes to lie over it, below this list,
   * where nobody sees it. A film does not go on in a small window for that. Not where the screen would turn.
   */
  private val lull = Runnable {
    val own = service ?: return@Runnable
    if (state != State.OPEN || beneath || lulled || !fromApp || atHome() || lies(own) || !tune(own).optBoolean("lull", true)) return@Runnable
    lulled = true
    goHome(unseen = true)
  }

  /** The phone's own list opens under this one, unseen: only there can an app really be closed, locked or put into a window. */
  private fun calls(): Boolean {
    val own = service ?: return false
    if (state != State.OPEN || beneath || !tune(own).optBoolean("beneath", true)) return false
    main.removeCallbacks(lull)
    // First the home screen: with that the app in front takes no notice, and no film goes on in a small window.
    if (!lulled) lull.run()
    beneath = true
    called = SystemClock.uptimeMillis()
    return runCatching { own.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_RECENTS) }.getOrDefault(false)
  }

  /** A card is pulled, or its menu opened: soon something is to be done on the phone's own list. */
  override fun nears() { calls() }

  /** How much of that is still to be done. */
  private var work = 0
  /** On the phone's own list, which may have to open for it first. */
  private fun phones(what: () -> Unit) {
    val own = service ?: return
    calls()
    if (!beneath) return
    work++
    val most = called + slowly(own, 2600)
    PhoneList.run {
      runCatching {
        while (waits && SystemClock.uptimeMillis() < most) SystemClock.sleep(40)
        // Its cards are laid out a moment after it has told.
        PhoneList.laid(own, slowly(own, 1000))
        what()
      }.onFailure { Log.w(TAG, "recents: on the phone's own list (${it.javaClass.simpleName})") }
      main.post { work--; if (work == 0) held?.invoke() }
    }
  }
  private val busy get() = waits || work > 0

  /**
   * Not before the phone's own list is there, where it was called: it would come over what is opened now. And not before what was
   * to be done there is done.
   */
  private fun afterList(own: Context, then: () -> Unit) {
    if (!busy) return then()
    val at = turn
    held = { held = null; if (at == turn) then() }
    main.postDelayed({ if (at == turn) held?.invoke() }, slowly(own, LIST_MS))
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

  /**
   * A phone that keeps the foot to itself takes the finger before it has moved, and nothing tells now where it goes. What is on the
   * screen lies over everything from now on, just as it is, until a sign tells more or the finger is heard again (HomeEdge).
   */
  private fun lost(home: Activity?, e: MotionEvent): Boolean {
    // The phone's launcher has told of it first.
    if (state == State.PEEK && signed) { lostAt = SystemClock.uptimeMillis(); return true }
    if (state != State.READY) return false
    val own = service ?: return false
    if (e.eventTime - e.downTime > slowly(own, RESTED_MS)) return false
    lostAt = SystemClock.uptimeMillis()
    veils(own, "the phone took the finger ${e.eventTime - e.downTime} ms after it came down", LOST_MS)
    if (lostAt - signedAt < 500) moves(own)
    else if (home != null && !home.hasWindowFocus()) moves(own)
    return true
  }

  /** The same, at once: whether the finger is heard again (HomeEdge) is not known for a moment yet. One that was on its way up says so itself. */
  fun gone(e: MotionEvent) {
    if (state != State.READY) return
    if (!fromHome) { if (push?.let { !it.ours && !it.not } == true) lost(null, e) }
    else if (watch?.let { !it.ours && !it.along } == true) OwnScreens.front?.takeIf { atHome() }?.let { lost(it, e) }
  }

  /** What was made ready lies over everything. It looks as the screen does: nothing is seen of it until it is clear what comes. */
  private fun veils(own: LockScreenService, why: String, most: Long) {
    if (state != State.READY) return
    val v = view ?: return
    main.removeCallbacks(unused)
    state = State.PEEK
    signed = true
    moved = false
    guessed = true
    began = SystemClock.uptimeMillis()
    v.alpha = 1f
    if (fromHome) {
      if (!v.hasHome) ahead?.let(v::shows)
      bar(own)
    } else if (whole != null) shows(own)
    Log.w(TAG, "recents: $why, picture ${if (fromHome) v.hasHome else whole != null}")
    // The first picture has the way to itself.
    val at = turn
    main.postDelayed({ looks(own, at, most) }, slowly(own, 50))
  }

  /** The phone's launcher follows a finger that is not heard here: what is up goes back a little, as under a finger. */
  private fun moves(own: LockScreenService) {
    if (state != State.PEEK || !signed || moved) return
    moved = true
    began = SystemClock.uptimeMillis()
    if (fromHome) view?.recede(0.3f) else if (shownAt == 0L) showsSoon(own) else view?.follow(tall(own) * FAR)
  }

  // ---- Ready before anybody asks ----

  /** The newest apps, read while the phone rests. */
  @Volatile private var kept: List<Recent>? = null
  @Volatile private var keptAt = 0L
  /** The app that was in front when [kept] was asked for: no list for another one. */
  @Volatile private var keptFor: String? = null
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

  /** The battery or the minute is another one, and with it what a widget says: an old number was seen for a moment as the picture lay there. */
  fun goesOn() { if (atHome()) rests(1500) }

  /** The App Library or Search lies over the home screen: no picture of that is "the home screen". */
  private var covered = false
  fun covered(yes: Boolean) {
    if (covered == yes) return
    covered = yes
    if (!yes) rests()
  }

  private val makeReady = Runnable {
    val own = LockScreenService.instance ?: return@Runnable
    if (state != State.AWAY || !RecentsOverride.isOn(own) || !works(own) || locked(own) || !tune(own).optBoolean("ready", true)) return@Runnable
    val front = leading()
    worker.execute { runCatching { RecentList.read(own, 4, front) }.getOrNull()?.let { kept = it; keptFor = front; keptAt = SystemClock.uptimeMillis() } }
    val screen = OwnScreens.front?.takeIf { atHome() && it.hasWindowFocus() }
    val page = screen?.window?.peekDecorView()
    if (screen == null || page == null) { ahead = null; return@Runnable }
    if (covered) return@Runnable
    copy(screen, { small -> homeKept = small }) { if (atHome()) ahead = it }
  }

  /**
   * The app whose page came to the front last, by Android's word of its windows. That comes before Android notes that the app is
   * used: on a slow phone the list would begin with the one before, and a tap in the middle would open that. Null: not known, or home.
   */
  private var led: String? = null
  private fun leading(): String? = Copies.inFront(led)
  /** [name]: the class that came. A bubble or a pop-up of another app says the name of no page: then Android's record has the say. */
  private fun leads(own: Context, from: String, name: String) {
    if (from != led) led = from.takeIf { runCatching { own.packageManager.getActivityInfo(ComponentName(from, name), PackageManager.MATCH_DISABLED_COMPONENTS) }.isSuccess }
  }

  /** Another app may be in front now: it is the first of the list then. */
  private fun stirs() {
    stirred = SystemClock.uptimeMillis()
    rests(1100)
  }

  private fun forget() {
    watch = null
    if (state == State.READY || state == State.PEEK && signed && !moved) remove() else if (state == State.PEEK && signed) nothing.run()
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
            main.post {
              if (at == turn && fromHome && !growing && !covered) homeWas = fast
              if (at == turn && (state == State.READY || (growing || state == State.PEEK) && SystemClock.uptimeMillis() - began < tune(activity).optLong("late", LATE))) { view?.shows(fast); then() }
            }
          }
        }, main)
      }
    }
  }

  private fun read(own: Context, at: Int, front: String? = over) = worker.execute {
    // Those in sight first; the older ones follow while the first come in.
    val few = runCatching { RecentList.read(own, 4, front) }.onFailure { Log.w(TAG, "recents: no list (${it.javaClass.simpleName})") }.getOrDefault(emptyList())
    main.post { if (at == turn) { list = few; if (waiting) { waiting = false; rise() } } }
    val all = runCatching { RecentList.read(own, front = front) }.getOrDefault(few)
    main.post { if (at == turn) { list = all; if (state == State.OPEN) view?.more(all) } }
  }

  /** The finger is on its way up: from now on this lies over everything. */
  private fun peek() {
    if (state == State.PEEK && signed) knows() else if (state != State.READY) return
    state = State.PEEK
    began = SystemClock.uptimeMillis()
    guessed = true
    main.removeCallbacks(unused)
    val own = service ?: return
    bar(own)
    val t = tune(own)
    Log.w(TAG, "recents: up from the edge, picture ${view?.hasHome}")
    main.postDelayed(goesBack, t.optLong("wait", 80))
    main.postDelayed(rested, t.optLong("hold", 380))
  }

  private val goesBack = Runnable { if (state == State.PEEK) view?.recede(0.85f) }

  /** Lifted before it had rested. */
  private fun giveUp() {
    if (fromApp) return homeward()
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
    // No finger was heard: a Home press that still comes is really meant.
    if (signed) guessed = false
    signed = false
    val apps = list ?: fresh?.takeIf { fromHome }
    if (apps == null) {
      waiting = true
      // Cards are to be seen already, and a tap on one counts: it is kept until the list is there (RecentsView.soon).
      if (fromApp && shownAt != 0L) touchable(false)
      return
    }
    state = State.OPEN
    opened = SystemClock.uptimeMillis()
    Log.w(TAG, "recents: ${apps.size} cards ${opened - began} ms after the finger, home screen behind them ${view?.hasHome}, window in $made ms")
    main.removeCallbacks(goesBack)
    main.removeCallbacks(rested)
    if (fromApp && shownAt == 0L) service?.let(::shows)
    view?.list(apps, rise = true)
    quietly = (HomeEdge.taken || pressed) && !beneath
    HomeEdge.risen()
    service?.let { Log.w(TAG, "recents: ${HomeEdge.says(it)}") }
    if (quietly) {
      // The phone knows of no finger: nothing of its own will come in between.
      guessed = false
      touchable(true)
      main.postDelayed(lull, slowly(service ?: return, LULL_MS))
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
    val now = SystemClock.uptimeMillis()
    if (waits) {
      // The one that was called from here. Now what waited for it may come over it.
      cameAt = now
      Log.w(TAG, "recents: the phone's own list came ${now - called} ms after it was called")
      if (state == State.LEAVES) held?.let { if (work == 0) it(); return true }
      if ((state == State.LEAVES || state == State.AWAY) && bringsBack(own)) return true
    }
    if (now < pausedUntil) return true
    if (!works(own)) return false
    // Straight from the home screen: its picture lies over the phone's cards at once, and ours rise out of it.
    if (state == State.LEAVES && signed) remove()
    if (state == State.AWAY && now - goneAt >= 450 || state == State.READY && fromHome) homeNow()?.let { cover(it, "the phone's own list", sure = true) }
    // Out of an app, with a finger that the phone has kept: that app's picture is ready.
    if (state == State.READY && fromApp && now - lostAt < LOST_MS) peekApp(own)
    val rest = if (state == State.PEEK && signed) began + settles(own) - now else 0
    if (rest > 0) {
      beneath = true
      closesGap()
      main.removeCallbacks(rested)
      main.postDelayed(rested, rest)
      return true
    }
    if (state == State.PEEK || state == State.OPEN) {
      Log.w(TAG, "recents: the phone's own is open too, ${now - began} ms after the finger")
      beneath = true
      guessed = false
      closesGap()
      main.removeCallbacks(nothing)
      main.removeCallbacks(noList)
      main.removeCallbacks(lull)
      if (state == State.PEEK) { main.removeCallbacks(rested); rise() }
      touchable(true)
      return true
    }
    if (growing) remove()
    // The phone's own tells of itself once more as this one goes.
    if (state == State.LEAVES || now - goneAt < 450) { lookAgain(own); return true }
    if (state == State.READY) remove()
    return open(own, home = false)
  }

  /** It comes late, after something was chosen here: that is asked for once more, and no list of recent apps is seen. */
  private fun bringsBack(own: LockScreenService): Boolean {
    val what = leftFor ?: return false
    if (SystemClock.uptimeMillis() - leftAt > 4000 || brought >= 2) return false
    brought++
    Log.w(TAG, "recents: the phone's own list came late, ${if (what == HOME) HOME else "the app"} again")
    if (what == HOME) goHome(quiet = true) else runCatching { RecentList.start(own, what, ActivityOptions.makeCustomAnimation(own, 0, 0).toBundle()) }
    return true
  }

  /** When the launcher itself last had a finger on it: what comes after that was asked for there. */
  private var asked = 0L
  fun noteTouch() { asked = SystemClock.uptimeMillis() }
  /** When something was last pressed in any app: a page that comes after that is no list of recent apps. */
  private var clickedAt = 0L
  fun clicked() { clickedAt = SystemClock.uptimeMillis() }

  /**
   * Android tells everyone that its panels are to close, and why. A phone's launcher has it do so as soon as it follows a finger
   * from the foot, or hears its button: long before anything of its list is seen. What will come of it is not known yet, so the
   * screen as it is lies over everything until that is clear.
   */
  fun sign(own: LockScreenService, reason: String?) {
    val now = SystemClock.uptimeMillis()
    if (reason != "recentapps") return
    if (now < pausedUntil || !RecentsOverride.isOn(own) || !works(own) || !tune(own).optBoolean("sign", true) || locked(own)) return
    // This list has asked for the phone's own itself, or the finger goes along the line from app to app.
    if (now - called < 3500 || now - sideways < 900 || state == State.OPEN) return
    signedAt = now
    // Up since the phone took the finger: now it is known that this goes on. One that is heard here tells all by itself.
    if (state == State.PEEK) { if (signed) moves(own); return }
    if (hearsOne) return
    // What was still on its way out of the phone's launcher as that finger was taken from it.
    if (state == State.LEAVES && now - HomeEdge.heardAt < 700) return
    val screen = OwnScreens.front
    if (screen is LockScreenActivity || CallFlight.busy) return
    if (state == State.LEAVES) remove()
    val follows = HomeEdge.deaf(own)
    Log.w(TAG, "recents: the phone's launcher follows a finger, heard here $follows")
    if (screen != null && atHome()) cover(screen, "so says Android", told = true) else {
      if (state == State.AWAY) prepareApp(own)
      veils(own, "out of ${over ?: "an app"}, so says Android", TOLD_MS)
      moves(own)
    }
    // It is followed here now, and not by the phone any more. One of which nothing is heard rests; or it was a flick, and the home
    // screen comes before this.
    if (follows && state == State.PEEK) main.postDelayed(rested, slowly(own, 480))
  }

  /** The service hears that finger now: from somewhere on its way. */
  fun adopt(e: MotionEvent) {
    val own = LockScreenService.instance ?: return
    val screen = own.resources.displayMetrics
    val foot = maxOf(e.rawY, (OwnScreens.front?.window?.peekDecorView()?.height ?: screen.heightPixels) - 6 * screen.density)
    main.removeCallbacks(rested)
    if (atHome()) watch = Watch(e.rawX, foot, screen.widthPixels, screen.heightPixels).also { it.adopted = true } else push = Push(e.rawX, foot).also { it.adopted = true }
  }

  /** A touch that only the service has heard, for this list. False: the list is not there. */
  fun touch(e: MotionEvent): Boolean {
    val v = view ?: return false
    if (state != State.OPEN) return false
    v.dispatchTouchEvent(e)
    return true
  }

  /** The phone's button for recent apps, which lies under a window of ours, or a key of that name: the phone never hears of it. */
  fun pressed(own: LockScreenService) {
    if (!works(own) || !RecentsOverride.isOn(own) || SystemClock.uptimeMillis() < pausedUntil) {
      runCatching { own.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_RECENTS) }
      return
    }
    if (locked(own) || state == State.PEEK) return
    // Once more: back to where it was opened.
    if (state == State.OPEN) return view?.cards?.firstOrNull { !it.gone && it.app.name == over }?.let { open(it.app) } ?: leave()
    remove()
    noteTouch()
    if (atHome()) { open(own, home = true); return }
    prepareApp(own)
    pressed = true
    peekApp(own)
    main.postDelayed(rested, slowly(own, 260))
  }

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
    // A finger that is followed goes on being heard, whatever comes over the page.
    if (!(HomeEdge.listens && isUp)) HomeEdge.off()
    homeGone = SystemClock.uptimeMillis()
    rests(1100)
    cover(activity, "it has paused")
  }

  /** It loses the focus before it pauses, and before anything of the phone's list is seen. */
  fun homeFocus(activity: Activity, has: Boolean) {
    if (!has) {
      if (OwnScreens.front === activity && LockScreenService.instance?.let { tune(it).optBoolean("focus", true) } == true) cover(activity, "it lost the focus")
    } else {
      homeHad = true
      if (state == State.PEEK && signed) nothing.run()
      rests()
    }
  }
  /** When the home screen last came, and whether it has had the focus since: until then it is on its way in, over whatever was there. */
  private var homeCame = 0L
  private var homeHad = false

  /**
   * [sure]: the phone's list is there. Else it is only a sign, and what has come is looked at until that is known; the picture
   * looks like the home screen itself meanwhile. [told]: the phone's launcher follows a finger.
   */
  private fun cover(activity: Activity, why: String, sure: Boolean = false, told: Boolean = false) {
    val own = LockScreenService.instance ?: return
    val now = SystemClock.uptimeMillis()
    // Up already. Since the phone took the finger, another sign tells that this goes on.
    if (state == State.PEEK && signed && fromHome && !sure) { if (told || now - lostAt < LOST_MS) moves(own); return }
    val ready = state == State.READY && fromHome && (sure || told)
    if (state != State.AWAY && !ready || now < pausedUntil || !sure && !told && now - asked < 1200) return
    if (!RecentsOverride.isOn(own) || !tune(own).optBoolean("own", true) || !tune(own).optBoolean("cover", true)) return
    if (locked(own) || own.getSystemService(android.os.PowerManager::class.java)?.isInteractive != true) return
    val page = activity.window?.peekDecorView() ?: return
    if (page.height < page.width) return
    if (!ready) prepare(own, activity)
    veils(own, "the home screen went without a finger on it: $why", if (told) TOLD_MS else tune(own).optLong("look", 700))
    if (sure) view?.let { if (!it.hasHome) it.hides() } else if (told) moves(own)
  }

  /** Whose window that is, as far as it was looked at before: an app that is busy takes its time to answer. */
  private val whose = java.util.concurrent.ConcurrentHashMap<Int, String>()
  /** Away from the main thread: a page of the phone's own launcher, its list of recent apps among them. */
  fun isPhonesPage(own: Context, window: AccessibilityWindowInfo?): Boolean {
    val name = window?.let { whose[it.id] ?: it.root?.packageName?.toString() } ?: return false
    return isPhones(name, own)
  }

  /** The phone's own launcher, of which the list of recent apps is a part. */
  private fun isPhones(name: String, own: Context) = name != own.packageName && (name == PhoneList.name || name == PhoneList.known || PhoneList.known == null && (name.contains("launcher") || name.contains("recents")))

  /**
   * What is in front: whose page, and which window that is; whether it shows the phone's own list; whether something of the phone's
   * own (its panel) has the say; and whether the page is out of its place, as it is while the phone moves it with a finger.
   */
  private class Seen(val name: String?, val window: Int, val list: Boolean, val panel: Boolean, val aside: Boolean)
  /** [except]: a window that was looked at before; no more is asked about that one, as its app has to answer for it. */
  private fun front(own: LockScreenService, except: Int = -1): Seen = runCatching {
    val all = own.windows
    val app = all.filter { it.type == AccessibilityWindowInfo.TYPE_APPLICATION }.maxByOrNull { it.layer }
    if (app != null && app.id == except) return Seen(null, except, list = false, panel = false, aside = false)
    val root = app?.root
    val name = root?.packageName?.toString()
    if (app != null && name != null) { if (whose.size > 80) whose.clear(); whose[app.id] = name }
    val at = Rect().also { app?.getBoundsInScreen(it) }
    val screen = Rect().also { if (Build.VERSION.SDK_INT >= 30) it.set(own.getSystemService(WindowManager::class.java).maximumWindowMetrics.bounds) }
    val list = root != null && name != null && isPhones(name, own) && (LISTS.any { root.findAccessibilityNodeInfosByViewId("$name:id/$it").isNotEmpty() } ||
      Build.VERSION.SDK_INT >= 24 && app.title?.contains("recent", true) == true)
    Seen(name, app?.id ?: -1, list, all.any { it.type == AccessibilityWindowInfo.TYPE_SYSTEM && it.isFocused }, !at.isEmpty && !screen.isEmpty && at.height() < screen.height() * 0.97f)
  }.getOrDefault(Seen(null, -1, list = false, panel = false, aside = false))

  /**
   * The page of the phone's launcher may be there from the first movement of a finger on, long before that rests, and when it was a
   * flick home too. So long until it counts: until then a flick has brought the home screen.
   */
  private fun settles(own: Context) = if (!moved || !HomeEdge.swipes(own)) 180L else slowly(own, if (HomeEdge.listens) 720 else 460)

  /** Up on a sign: looked at again and again until it is clear what has come of it, or for this long. */
  private fun looks(own: LockScreenService, at: Int, most: Long) {
    if (at != turn || state != State.PEEK || !signed) return
    eyes.execute {
      val seen = front(own)
      main.post {
        if (at != turn || state != State.PEEK || !signed) return@post
        val since = SystemClock.uptimeMillis() - began
        val again = { main.postDelayed({ looks(own, at, most) }, 40); Unit }
        val here = if (fromHome || over == null || over == CallFlight.NAME || OwnApps.isOne(over)) own.packageName else over?.let(Copies::packageOf)
        when {
          seen.name != null && isPhones(seen.name, own) -> if (since > settles(own)) phoneOpened(own) else again()
          // Another app: the phone went along its line.
          seen.name != null && seen.name != here && seen.name != own.packageName -> { state = State.LEAVES; waiting = false; fade(140) }
          seen.panel || since > slowly(own, most) && !(moved && seen.aside && since < slowly(own, 6000)) -> nothing.run()
          else -> again()
        }
      }
    }
  }

  /**
   * A window came. Some phones never name their list so that it can be known by that: a page of the phone's launcher that comes by
   * itself, with nothing pressed before it, is taken for its list.
   */
  private var looking = false
  private var lookMore = false
  private var frontWas = -1
  fun windowCame(own: LockScreenService, event: android.view.accessibility.AccessibilityEvent) = windowCame(own, if (Build.VERSION.SDK_INT >= 28) event.windowChanges else 0)

  private var oncemore: Runnable? = null
  private fun windowCame(own: LockScreenService, changes: Int) {
    if (state != State.AWAY || !works(own) || !RecentsOverride.isOn(own)) return
    val home = atHome()
    val now = SystemClock.uptimeMillis()
    if (home) {
      if (now - asked < 1200 || OwnScreens.front?.hasWindowFocus() != false) return
      // Home out of the phone's own page: that one is still seen while the home screen comes in over it, and is no new one.
      val young = homeCame + slowly(own, 500) - now
      if (!homeHad && young > 0) {
        oncemore?.let(main::removeCallbacks)
        oncemore = Runnable { windowCame(own, changes) }.also { main.postDelayed(it, young) }
        return
      }
    } else {
      if (!tune(own).optBoolean("windows", true) || OwnScreens.front.let { it != null && OwnApps.of(it) == null }) return
      val what = android.view.accessibility.AccessibilityEvent.WINDOWS_CHANGE_ADDED or android.view.accessibility.AccessibilityEvent.WINDOWS_CHANGE_ACTIVE or
        android.view.accessibility.AccessibilityEvent.WINDOWS_CHANGE_FOCUSED or android.view.accessibility.AccessibilityEvent.WINDOWS_CHANGE_LAYER
      if (Build.VERSION.SDK_INT >= 28 && changes and what == 0) return
    }
    if (looking) { lookMore = true; return }
    looking = true
    val before = if (home) -1 else frontWas
    eyes.execute {
      val seen = front(own, before)
      main.post {
        looking = false
        val new = seen.window != frontWas
        frontWas = seen.window
        val more = lookMore
        lookMore = false
        if (state == State.AWAY && !locked(own) && seen.name != null && isPhones(seen.name, own)) {
          val then = SystemClock.uptimeMillis()
          if (home) { if (atHome() && OwnScreens.front?.hasWindowFocus() == false) phoneOpened(own) }
          else if (new && then - goneAt >= 450 && (seen.list || then - clickedAt > 2500 && then - asked > 1200)) phoneOpened(own)
        }
        if (more && state == State.AWAY) windowCame(own, changes)
      }
    }
  }

  private val nothing: Runnable = Runnable {
    if (state != State.PEEK) return@Runnable
    if (moved) { if (fromApp) stays() else giveUp(); return@Runnable }
    state = State.LEAVES
    waiting = false
    fade(120)
  }

  /**
   * The phone's list says that it opens while ours is on its way out, or has just gone: mostly the one that goes. Wanted
   * again at once it is a new one, and would stay in front.
   */
  private var doubts = 0
  private fun lookAgain(own: LockScreenService, looks: Int = 0, mine: Int = ++doubts) {
    main.postDelayed({
      if (mine != doubts) return@postDelayed
      if (state == State.LEAVES && looks < 8) return@postDelayed lookAgain(own, looks + 1, mine)
      fun wanted() = mine == doubts && state == State.AWAY && OwnScreens.front == null && !locked(own)
      if (!wanted()) return@postDelayed
      eyes.execute {
        val name = front(own).name
        main.post {
          if (!wanted() || name == null || name != PhoneList.name) return@post
          Log.w(TAG, "recents: the phone's own is still there")
          if (SystemClock.uptimeMillis() - called > 6000 || !bringsBack(own)) open(own, home = false)
        }
      }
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
    val front = if (home) null else leading()
    // Its button once more leads back there (pressed).
    if (front != null) over = front
    Log.w(TAG, "recents: ${if (home) "asked for on the home screen" else "over the phone's own list"}; ${HomeEdge.says(own)}")
    if (home) OwnScreens.strip?.curtain(true) else {
      recalls(own, at)
      // At once over the phone's own cards, which are in the same places. The bar comes above it after that first picture.
      main.postDelayed({ if (at == turn && isUp) OwnScreens.strip?.curtain(true) }, 50)
      v.hides()
      fresh?.takeIf { keptFor == front }?.let { apps ->
        state = State.OPEN
        list = apps
        v.list(apps, rise = false)
        touchable(true)
        worker.execute {
          val all = runCatching { RecentList.read(own, front = front) }.getOrDefault(apps)
          main.post { if (at == turn && state == State.OPEN) v.more(all) }
        }
        return true
      }
    }
    worker.execute {
      val few = runCatching { RecentList.read(own, 4, front) }.getOrDefault(emptyList())
      main.post {
        if (at != turn || state != State.PEEK) return@post
        state = State.OPEN
        list = few
        v.list(few, rise = true)
        touchable(true)
      }
      val all = runCatching { RecentList.read(own, front = front) }.getOrDefault(few)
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

  /** For the problem report: how long this phone took for the window, in ms. */
  private var made = 0L
  private fun add(own: LockScreenService): Boolean {
    remove()
    val o = RecentList.options(own)
    val pace = when (o.optString("movement")) { "softest" -> 0.8f; "quick" -> 1.3f; else -> 1f } * tune(own).optDouble("pace", 1.0).toFloat()
    val corner = when (o.optString("iconShape")) { "circle" -> 0.5f; "rounded" -> 0.32f; "square" -> 0.06f; else -> 0.22f }
    val calm = Build.VERSION.SDK_INT >= 26 && !android.animation.ValueAnimator.areAnimatorsEnabled()
    val v = RecentsView(own, this, corner, pace, tune(own).optDouble("haste", 1.5).toFloat(), calm)
    v.ground = RecentsOverride.softGround(own)
    v.colours = RecentsOverride.colours(own)
    v.line = line(own)
    leftFor = null
    brought = 0
    return runCatching {
      val from = SystemClock.uptimeMillis()
      own.getSystemService(WindowManager::class.java).addView(v, params(own, STILL))
      ExtraDim.over()
      made = SystemClock.uptimeMillis() - from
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
    if (Build.VERSION.SDK_INT < 30 || !HomeEdge.swipes(own)) return null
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
    lowers()
    v.animate().alpha(0f).setDuration(time).withEndAction { if (at == turn) remove() }.start()
    main.postDelayed({ if (at == turn) remove() }, time + 400)
  }

  private fun remove() {
    listOf(unused, goesBack, rested, late, nothing, lull, noList).forEach(main::removeCallbacks)
    turn++
    waiting = false
    val bySign = signed
    signed = false
    moved = false
    pressed = false
    lulled = false
    fromApp = false
    lateSince = 0L
    held = null
    over = null
    synchronized(shut) { shut.clear() }
    whole = null
    homeWas = null
    tapped = null
    quietly = false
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
      runCatching { lowers() }
      // Nothing was heard of a finger that this came up for: the screen is everyone's again.
      HomeEdge.risen()
      // What was not changed at the foot while this was up.
      HomeEdge.soon()
    }
  }

  // ---- The way out ----

  private fun atHome() = OwnScreens.front?.javaClass?.simpleName == "MainActivity"

  /** [unseen]: this list stays over it. The home screen goes to its first page, and the app that was in front takes no notice. */
  private fun goHome(page: String? = null, quiet: Boolean = true, unseen: Boolean = false) {
    val own = service ?: return
    runCatching {
      own.startActivity(
        Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).setPackage(own.packageName)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION or if (unseen) Intent.FLAG_ACTIVITY_NO_USER_ACTION else 0)
          .putExtra(QUIET, quiet && !unseen).putExtra(UNSEEN, unseen).apply { if (page != null) putExtra(PAGE, page) },
        ActivityOptions.makeCustomAnimation(own, 0, 0).toBundle(),
      )
    }.onFailure { Log.w(TAG, "recents: not home (${it.javaClass.simpleName})") }
  }

  /** The cards go, and the home screen is there again. */
  override fun leave() = leaveTo(null)

  /** This window lies over the phone's three buttons too: on the one for recent apps a tap is that button, pressed once more. */
  override fun beside(x: Float, y: Float) {
    val own = service
    // The black pill with something in it, a call above all, lies over the list but hears no finger there: its card opens, as anywhere else.
    OwnScreens.strip?.takeIf { it.press(x, y) }?.let { return it.tap(x) }
    if (own != null && HomeEdge.onKey(own, x, y)) pressed(own) else leave()
  }

  private fun leaveTo(page: String?) {
    if (state == State.PEEK) return giveUp()
    if (state != State.OPEN) return
    val own = service ?: return
    state = State.LEAVES
    leftFor = HOME
    leftAt = SystemClock.uptimeMillis()
    expected = HOME
    if (busy && page == null && homeWas != null) {
      // Something is still being closed under this: the home screen is seen at once all the same, and gets its touches a little later.
      view?.showsHome(homeWas!!)
    } else {
      still()
      // The phone's own list may lie under this one: then this stays as it is until the home screen is there (`clear`).
      if (!beneath) view?.sink()
    }
    if (atHome() && !beneath && page == null) { expected = null; return clear() }
    // It takes a moment until the home screen has drawn itself under this one.
    afterList(own) {
      still()
      goHome(page, quiet = fromHome || page != null)
      if (atHome()) ownCame() else main.postDelayed(late, slowly(own, 900))
    }
  }

  private fun clear() {
    val at = turn
    main.removeCallbacks(late)
    if (view?.showsHomeAgain == true) {
      fade(130)
      tapped?.let { (x, y) -> main.postDelayed({ HomeEdge.pass(x, y) }, 60) }
      tapped = null
      return
    }
    lowers()
    if (beneath) view?.sink()
    view?.clear { if (at == turn) remove() }
    main.postDelayed({ if (at == turn) remove() }, 1500)
  }

  /** The home screen as it was when this list came over it, or when it was last in front: for the way back. */
  private var homeWas: Bitmap? = null
  /** Small in memory, as long as another app is in front. */
  @Volatile private var homeKept: ByteArray? = null
  /** Out of an app: the home screen is only a picture as long as it is not there itself. */
  private fun recalls(own: Context, at: Int) {
    val kept = homeKept ?: return
    if (lies(own)) return
    painter.execute {
      val picture = opened(kept) ?: return@execute
      main.post { if (at == turn && homeWas == null) homeWas = picture }
    }
  }
  /** The home screen as it looked last, for what else goes home over it. Nothing where that is not known, or the screen lies on its side. */
  fun homePicture(then: (Bitmap?) -> Unit) {
    val kept = homeKept?.takeIf { LockScreenService.instance?.let(::lies) == false } ?: return then(null)
    painter.execute { opened(kept).let { main.post { then(it) } } }
  }
  private fun opened(kept: ByteArray): Bitmap? =
    runCatching { BitmapFactory.decodeByteArray(kept, 0, kept.size)?.let { it.copy(Bitmap.Config.HARDWARE, false) ?: it } }.getOrNull()
  /** What was tapped on that picture, before the home screen itself was there. */
  private var tapped: Pair<Float, Float>? = null
  override fun tapped(x: Float, y: Float) { if (state == State.LEAVES && expected == HOME) tapped = x to y }

  /** The home screen is in front again. */
  fun ownCame() {
    val screen = OwnScreens.front ?: return
    if (atHome()) {
      homeCame = SystemClock.uptimeMillis()
      homeHad = screen.hasWindowFocus()
      HomeEdge.on(screen)
      led = null
      rests()
    } else {
      led = OwnApps.of(screen)
      stirs()
      if (state == State.PEEK && signed) nothing.run()
    }
    if (state == State.PEEK && fromApp && atHome()) {
      // The phone went home with the finger that it took. It shows the home screen for a moment on the way to its list too.
      main.removeCallbacks(noList)
      main.postDelayed(noList, if ((push?.speed ?: 0f) < FAST) 0 else 280)
      return
    }
    if (state == State.LEAVES && expected == HOME && atHome()) {
      expected = null
      val at = turn
      // Drawn is not yet seen: out of an app the home screen needs a few pictures more, and is black until then.
      // Drawn under the phone's own list is not seen either.
      if (fromHome && !beneath) whenDrawn(screen) { if (at == turn) clear() } else seen(screen, at)
    } else if (state == State.LEAVES && expected != null && expected == OwnApps.of(screen)) {
      val at = turn
      whenDrawn(screen) { if (at == turn) filledIn(screen, at) }
    } else if (growing && atHome()) fade(140) // back already, before the app was there
    else if (state == State.OPEN && !atHome()) other()
    else if (state == State.OPEN && lulled && homeWas == null) {
      val at = turn
      main.postDelayed({ if (at == turn && state == State.OPEN && atHome()) copy(screen) { if (at == turn) homeWas = it } }, slowly(screen, 500))
    }
  }

  /** The page as it is, point for point, though this list lies over it. [then] on the main thread. */
  private fun copy(screen: Activity, small: ((ByteArray) -> Unit)? = null, then: (Bitmap) -> Unit) {
    val page = screen.window?.peekDecorView() ?: return
    if (Build.VERSION.SDK_INT < 26 || page.width <= 0 || page.height < page.width) return
    painter.execute {
      runCatching {
        val copy = Bitmap.createBitmap(page.width, page.height, Bitmap.Config.ARGB_8888)
        PixelCopy.request(screen.window, copy, { result ->
          if (result == PixelCopy.SUCCESS) painter.execute {
            val fast = runCatching { copy.copy(Bitmap.Config.HARDWARE, false) }.getOrNull() ?: copy
            main.post { then(fast) }
            if (small != null) worker.execute {
              runCatching { ByteArrayOutputStream(400_000).also { copy.compress(Bitmap.CompressFormat.JPEG, 92, it) }.toByteArray().let(small) }
            }
          }
        }, main)
      }
    }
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
   * it, without a movement of the phone's own. [name]: a second copy's under its full name. False: the phone's own way, please.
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
    expected = Copies.packageOf(name)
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
    // An app of the launcher's own is made on this very thread: begun at once, it let the card stand still half way for a third of a
    // second (the owner's film of 31 Dec). So the card fills the screen first.
    val first = own && t.optBoolean("ownAfter", true)
    picture(screen, at) { if (!first) v.postOnAnimation { main.post(go) } }
    main.postDelayed(go, if (first) slowly(service, 520) else t.optLong("cover", 140))
    v.grow(app, RectF(icon.left / d, icon.top / d, icon.right / d, icon.bottom / d)) { if (at == turn) { filled = true; if (first) v.postOnAnimation { main.post(go) } else if (arrived) fade(GOES_MS) } }
    main.postDelayed({ if (at == turn) runCatching { OwnScreens.strip?.lands(name, null) } }, t.optLong("lands", 160))
    return true
  }

  /**
   * The home screen after an app: until it has the focus and has been drawn twice, Android still shows the phone's wallpaper in
   * its place. Not waited for longer than a moment.
   */
  private fun seen(screen: Activity, at: Int) {
    var done = false
    val go = { if (!done && at == turn) { done = true; clear() } }
    fun look(looks: Int) {
      if (done || at != turn) return
      if (!screen.hasWindowFocus() && looks < 12) main.postDelayed({ look(looks + 1) }, slowly(screen, 35))
      else whenDrawn(screen) { whenDrawn(screen) { main.postDelayed(go, slowly(screen, 50)) } }
    }
    look(0)
    main.postDelayed(go, slowly(screen, 900))
  }

  private fun whenDrawn(screen: Activity, then: () -> Unit) {
    val page = screen.window?.peekDecorView()
    if (Build.VERSION.SDK_INT >= 29 && page != null && page.isAttachedToWindow) {
      page.viewTreeObserver.registerFrameCommitCallback { main.post(then) }
      page.invalidate()
    } else main.postDelayed(then, 60)
  }

  /**
   * It never told: it is there all the same, or never comes. But as long as the phone's own list, or an app that was left, is what
   * lies under this, this stays a little longer.
   */
  private var lateSince = 0L
  private val late: Runnable = object : Runnable {
    override fun run() {
      if (state != State.LEAVES) return
      val own = service ?: return goes()
      val now = SystemClock.uptimeMillis()
      val first = lateSince == 0L
      if (first) lateSince = now
      if (now - lateSince > slowly(own, 2400)) return goes()
      val at = turn
      eyes.execute {
        val name = front(own).name
        main.post {
          if (at != turn || state != State.LEAVES) return@post
          val home = expected == HOME
          if (home && atHome() || !home && (name == null || !isPhones(name, own) || name == expected)) return@post goes()
          if (first && home) runCatching { own.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_HOME) }
          main.postDelayed(this, slowly(own, 350))
        }
      }
    }
  }
  private fun goes() { if (expected == HOME) clear() else { arrived = true; if (filled) fade(GOES_MS) } }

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
    val (opens, page) = RecentList.door(own, app.name)
    if (!opens) { feel("no"); return v.say("This app can’t be opened") }
    feel("tap")
    state = State.LEAVES
    leftFor = app.name
    leftAt = SystemClock.uptimeMillis()
    expected = Copies.packageOf(app.name)
    arrived = false
    told = false
    askedAt = 0L
    filled = false
    val at = turn
    still()
    if (app.name == over && quietly && !beneath && !lulled) {
      // It is still there, just under this: nothing has to be opened.
      main.removeCallbacks(lull)
      v.fill(card) { if (at == turn) fade(90) }
      main.postDelayed({ if (at == turn) runCatching { lowers() } }, 170)
      main.postDelayed({ if (at == turn) remove() }, slowly(own, 1300))
      return
    }
    v.fill(card) { if (at == turn) { filled = true; if (arrived) fade(150) } }
    // The bar is that of the app as its picture reaches it.
    main.postDelayed({ if (at == turn) runCatching { OwnScreens.strip?.lands(app.name, page) } }, 170)
    // All of the screen at once: asked for no movement at all, Android would play its own, a page from the right.
    afterList(own) {
      askedAt = SystemClock.uptimeMillis()
      val started = runCatching { RecentList.start(own, app.name, Launching.whole(v).toBundle()) }.onFailure { Log.w(TAG, "recents: not opened (${it.javaClass.simpleName})") }.getOrDefault(false)
      if (started) { main.postDelayed(late, slowly(own, 1300)); main.postDelayed({ sees(own, at) }, slowly(own, 260)) } else { arrived = true; if (filled) fade(180) }
    }
  }

  /**
   * Android doesn't always say that an app is in front again that was only covered by the phone's own list: its picture lay there for
   * more than a second, and took no touch. So it is looked for too.
   */
  private fun sees(own: LockScreenService, at: Int, looks: Int = 0) {
    if (at != turn || state != State.LEAVES || told || looks > 10) return
    eyes.execute {
      val name = front(own).name
      main.post {
        if (at != turn || state != State.LEAVES || told) return@post
        if (name != null && name == expected) came() else main.postDelayed({ sees(own, at, looks + 1) }, slowly(own, 100))
      }
    }
  }

  private fun came() {
    if (state != State.LEAVES || arrived || told) return
    told = true
    main.removeCallbacks(late)
    val at = turn
    // Its first picture is on the screen a moment after its word; an app's that Android opens, once it has moved it there. Gone
    // sooner, this would let what lies behind be seen in between.
    val stay = service?.takeIf { askedAt > 0 }?.let { askedAt + slowly(it, tune(it).optLong("stays", STAYS)) - SystemClock.uptimeMillis() } ?: 0L
    main.postDelayed({
      if (at == turn && state == State.LEAVES) {
        arrived = true
        if (filled) fade(GOES_MS)
      }
    }, maxOf(70L, stay))
  }

  /** So long, and longer on a very slow phone (`patience`). */
  private fun slowly(context: Context, time: Long) = (time * tune(context).optDouble("patience", 1.0)).toLong()

  /** The app that was last told of. */
  private var last: String? = null

  /** Another window came to the front, says Android. */
  fun window(from: String, name: String, own: LockScreenService) {
    if (from != own.packageName && from != "android" && from != "com.android.systemui" && !isPhones(from, own) && (Copies.has(from) || own.packageManager.getLaunchIntentForPackage(from) != null)) {
      last = from
      leads(own, from, name)
      Copies.came(own, from)
    }
    if (!atHome() && !isUp && from != "com.android.systemui" && !isPhones(from, own)) stirs()
    if (state == State.LEAVES) {
      if (from == expected || expected == "") came()
      return
    }
    if (state != State.OPEN && state != State.PEEK) return
    // Whatever the phone's own launcher has to say: its list may lie under this one, and never takes the place of it.
    if (from == own.packageName || from == "android" || from == "com.android.systemui" || isPhones(from, own)) return
    // Nor has the app that this was opened out of: it goes on under the list, and may still have been on its way in.
    if (from == over?.let(Copies::packageOf)) return
    // Its own page, or only something of an app that lies behind?
    if (sought.put(from, turn) != turn) looksFor(own, from, turn)
  }

  /** The apps that have told of a page while the list was open, each with the [turn] of that list. */
  private val sought = mutableMapOf<String, Int>()
  /** A call, for one: its page is on the screen only a while after its word, and would lie unseen under the list. */
  private fun looksFor(own: LockScreenService, from: String, at: Int, looks: Int = 0) {
    main.postDelayed({
      if (at != turn || state != State.OPEN && state != State.PEEK) return@postDelayed
      eyes.execute {
        val name = front(own).name
        main.post {
          if (at != turn) return@post
          if (name == from && state == State.OPEN) other()
          else if (looks < 5) looksFor(own, from, at, looks + 1)
          else sought.remove(from)
        }
      }
    }, slowly(own, 160L shl looks))
  }

  /** A call, an alarm: something else is on the screen now. */
  private fun other() {
    if (state != State.OPEN) return
    Log.w(TAG, "recents: something else came to the front")
    state = State.LEAVES
    still()
    fade(160)
  }

  /** The screen goes off: gone at once, and nothing of the phone's own is left open. */
  fun drop() {
    HomeEdge.off()
    if (state == State.AWAY) return
    if (state == State.OPEN && !atHome()) goHome()
    remove()
  }

  /** The screen turned, or another of the phone's settings changed: an open list is laid anew, all else is gone at once. */
  private var shape: Configuration? = null
  fun turned(now: Configuration) {
    val before = shape
    shape = Configuration(now)
    if (state == State.OPEN && before != null && before.uiMode == now.uiMode && before.fontScale == now.fontScale && before.densityDpi == now.densityDpi) {
      HomeEdge.off()
      view?.line = service?.let(::line)
      return
    }
    drop()
  }
  private fun lies(own: Context) = own.resources.configuration.orientation == Configuration.ORIENTATION_LANDSCAPE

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

  /** Taken off the phone's own list from here, while this one is open. */
  private val shut = HashSet<String>()
  /**
   * Which one of the phone's own cards it is, of those with this very name: two copies of an app have one name. Counted from the
   * newest. -1: there is only this one.
   */
  private fun place(app: Recent): Int {
    val alike = list.orEmpty().filter { it.label == app.label && it.name !in synchronized(shut) { shut.toSet() } }
    return if (alike.size < 2) -1 else alike.indexOfFirst { it.name == app.name }
  }

  override fun closed(apps: List<Recent>) {
    kept = null
    // Not put first again: it is closed.
    if (apps.any { it.name == leading() }) led = null
    val own = service ?: return
    val v = view
    val all = v != null && v.cards.none { !it.gone && it.app !in apps }
    worker.execute { RecentList.close(own, apps.map { it.name }) }
    phones {
      if (!(all && apps.size > 1 && PhoneList.closeAll(own))) apps.take(6).forEach { if (PhoneList.close(own, it.label, place(it))) synchronized(shut) { shut += it.name } }
      // Its own movement comes to an end first: only then has it let go of the app.
      SystemClock.sleep(slowly(own, 340))
    }
  }

  override fun locked(app: Recent, on: Boolean) {
    kept = null
    val own = service ?: return
    worker.execute { RecentList.lock(own, app.name, on) }
    // The phone's cleaner only heeds its own lock.
    phones { PhoneList.menu(own, app.label, if (on) "Lock" else "Unlock", place(app)) }
  }

  override fun chosen(app: Recent, deed: Deed) {
    if (deed == Deed.HIDE) kept = null
    val own = service ?: return
    when (deed) {
      Deed.HIDE -> {
        worker.execute { RecentList.hide(own, app.name, app.hidden) }
        phones { PhoneList.menu(own, app.label, if (app.hidden) "Hide content" else "Show content", place(app)) }
      }
      Deed.INFO -> if (Copies.isOne(app.name)) page { Copies.details(own, app.name, it) }
        else page(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", if (OwnApps.isOne(app.name)) own.packageName else app.name, null)))
      Deed.MANAGE -> leaveTo("recents")
      Deed.FLOAT -> float(own, app)
      Deed.SPLIT -> split(app)
      Deed.LOCK -> {}
    }
  }

  /** One of Android's pages. */
  private fun page(intent: Intent) = page { options -> service?.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), options) }
  private fun page(opens: (android.os.Bundle) -> Unit) {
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
    runCatching { opens(Launching.whole(v).toBundle()) }
    main.postDelayed(late, slowly(own, 1100))
  }

  private fun float(own: LockScreenService, app: Recent) {
    val v = view ?: return
    val card = v.cardOf(app) ?: return
    val at = turn
    v.shrink(card)
    phones {}
    AppWindows.float(own, app, beneath, place(app)) { ok ->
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

  /** The app for the other half is chosen here, and never on the phone's own page for that. */
  private fun split(app: Recent) {
    calls()
    view?.let { v -> v.cardOf(app)?.let(v::pick) }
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
    // Whatever the phone shows on the way there lies under this card.
    pausedUntil = SystemClock.uptimeMillis() + 60_000
    val at = turn
    v.fill(card) {}
    AppWindows.pair(own, first, second, beneath, place(first), place(second)) { ok ->
      pausedUntil = SystemClock.uptimeMillis() + 900
      if (at == turn) { filled = true; fade(200) }
      if (!ok) AppWindows.tell(own, "Your phone doesn’t split the screen for these two apps")
    }
  }

  private const val HOME = "home"
  /** The parts of a phone's launcher that only its list has. */
  private val LISTS = listOf("overview_panel", "overview_actions_view", "recents_view", "clear_all", "task_view_single")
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
  private const val STAYS = 320L
  /** So long the card takes to let the app be seen. */
  private const val GOES_MS = 110L
  /** The card is on its way before the home screen is asked for: that wakes on the same thread, and holds everything up. */
  private const val AHEAD_MS = 60L
  /** A finger that the phone took at once: so long nothing is known of it, and the screen lies over everything as it is. */
  private const val LOST_MS = 1200L
  /** As long as this it may lie still before the phone takes it: it rested on the line first, or went up slowly. */
  private const val RESTED_MS = 900L
  /** The phone's launcher follows one: so long it takes at most until something has come of it, however slowly that finger goes. */
  private const val TOLD_MS = 1800L
  /** So long the app in front goes on under the open list, and so long the phone's own list is waited for, once it was called. */
  private const val LULL_MS = 1200L
  private const val LIST_MS = 1800L
  /** As far up as a finger mostly is when the phone's launcher follows it, in parts of the screen. */
  private const val FAR = 0.2f
  /** The highest that a phone may be found to take a finger, in dp from the foot. */
  private const val HIGHEST = 64f
  private val KEEP = 620L..1700L
}

/** Whole pictures of the launcher's own phone app or Messages ([name]), for its card: it has just been left. */
internal fun pictureOwn(activity: Activity, name: String) {
  if (Build.VERSION.SDK_INT < 26) return
  val window = activity.window ?: return
  val page = window.peekDecorView() ?: return
  if (page.width <= 0 || !page.isAttachedToWindow || RecentList.isHidden(activity, name)) return
  val (w, h) = AppPictures.size(page.width, page.height)
  runCatching {
    val copy = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
    PixelCopy.request(window, Rect(0, 0, page.width, page.height), copy, { if (it == PixelCopy.SUCCESS) AppPictures.put(name, copy) }, Handler(Looper.getMainLooper()))
  }
}
