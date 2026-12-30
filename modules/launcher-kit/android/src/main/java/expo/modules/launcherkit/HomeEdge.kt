package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.annotation.SuppressLint
import android.app.Activity
import android.app.KeyguardManager
import android.content.Context
import android.content.res.Configuration
import android.graphics.Path
import android.graphics.PixelFormat
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.os.PowerManager
import android.os.Process
import android.os.SystemClock
import android.provider.Settings
import android.util.Log
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewTreeObserver
import android.view.WindowInsets
import android.view.WindowManager
import android.view.accessibility.AccessibilityWindowInfo
import java.lang.ref.WeakReference
import kotlin.math.abs

/**
 * The foot of the screen, where a swipe up begins. A phone may keep that part for itself and never tell the page of a finger
 * there (seen on ColorOS: the launcher's own list then came only after the phone's). A see-through strip over it, laid by the
 * accessibility service, hears it first. Over the home screen it hands everything on to the page, which does with it what it
 * always does; over any other app [RecentApps] follows the finger itself.
 *
 * The phone's own launcher listens along with every touch, whatever lies on top. [taps] ends that for the finger that is down:
 * a tap on a tiny window of our own ([spot]) comes from another "device", and Android lets go of the finger for everyone who
 * hears that tap. This strip does not, and goes on hearing the finger to its end (Android 14 and later; proved on 15).
 *
 * It is a race with that launcher, so strip and spot live on a thread of their own ([quick]): nothing that the app is busy with
 * holds the tap up. All else is told to the main thread, movement by movement.
 */
internal object HomeEdge {
  private const val TAG = "PhoneThemes"
  private val main = Handler(Looper.getMainLooper())
  private val quick by lazy { Handler(HandlerThread("foot", Process.THREAD_PRIORITY_URGENT_DISPLAY).apply { start() }.looper) }
  private var strip: View? = null
  private var spot: View? = null
  /** How the strip is to lie; what is on the screen follows it on the thread of its own. */
  private var laid: WindowManager.LayoutParams? = null
  private var page = WeakReference<Activity>(null)
  private var layout: ViewTreeObserver.OnGlobalLayoutListener? = null
  private var focus: ViewTreeObserver.OnWindowFocusChangeListener? = null
  /** A finger is on it: nothing of it is changed until that is lifted. */
  @Volatile private var held = false
  @Volatile private var lastDown = 0L

  private fun wm(own: Context) = own.getSystemService(WindowManager::class.java)
  private fun swipes(own: Context) = Settings.Secure.getInt(own.contentResolver, "navigation_mode", 0) == 2
  private fun may(own: LockScreenService) = Build.VERSION.SDK_INT >= 30 && RecentsOverride.isOn(own) && RecentApps.works(own) && swipes(own)

  // ---- Taking the finger away from the phone ----

  /** The tap has landed: the finger that is down is ours alone. As it was for the movement that is being told. */
  var taken = false
    private set
  // These belong to the quick thread.
  @Volatile private var got = false
  private var wanted = false
  private var tries = 0
  private var x0 = 0f
  private var y0 = 0f
  private var never = true
  private val rests = Runnable(::taps)

  /** From now on the phone itself hears no more of the finger. */
  private fun taps() {
    val own = LockScreenService.instance ?: return
    if (wanted || got || never || spot == null) return
    wanted = true
    tries = 0
    tap(own)
  }

  /** It is over, or came too late: no further tap. */
  private fun enough() {
    wanted = false
    quick.removeCallbacks(rests)
  }

  private fun tap(own: LockScreenService) {
    val at = IntArray(2).also { spot?.getLocationOnScreen(it) ?: return }
    val path = Path().apply { moveTo(at[0] + SPOT / 2f, at[1] + SPOT / 2f) }
    val asked = runCatching {
      own.dispatchGesture(GestureDescription.Builder().addStroke(GestureDescription.StrokeDescription(path, 0, 1)).build(), object : AccessibilityService.GestureResultCallback() {
        // The finger's next movement pushes a tap aside that was still on its way: once more.
        override fun onCancelled(gesture: GestureDescription?) { if (wanted && !got && tries++ < MOST_TRIES) tap(own) }
      }, quick)
    }.getOrDefault(false)
    if (!asked) Log.w(TAG, "recents: the tap at the foot was refused")
  }

  /** On the quick thread: whether this finger is to be taken, long before the page or the list has been told of it. */
  private fun decide(e: MotionEvent) {
    val own = LockScreenService.instance ?: return
    when (e.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        got = false
        enough()
        x0 = e.rawX
        y0 = e.rawY
        never = Build.VERSION.SDK_INT < 34 || !RecentList.tune(own).optBoolean("take", true) || !RecentApps.willing()
        if (never) return
        when (val rest = RecentApps.haste(own)) {
          0L -> taps()
          else -> if (rest > 0) quick.postDelayed(rests, (rest - (SystemClock.uptimeMillis() - e.eventTime)).coerceAtLeast(0))
        }
      }
      MotionEvent.ACTION_MOVE -> {
        if (never || wanted || got) return
        val d = own.resources.displayMetrics.density
        val up = (y0 - e.rawY) / d
        val aside = abs(e.rawX - x0) / d
        // Along the line the phone goes from app to app.
        if (aside > up && aside > ASIDE) { never = true; quick.removeCallbacks(rests) } else if (up >= TAKE && up > aside) taps()
      }
      MotionEvent.ACTION_POINTER_DOWN -> { never = true; quick.removeCallbacks(rests) }
      else -> { never = true; enough() }
    }
  }

  // ---- The strip ----

  private fun params(wide: Int, tall: Int, gravity: Int, title: String) = WindowManager.LayoutParams(
    wide, tall, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or WindowManager.LayoutParams.FLAG_SPLIT_TOUCH or
      WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
    PixelFormat.TRANSLUCENT,
  ).also {
    it.gravity = gravity
    it.title = title
    it.windowAnimations = 0
    if (Build.VERSION.SDK_INT >= 30) {
      it.fitInsetsTypes = 0
      it.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
    }
  }

  private var hears: ((MotionEvent) -> Unit)? = null

  @SuppressLint("ClickableViewAccessibility")
  private fun lay(own: LockScreenService, tall: Int, heard: (MotionEvent) -> Unit) {
    val view = View(own)
    hears = heard
    view.setOnTouchListener { _, e ->
      if (e.actionMasked == MotionEvent.ACTION_CANCEL && Build.VERSION.SDK_INT == 34 && (got || wanted)) {
        // The first Android 14 lets go of the finger for this strip too: it is heard by the service itself then.
        val end = MotionEvent.obtain(e)
        quick.postDelayed({ if (got) main.post { taken = true; listen(true) } else { enough(); tell(end) }; end.recycle() }, 30)
        return@setOnTouchListener true
      }
      if (e.actionMasked == MotionEvent.ACTION_DOWN) {
        held = true
        lastDown = e.downTime
        // Every movement at once, not only with the next picture.
        if (Build.VERSION.SDK_INT >= 30) view.requestUnbufferedDispatch(e)
      }
      runCatching { decide(e) }
      tell(e)
      true
    }
    val where = params(WindowManager.LayoutParams.MATCH_PARENT, tall, Gravity.BOTTOM, "PhoneThemesFoot")
    laid = where
    strip = view
    // Under the round corner of the screen, where no finger goes.
    val tiny = if (Build.VERSION.SDK_INT < 34) null else View(own)
    tiny?.setOnTouchListener { _, e ->
      if (e.actionMasked == MotionEvent.ACTION_DOWN && wanted) {
        got = true
        enough()
        val after = tries + 1
        main.post {
          taken = true
          Log.i(TAG, "recents: the finger is ours after $after tap(s)")
          RecentApps.taken()
        }
      } else if (e.actionMasked == MotionEvent.ACTION_DOWN && !got) main.post { RecentApps.takenLate() }
      true
    }
    spot = tiny
    val first = copy(where)
    quick.post {
      runCatching {
        wm(own).addView(view, first)
        if (tiny != null) wm(own).addView(tiny, params(SPOT, SPOT, Gravity.BOTTOM or Gravity.LEFT, "PhoneThemesSpot"))
      }.onFailure {
        Log.w(TAG, "recents: no strip at the foot (${it.javaClass.simpleName})")
        main.post { if (strip === view) off() }
      }
    }
  }

  private fun copy(p: WindowManager.LayoutParams) = WindowManager.LayoutParams().also { it.copyFrom(p) }

  /** The strip as [laid] says. */
  private fun follow() {
    val view = strip ?: return
    val now = copy(laid ?: return)
    quick.post { runCatching { wm(view.context).updateViewLayout(view, now) } }
  }

  /** One movement goes to the main thread, with what was known of the finger then. */
  private fun tell(e: MotionEvent) {
    val same = MotionEvent.obtain(e)
    val ours = got
    main.post {
      taken = ours
      over(same)
      same.recycle()
    }
  }

  /** To whom it belongs; and with its last word the strip is free again. */
  private fun over(e: MotionEvent) {
    runCatching { hears?.invoke(e) }.onFailure { Log.w(TAG, "recents: at the foot (${it.javaClass.simpleName})") }
    if (e.actionMasked != MotionEvent.ACTION_UP && e.actionMasked != MotionEvent.ACTION_CANCEL) return
    // The next finger may be down already, before the main thread has heard the end of this one.
    if (e.downTime >= lastDown) held = false
    soon()
  }

  // Android 14 as it first came: every touch goes to the service alone while it listens. Never for longer than this finger.
  private var listens = false
  private fun listen(on: Boolean) {
    main.removeCallbacks(silent)
    if (on == listens) return
    listens = on
    if (on) main.postDelayed(silent, SILENT_MS)
    LockScreenService.instance?.hear(on)
  }
  private val silent = Runnable {
    if (!listens) return@Runnable
    listen(false)
    val now = SystemClock.uptimeMillis()
    MotionEvent.obtain(now, now, MotionEvent.ACTION_CANCEL, 0f, 0f, 0).let { over(it); it.recycle() }
  }

  /** What the service hears, while it is asked to. */
  fun heard(e: MotionEvent) {
    if (!listens) return
    main.removeCallbacks(silent)
    val last = e.actionMasked == MotionEvent.ACTION_UP || e.actionMasked == MotionEvent.ACTION_CANCEL || e.actionMasked == MotionEvent.ACTION_DOWN
    if (last) listen(false) else main.postDelayed(silent, SILENT_MS)
    if (e.actionMasked != MotionEvent.ACTION_DOWN) over(e)
  }

  /** Over the home screen. */
  fun on(home: Activity) {
    off()
    val own = LockScreenService.instance ?: return
    if (!may(own) || !RecentList.tune(own).optBoolean("strip", true)) return
    val foot = home.window?.peekDecorView() ?: return
    if (foot.height < foot.width) return
    lay(own, RecentApps.zone(home).toInt()) { e ->
      val to = page.get()?.window?.callback ?: return@lay
      if (e.actionMasked == MotionEvent.ACTION_DOWN) Log.i(TAG, "recents: the strip at the foot hears a finger")
      // From this strip's own count to the page's, which fills the screen.
      val same = MotionEvent.obtain(e).apply { offsetLocation(e.rawX - e.x, e.rawY - e.y) }
      runCatching { to.dispatchTouchEvent(same) }
      same.recycle()
    }
    Log.i(TAG, "recents: the strip lies over the home screen")
    page = WeakReference(home)
    layout = ViewTreeObserver.OnGlobalLayoutListener { heed(home) }.also(foot.viewTreeObserver::addOnGlobalLayoutListener)
    focus = ViewTreeObserver.OnWindowFocusChangeListener { heed(home) }.also(foot.viewTreeObserver::addOnWindowFocusChangeListener)
    heed(home)
  }

  /** The keyboard's lowest row lies there, and what a small window of the page has there is that window's. */
  private fun heed(home: Activity) {
    if (Build.VERSION.SDK_INT < 30 || held) return
    val keys = home.window?.peekDecorView()?.rootWindowInsets?.isVisible(WindowInsets.Type.ime()) == true
    touchable(!keys && home.hasWindowFocus())
  }

  private fun touchable(on: Boolean) {
    val p = laid ?: return
    val not = WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
    val flags = if (on) p.flags and not.inv() else p.flags or not
    if (flags == p.flags) return
    p.flags = flags
    follow()
  }

  fun off() {
    page.get()?.window?.peekDecorView()?.viewTreeObserver?.takeIf { it.isAlive }?.let { seen ->
      layout?.let(seen::removeOnGlobalLayoutListener)
      focus?.let(seen::removeOnWindowFocusChangeListener)
    }
    layout = null
    focus = null
    page.clear()
    held = false
    hears = null
    listen(false)
    laid = null
    val gone = listOfNotNull(strip, spot)
    strip = null
    spot = null
    if (gone.isNotEmpty()) quick.post {
      enough()
      gone.forEach { runCatching { wm(it.context).removeViewImmediate(it) } }
    }
  }

  // ---- Over any other app ----

  private var due = false

  /** Something about the windows has changed: looked at once for the many changes that come together. */
  fun soon() {
    if (due) return
    due = true
    main.postDelayed({ due = false; runCatching(::look) }, 70)
    // Android tells late of what an app does with the bar at the foot.
    listOf(later, last).forEach(main::removeCallbacks)
    main.postDelayed(later, 700)
    main.postDelayed(last, 2200)
  }
  private val later = Runnable { runCatching(::look) }
  private val last = Runnable { runCatching(::look) }

  private fun look() {
    val own = LockScreenService.instance ?: return off()
    // The home screen looks after its own.
    if (page.get() != null || held) return
    // It was there before this service was: after a restart, or as its access is switched on.
    OwnScreens.front?.takeIf { it.javaClass.simpleName == "MainActivity" }?.let { return on(it) }
    val tall = height(own)
    if (tall <= 0) return off()
    if (strip == null || laid?.height != tall) {
      off()
      lay(own, tall, RecentApps::foot)
      Log.i(TAG, "recents: the strip lies over ${OwnScreens.strip?.inFront ?: "an app"}")
    }
    // The buttons beside the line that put the keyboard away stay free.
    val keys = runCatching { own.windows.any { it.type == AccessibilityWindowInfo.TYPE_INPUT_METHOD } }.getOrDefault(false)
    val p = laid ?: return
    val wide = if (keys) (own.resources.displayMetrics.widthPixels * 0.42f).toInt() else WindowManager.LayoutParams.MATCH_PARENT
    if (p.width != wide) {
      p.width = wide
      p.gravity = if (keys) Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL else Gravity.BOTTOM
      follow()
    }
    touchable(true)
  }

  /** How tall the strip is to be over the app in front; 0 where there is to be none. */
  private fun height(own: LockScreenService): Int {
    // Only where the finger can be taken: two lists would come one after the other else, as before.
    if (Build.VERSION.SDK_INT < 34 || !may(own) || !RecentList.tune(own).optBoolean("apps", true)) return 0
    if (own.resources.configuration.orientation == Configuration.ORIENTATION_LANDSCAPE) return 0
    if (own.getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true || own.getSystemService(PowerManager::class.java)?.isInteractive != true) return 0
    val front = OwnScreens.front
    if (front != null && front.javaClass.simpleName != "DialerActivity") return 0
    if (OwnScreens.strip?.let { !it.working || it.covered } != false) return 0
    val seen = runCatching { wm(own).currentWindowMetrics.windowInsets }.getOrNull() ?: return 0
    // A film or a game has put the line at the foot away: there the phone wants two swipes, and nothing is to be in the way.
    if (!seen.isVisible(WindowInsets.Type.navigationBars())) return 0
    val d = own.resources.displayMetrics.density
    val zone = seen.getInsetsIgnoringVisibility(WindowInsets.Type.mandatorySystemGestures()).bottom
    return zone.coerceIn((14 * d).toInt(), (32 * d).toInt())
  }

  /** A tap that the strip has swallowed goes on to what lies under it. */
  fun pass(x: Float, y: Float) {
    val own = LockScreenService.instance ?: return
    touchable(false)
    val back = Runnable { touchable(true) }
    // Not before Android knows that the strip lets it through.
    main.postDelayed({
      val path = Path().apply { moveTo(x, y) }
      val asked = runCatching {
        own.dispatchGesture(GestureDescription.Builder().addStroke(GestureDescription.StrokeDescription(path, 0, 40)).build(), object : AccessibilityService.GestureResultCallback() {
          override fun onCompleted(gesture: GestureDescription?) = back.run()
          override fun onCancelled(gesture: GestureDescription?) = back.run()
        }, main)
      }.getOrDefault(false)
      if (!asked) back.run()
    }, 36)
    main.postDelayed(back, 900)
  }

  /** Whether it was a tap, and none of a long press or a swipe. */
  fun isTap(e: MotionEvent, x: Float, y: Float, density: Float) =
    e.eventTime - e.downTime < 350 && abs(e.rawX - x) < 9 * density && abs(e.rawY - y) < 9 * density

  /** The tiny window's sides, in pixels. */
  private const val SPOT = 5
  private const val MOST_TRIES = 14
  /** In dp: so far up it is taken from the phone, and so far along the edge it is not. */
  private const val TAKE = 1.4f
  private const val ASIDE = 5f
  private const val SILENT_MS = 3000L
}
