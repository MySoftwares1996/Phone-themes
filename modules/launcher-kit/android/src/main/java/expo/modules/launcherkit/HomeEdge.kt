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
import android.graphics.Rect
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
import java.util.concurrent.Executors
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
 *
 * Where the race is lost, or the strip hears nothing at all, the service listens to the screen itself for the rest of that finger
 * ([hear]): this comes before every window and before the phone's launcher.
 */
internal object HomeEdge {
  private const val TAG = "PhoneThemes"
  private const val SYSTEM = "com.android.systemui"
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

  /**
   * Swipes from the edges, and no buttons at the foot. A phone may keep a setting of its own for that: the bar at the foot tells
   * then, which is low without buttons, and the sides, where Back begins.
   */
  fun swipes(own: Context): Boolean {
    if (Settings.Secure.getInt(own.contentResolver, "navigation_mode", 0) == 2) return true
    if (Build.VERSION.SDK_INT < 30) return false
    val seen = runCatching { wm(own).maximumWindowMetrics.windowInsets }.getOrNull() ?: return false
    val bar = seen.getInsetsIgnoringVisibility(WindowInsets.Type.navigationBars())
    val sides = seen.getInsetsIgnoringVisibility(WindowInsets.Type.systemGestures())
    return maxOf(bar.bottom, bar.left, bar.right) < 34 * own.resources.displayMetrics.density && sides.left > 0 && sides.right > 0
  }

  private fun on(own: LockScreenService) = Build.VERSION.SDK_INT >= 30 && RecentsOverride.isOn(own) && RecentApps.works(own)
  private fun may(own: LockScreenService) = on(own) && swipes(own)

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
  /** It may become the list; and it goes along the line instead. */
  private var mine = false
  private var along = false
  private val rests = Runnable(::taps)

  /** From now on the phone itself hears no more of the finger. [anew]: it was taken away here, and is followed all the same. */
  private fun taps() = taps(anew = false)
  private fun taps(anew: Boolean) {
    val own = LockScreenService.instance ?: return
    if (anew) { wanted = false; unheard = true }
    if (wanted || got || never && !anew || spot == null) return
    wanted = true
    tries = 0
    tap(own)
  }

  /** Whether it landed is not told by [spot] where the foot is deaf: there Android's own word counts. */
  @Volatile private var unheard = false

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
        override fun onCompleted(gesture: GestureDescription?) { if (wanted && unheard) { got = true; enough() } }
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
        unheard = false
        along = false
        enough()
        x0 = e.rawX
        y0 = e.rawY
        mine = RecentApps.willing()
        never = Build.VERSION.SDK_INT < 34 || !RecentList.tune(own).optBoolean("take", true) || !mine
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
        if (aside > up && aside > ASIDE) { never = true; along = true; quick.removeCallbacks(rests) } else if (up >= TAKE && up > aside) taps()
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
      if (e.actionMasked == MotionEvent.ACTION_CANCEL && chase(own, e)) return@setOnTouchListener true
      if (e.actionMasked == MotionEvent.ACTION_DOWN) {
        held = true
        lastDown = e.downTime
        heardAt = SystemClock.uptimeMillis()
        fingers++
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
          landed++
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

  /** To whom it belongs; and with its last word the strip is free again. [ends] not: it is still down, though the phone took it away. */
  private fun over(e: MotionEvent, ends: Boolean = true) {
    runCatching { hears?.invoke(e) }.onFailure { Log.w(TAG, "recents: at the foot (${it.javaClass.simpleName}: ${it.message})") }
    if (!ends || !ends(e)) return
    // The next finger may be down already, before the main thread has heard the end of this one.
    if (e.downTime >= lastDown) held = false
    soon()
  }

  // ---- The service hears the screen itself ----

  /**
   * A phone may take the finger for itself as soon as it comes down, or never tell the strip of it at all. Android 14 and later let
   * the service listen to the screen itself: every touch goes to it alone then, and neither a window nor the phone's launcher hears
   * more of it. So only for the rest of this one finger, and never for long. It can only be switched over in the middle of a finger
   * if the service listens already: to a kind of thing that no phone has ([LockScreenService.hear]), from the first time on that a
   * finger was taken away on this phone, and from the start where the phones of that maker are known for it.
   */
  @Volatile var listens = false
    private set
  private var ready = false
  /** Something of the finger that is down was heard this way. */
  @Volatile private var follows = false
  /** The next one that was down already: a tap for what is on the screen by now. */
  private var next: Pair<Float, Float>? = null

  private fun kept(own: Context) = own.getSharedPreferences("launcherkit_recents", Context.MODE_PRIVATE)
  private fun ears(own: Context) = Build.VERSION.SDK_INT >= 34 && RecentList.tune(own).optBoolean("listen", true)

  /** A new service listens to nothing yet, and nothing of the one before lies on the screen. */
  fun born() {
    ready = false
    listens = false
    key = null
    keyAt = null
  }

  /** A finger at the foot that the page heard without the strip. */
  fun noted() {
    heardAt = SystemClock.uptimeMillis()
    fingers++
  }

  /** The service is there, or may be needed: it listens to nothing, but is ready to. */
  fun prepare(own: LockScreenService) {
    val wanted = ears(own) && may(own) && (Build.VERSION.SDK_INT == 34 || RecentList.tune(own).optBoolean("ears", RecentList.OPPO) || kept(own).getBoolean("ears", false))
    if (wanted == ready || listens) return
    ready = wanted
    quick.post { if (!listens) own.hear(false, wanted) }
    Log.w(TAG, "recents: ${if (ready) "ready to follow a finger that the phone takes" else "no ears of its own"}")
  }

  /** This phone takes the finger away: from the next one on it is followed. */
  private fun learn(own: LockScreenService) {
    if (ready || !ears(own) || kept(own).getBoolean("ears", false)) return
    kept(own).edit().putBoolean("ears", true).apply()
    // Not under a finger: what is still to come of that would be lost.
    main.postDelayed({ prepare(own) }, 1500)
  }

  /** On the quick thread, as the strip hears that the finger was taken from it. True: its end is not told yet, for it may go on. */
  private fun chase(own: LockScreenService, e: MotionEvent): Boolean {
    if (along || !mine) return false
    lost++
    if (!ready) { main.post { learn(own) }; return false }
    if (!ears(own)) return false
    // What is on the screen lies over everything at once, just as it is: whatever the phone does with this finger is not seen.
    val now = MotionEvent.obtain(e)
    main.post { runCatching { RecentApps.gone(now) }; now.recycle() }
    listen(own, takes = !got)
    val end = MotionEvent.obtain(e)
    quick.postDelayed({
      if (!follows) main.post { taken = got; over(end, ends = !listens); end.recycle() } else end.recycle()
    }, slowly(own, HEARD_MS))
    return true
  }

  /**
   * The phone's launcher says that it follows a finger, and none was heard here: the foot is deaf on this phone. True: from now on
   * the finger is followed here.
   */
  fun deaf(own: LockScreenService): Boolean {
    // Where no strip lies, nothing could end the phone's own following of it.
    if (held || SystemClock.uptimeMillis() - heardAt < 1200 || hears == null || spot == null || !swipes(own)) return false
    unheardOf++
    taken = false
    quick.post { got = false }
    if (!ready) { learn(own); return false }
    if (!ears(own) || listens) return false
    adopts = true
    listen(own, takes = true)
    return true
  }
  /** The phone's launcher loses it only once it is heard here: a flick that ended in between would be nobody's. */
  private val taking = Runnable { if (listens) taps(anew = true) }
  /** What is heard first of such a finger has no beginning. */
  private var adopts = false

  /** [takes]: and the phone's launcher is to lose it. */
  private fun listen(own: LockScreenService, takes: Boolean) {
    listens = true
    follows = false
    listenedAt = SystemClock.uptimeMillis()
    // Android is told on the quick thread, always: it may take its time to answer, and the main one has the list to bring.
    val tells = Runnable {
      if (!listens) return@Runnable
      own.hear(true, true)
      if (takes) quick.postDelayed(taking, FIRST_MS)
    }
    if (Looper.myLooper() === quick.looper) tells.run() else quick.post(tells)
    main.removeCallbacks(silent)
    // Nothing at all heard of it for this long, and it is over.
    main.postDelayed(silent, slowly(own, DEAF_MS))
    quick.removeCallbacks(guard)
    quick.postDelayed(guard, GUARD_MS)
  }
  private fun slowly(own: Context, time: Long) = (time * RecentList.tune(own).optDouble("patience", 1.0)).toLong()

  /** While the service listens nothing else on the phone can be touched: that ends in time, however busy the main thread is. */
  @Volatile private var listenedAt = 0L
  private val guard: Runnable = object : Runnable {
    override fun run() {
      if (!listens) return
      if (SystemClock.uptimeMillis() - listenedAt < GUARD_MS) { quick.postDelayed(this, 1000); return }
      Log.w(TAG, "recents: listened for too long")
      listens = false
      LockScreenService.instance?.hear(false, ready)
      // Its end will not be heard any more: what waits for that is free again, unless the next finger is down.
      val of = lastDown
      main.post { if (!listens && held && lastDown == of) ended() }
    }
  }

  private fun deafen() {
    main.removeCallbacks(silent)
    adopts = false
    next = null
    if (!listens) return
    listens = false
    follows = false
    quick.post { if (!listens) LockScreenService.instance?.hear(false, ready) }
  }

  private val silent = Runnable {
    if (!listens) return@Runnable
    val had = follows
    deafen()
    if (had || held) ended()
  }
  /** A finger of which no more is heard. */
  private fun ended() {
    val now = SystemClock.uptimeMillis()
    MotionEvent.obtain(now, now, MotionEvent.ACTION_CANCEL, 0f, 0f, 0).let { over(it); it.recycle() }
  }

  /** What the service hears, while it is asked to. */
  fun heard(e: MotionEvent) {
    if (!listens) return
    listenedAt = SystemClock.uptimeMillis()
    main.removeCallbacks(silent)
    main.postDelayed(silent, SILENT_MS)
    if (e.actionMasked == MotionEvent.ACTION_DOWN) {
      // The end of the one before was not heard. This one is for what is on the screen, which would not be told of it.
      held = false
      follows = true
      next = e.rawX to e.rawY
    }
    val tapped = next
    if (tapped != null) {
      if (RecentApps.touch(e)) { if (ends(e)) deafen(); return }
      if (!ends(e)) return
      val tap = e.actionMasked == MotionEvent.ACTION_UP && isTap(e, tapped.first, tapped.second, density())
      deafen()
      if (tap) pass(tapped.first, tapped.second)
      return
    }
    follows = true
    taken = true
    heardAt = SystemClock.uptimeMillis()
    if (adopts) { adopts = false; RecentApps.adopt(e) }
    if (ends(e)) { over(e); deafen() } else over(e, ends = false)
  }

  private fun ends(e: MotionEvent) = e.actionMasked == MotionEvent.ACTION_UP || e.actionMasked == MotionEvent.ACTION_CANCEL
  private fun density() = LockScreenService.instance?.resources?.displayMetrics?.density ?: 3f

  /** The list has come: a finger of which nothing was heard is of no more use, and the screen is everyone's again. */
  fun risen() {
    if (listens && !follows) { held = false; deafen() }
  }

  // ---- For the problem report ----

  /** When a finger at the foot was last heard. */
  @Volatile var heardAt = 0L
    private set
  private var fingers = 0
  private var landed = 0
  private var lost = 0
  private var unheardOf = 0

  fun says(own: LockScreenService): String {
    val d = own.resources.displayMetrics.density
    val seen = if (Build.VERSION.SDK_INT >= 30) runCatching { wm(own).maximumWindowMetrics.windowInsets }.getOrNull() else null
    fun part(type: Int) = seen?.getInsetsIgnoringVisibility(type)?.let { (it.bottom / d).toInt() }
    return "Android ${Build.VERSION.SDK_INT}, navigation_mode ${Settings.Secure.getInt(own.contentResolver, "navigation_mode", -1)}, swipes ${swipes(own)}, " +
      "foot ${part(WindowInsets.Type.navigationBars())} dp, phone's part ${part(WindowInsets.Type.mandatorySystemGestures())} dp, strip ${laid?.height?.let { (it / d).toInt() }} dp, " +
      "fingers heard $fingers, made ours $landed, taken by the phone $lost, not heard of $unheardOf, ears $ready"
  }

  /** Over the home screen. */
  fun on(home: Activity) {
    // It has come back while a finger from there is still followed.
    if (strip != null && page.get() === home && (held || listens)) return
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
    prepare(own)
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
    deafen()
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
    prepare(own)
    button(own)
    if (held || listens || RecentApps.isUp) return
    // The home screen looks after its own; but it has gone while a finger was still followed there.
    page.get()?.let { if (OwnScreens.front === it) return else off() }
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
    // Before Android 14 the finger can't be taken from the phone: there the app's picture goes along with it until it is, and lies
    // over what the phone does with it from then on.
    if (Build.VERSION.SDK_INT < RecentList.tune(own).optInt("appsFrom", 30) || !may(own) || !RecentList.tune(own).optBoolean("apps", true)) return 0
    if (lies(own) && !RecentList.tune(own).optBoolean("lying", true)) return 0
    if (own.getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true || own.getSystemService(PowerManager::class.java)?.isInteractive != true) return 0
    val front = OwnScreens.front
    if (front != null && OwnApps.of(front) == null && !CallFlight.over(front)) return 0
    if (OwnScreens.strip?.let { it.working && it.covered } != false) return 0
    val seen = runCatching { wm(own).currentWindowMetrics.windowInsets }.getOrNull() ?: return 0
    val d = own.resources.displayMetrics.density
    val zone = seen.getInsetsIgnoringVisibility(WindowInsets.Type.mandatorySystemGestures()).bottom
    // A film or a game has put the line at the foot away: there the phone wants two swipes, and nothing is to be in the way of the
    // first. That brings the line back for a few seconds, and the second one is this strip's.
    if (!seen.isVisible(WindowInsets.Type.navigationBars()) && !returns(own)) return 0
    return maxOf(zone.coerceIn((14 * d).toInt(), (32 * d).toInt()), (RecentApps.higher(own).coerceAtMost(38f) * d).toInt())
  }

  private fun lies(own: Context) = own.resources.configuration.orientation == Configuration.ORIENTATION_LANDSCAPE

  /** The app that hides the line, once the line was really seen to be gone there: some phones list it even then. */
  private var bare: String? = null

  /** Whether the line has come back over an app that hides it. */
  private fun returns(own: LockScreenService): Boolean {
    val metrics = wm(own).maximumWindowMetrics.bounds
    val at = Rect()
    val listed = runCatching {
      own.windows.any {
        it.getBoundsInScreen(at)
        it.type == AccessibilityWindowInfo.TYPE_SYSTEM && at.bottom >= metrics.bottom - 2 && at.height() in 1..(64 * density()).toInt() && at.width() >= metrics.width() / 3
      }
    }.getOrDefault(false)
    val app = OwnScreens.strip?.inFront
    if (!listed) { bare = app; return false }
    return app != null && bare == app
  }

  // ---- Buttons at the foot in place of swipes ----

  private val eyes by lazy { Executors.newSingleThreadExecutor() }
  private var key: View? = null
  private var keyAt: Rect? = null

  /** With three buttons a see-through window lies over the one for recent apps: a tap there opens this list, never the phone's. */
  private fun button(own: LockScreenService) {
    if (Build.VERSION.SDK_INT < 28 || !RecentsOverride.isOn(own) || !RecentApps.works(own) || !RecentList.tune(own).optBoolean("key", true) || swipes(own) ||
      own.getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true) return keyOff()
    eyes.execute {
      val at = runCatching {
        // On newer phones the home app draws the three buttons ("Taskbar"), not SystemUI.
        own.windows.filter { it.type == AccessibilityWindowInfo.TYPE_SYSTEM }.mapNotNull { it.root }.filter { it.packageName != null && it.packageName != own.packageName }
          .flatMap { it.findAccessibilityNodeInfosByViewId("${it.packageName}:id/recent_apps") }.firstOrNull { it.isVisibleToUser }?.let { Rect().also(it::getBoundsInScreen) }
      }.getOrNull()?.takeUnless { it.isEmpty }
      main.post { if (LockScreenService.instance === own) runCatching { over(own, at) } }
    }
  }

  @SuppressLint("ClickableViewAccessibility", "RtlHardcoded")
  private fun over(own: LockScreenService, at: Rect?) {
    if (at == keyAt) return
    keyOff()
    if (at == null) return
    val view = View(own)
    val d = own.resources.displayMetrics.density
    var x = 0f
    var y = 0f
    view.contentDescription = "Recent apps"
    view.setOnTouchListener { _, e ->
      if (e.actionMasked == MotionEvent.ACTION_DOWN) { x = e.rawX; y = e.rawY; heardAt = SystemClock.uptimeMillis() }
      if (e.actionMasked == MotionEvent.ACTION_UP && abs(e.rawX - x) < 24 * d && abs(e.rawY - y) < 24 * d) view.performClick()
      true
    }
    view.setOnClickListener { RecentApps.pressed(own) }
    val where = params(at.width(), at.height(), Gravity.TOP or Gravity.LEFT, "PhoneThemesKey").apply { this.x = at.left; this.y = at.top }
    keyWas = at
    runCatching { wm(own).addView(view, where); key = view; keyAt = at }.onFailure { Log.w(TAG, "recents: nothing over the phone's button (${it.javaClass.simpleName})") }
    Log.i(TAG, "recents: over the phone's button at $at")
  }

  /** Whether that place on the screen, in pixels, is the phone's button for recent apps. */
  fun onKey(own: Context, x: Float, y: Float) = !swipes(own) && (keyAt ?: keyWas)?.contains(x.toInt(), y.toInt()) == true
  /** Where it last was: under the list Android may not tell of it. */
  private var keyWas: Rect? = null

  private fun keyOff() {
    key?.let { runCatching { wm(it.context).removeViewImmediate(it) } }
    key = null
    keyAt = null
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
  /** So long the service is given to hear the finger before that is taken from the phone. */
  private const val FIRST_MS = 40L
  private const val SILENT_MS = 3000L
  private const val DEAF_MS = 1300L
  private const val GUARD_MS = 4500L
  /** So long it takes at most until the service hears the finger, while that moves. */
  private const val HEARD_MS = 70L
}
