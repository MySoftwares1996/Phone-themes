package expo.modules.launcherkit

import android.app.Activity
import android.app.Application
import android.content.Context
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.util.Log
import android.view.KeyboardShortcutGroup
import android.view.Menu
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.Window
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import com.facebook.react.ReactApplication
import java.lang.ref.WeakReference
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/**
 * The launcher's own screens (home, lock screen, centres, phone app, Messages) and which of them is in front. While the launcher
 * draws the status bar, each of them puts Android's away, so that the page itself is seen behind the bar. Not the
 * centres: they are see-through, and the bar covers Android's over them.
 */
object OwnScreens : Application.ActivityLifecycleCallbacks {
  /** Screens drawn by this app, up to the very top. Others in its package (a photo cropper) are like any other app's. */
  private val NAMES = setOf("MainActivity", "LockScreenActivity", "PanelActivity", "DialerActivity", "InCallActivity", "MessagesActivity")
  /** Android's bar slides away in a third of a second. */
  private const val SLIDE_MS = 600L
  /** Later than this the home screen was long in coming. */
  private const val LATE_MS = 400L
  private const val TAG = "PhoneThemes"

  private val main = Handler(Looper.getMainLooper())
  private var installed = false
  private var shown: WeakReference<Activity>? = null
  /** The bar, while the accessibility service runs. */
  internal var strip: StatusStrip? = null
  /** When the screen in front came there, or was last left. */
  var since = 0L
    private set

  val front: Activity? get() = shown?.get()

  /** Those that can be seen, the last to come at the end. */
  private val up = mutableListOf<WeakReference<Activity>>()
  /** What is seen through a centre that lies over one of them. */
  val behind: Activity? get() = up.lastOrNull { it.get().let { own -> own != null && own !is PanelActivity } }?.get()

  /**
   * The screen of a call is there, or was there when the phone went dark: Android puts it away then, and it is the first to be
   * seen when that is woken.
   */
  val callScreen: Boolean get() = callAsleep || callSeen
  /** It can be seen now, or is just coming up: Android's list of the windows may not have it yet. */
  val callSeen: Boolean get() = up.any { it.get().let { own -> own != null && !own.isFinishing && isCall(own) } }
  private var callAsleep = false
  private fun isCall(activity: Activity) = activity.javaClass.simpleName == "InCallActivity"

  /** Those of them that came over the home screen: Back leads there again. */
  private val overHome = java.util.WeakHashMap<Activity, Boolean>()
  fun fromHome(activity: Activity) = overHome[activity] == true

  /** The home screen. It lies behind everything, so Android hardly ever lets it go. */
  private var home: WeakReference<Activity>? = null
  val homePage: Activity? get() = home?.get()?.takeUnless { it.isFinishing || it.isDestroyed }

  private fun seen(activity: Activity, now: Boolean) {
    up.removeAll { it.get().let { own -> own == null || own === activity } }
    if (now) up += WeakReference(activity)
    if (activity.javaClass.simpleName == "MainActivity") home = WeakReference(activity)
  }

  private fun ours(activity: Activity) = activity.javaClass.simpleName in NAMES

  /** By the name of its class. */
  fun has(screen: String?) = screen?.substringAfterLast('.') in NAMES

  /** On the main thread. [now]: a screen that was already there before anything was watching. */
  fun install(context: Context, now: Activity? = null) {
    if (!installed) {
      (context.applicationContext as? Application ?: return).registerActivityLifecycleCallbacks(this)
      installed = true
    }
    if (now != null && front == null && !now.isFinishing && !now.isDestroyed && now.window?.peekDecorView()?.windowVisibility == View.VISIBLE) {
      seen(now, true)
      // Something else may have been opened over it while the launcher was still starting.
      if ((now as? LifecycleOwner)?.lifecycle?.currentState?.isAtLeast(Lifecycle.State.RESUMED) != false) onActivityResumed(now)
    }
  }

  override fun onActivityStarted(activity: Activity) {
    if (!ours(activity)) return
    if (isCall(activity)) behind.let { CallFlight.comes(it?.javaClass?.simpleName == "MainActivity", if (it == null) Copies.inFront(strip?.inFront) else OwnApps.of(it)) }
    if (OwnApps.of(activity) != null) {
      val under = behind
      // Nothing of the launcher's under it: another app, which Back leads to; or the phone was only asleep.
      if (under != null && under !== activity) overHome[activity] = under.javaClass.simpleName == "MainActivity"
      else if (Copies.inFront(strip?.inFront)?.let { it != activity.packageName && !OwnApps.isOne(it) } == true) overHome[activity] = false
    }
    seen(activity, true)
    if (isCall(activity)) callAsleep = false
    follow(activity)
    bars(activity)
    speed(activity)
    if (activity.javaClass.simpleName == "MainActivity") runCatching { timed(activity) }
  }

  private val clock by lazy { Executors.newSingleThreadScheduledExecutor() }

  /**
   * The home screen comes back from behind an app. Until it is drawn the phone's bare wallpaper is seen: where that takes long,
   * the problem report says how long, and what the launcher was busy with.
   */
  private fun timed(activity: Activity) {
    if (Build.VERSION.SDK_INT < 29) return
    val page = activity.window?.peekDecorView()?.takeIf { it.isAttachedToWindow } ?: return
    val awake = activity.getSystemService(PowerManager::class.java)?.isInteractive == true
    if (!awake) return
    val from = SystemClock.uptimeMillis()
    val drawn = AtomicBoolean()
    page.viewTreeObserver.registerFrameCommitCallback {
      drawn.set(true)
      val took = SystemClock.uptimeMillis() - from
      if (took > LATE_MS) Log.w(TAG, "Home: drawn only after $took ms")
    }
    clock.schedule({
      if (!drawn.get()) Log.w(TAG, "Home: not drawn yet, busy with " + main.looper.thread.stackTrace.take(16)
        .joinToString(" < ") { "${it.className.substringAfterLast('.')}.${it.methodName}:${it.lineNumber}" })
    }, LATE_MS, TimeUnit.MILLISECONDS)
  }

  /**
   * As many pictures a second as this screen can show, for the launcher's own screens: a phone may keep an app it does not
   * know at 60. Only while something moves on them, so at rest it costs nothing. Off under Settings → Movement and touch.
   */
  fun speed(activity: Activity) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return
    runCatching {
      val full = activity.getSharedPreferences("launcher_kit", Context.MODE_PRIVATE).getString("setting:fastScreen", "on") != "off"
      val wanted = if (full) Launching.most(activity) else 0f
      val at = activity.window.attributes
      if (at.preferredRefreshRate != wanted) {
        at.preferredRefreshRate = wanted
        activity.window.attributes = at
      }
      if (Build.VERSION.SDK_INT >= 35) {
        val rate = if (full) View.REQUESTED_FRAME_RATE_CATEGORY_HIGH else View.REQUESTED_FRAME_RATE_CATEGORY_DEFAULT
        (activity.window.decorView as? ViewGroup)?.propagateRequestedFrameRate(rate, true)
      }
    }
  }

  /** Chosen just now: for every screen that can be seen. */
  fun speed() = up.toList().forEach { it.get()?.let(::speed) }

  /**
   * How Android's bar goes is settled as this screen gets the say over it, which is with the focus: it slides away at
   * once, or fades out over a second and a half (two bars) if it may come back for a moment only. So that is asked for
   * a little later.
   */
  private fun follow(activity: Activity) {
    val page = activity.window?.decorView ?: return
    if (page.getTag(R.id.launcherkit_bar_followed) == true) return
    page.setTag(R.id.launcherkit_bar_followed, true)
    activity.window.callback?.let { activity.window.callback = Look(it, WeakReference(activity), activity.javaClass.simpleName == "MainActivity") }
    if (activity is PanelActivity) return
    page.viewTreeObserver.addOnWindowFocusChangeListener {
      if (strip?.working == true) settle(activity)
      if (activity.javaClass.simpleName == "MainActivity") runCatching { RecentApps.homeFocus(activity, it) }
    }
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return
    val screen = WeakReference(activity)
    runCatching {
      activity.window.insetsController?.addOnControllableInsetsChangedListener { _, types ->
        screen.get()?.let { strip?.decides(it, types and WindowInsets.Type.statusBars() != 0) }
      }
    }
  }

  /**
   * Sees a finger that comes down from the top edge, where Android may answer with its own bar. On the [home] screen one that
   * comes up from the bottom edge is on its way to recent apps, and is that list's from then on.
   */
  private class Look(private val own: Window.Callback, private val page: WeakReference<Activity>, private val home: Boolean) : Window.Callback by own {
    /** This finger is the page's no more, whatever it still does. */
    private var over = false

    /** The page lets go of it, as when the phone takes a finger away. */
    private fun stop(event: MotionEvent) {
      over = true
      val end = MotionEvent.obtain(event).apply { action = MotionEvent.ACTION_CANCEL }
      own.dispatchTouchEvent(end)
      end.recycle()
    }

    override fun dispatchTouchEvent(event: MotionEvent?): Boolean {
      if (event != null) runCatching {
        val screen = page.get()
        if (event.actionMasked == MotionEvent.ACTION_DOWN) over = false
        Launching.touched(event)
        if (event.actionMasked == MotionEvent.ACTION_DOWN && screen != null && !RecentApps.atEdge(screen, event)) RecentApps.noteTouch()
        if (home && (event.actionMasked == MotionEvent.ACTION_UP || event.actionMasked == MotionEvent.ACTION_CANCEL)) RecentApps.rests()
        strip?.finger(event)
        if (screen != null && isCall(screen)) CallFlight.finger(screen, event) { stop(event) }
        if (home && screen != null) RecentApps.finger(screen, event) { stop(event) }
        // A centre was pulled down with a second finger while this one rested on the page: lifted, it would still press what
        // it began on, and an app would open under the centre.
        if (!over && event.actionMasked != MotionEvent.ACTION_DOWN && screen != null && front !== screen && !screen.hasWindowFocus()) stop(event)
      }
      return if (over) true else own.dispatchTouchEvent(event)
    }

    // What Android gives a body of its own is not handed on by itself.
    override fun onProvideKeyboardShortcuts(data: MutableList<KeyboardShortcutGroup>?, menu: Menu?, deviceId: Int) {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) own.onProvideKeyboardShortcuts(data, menu, deviceId)
    }

    override fun onPointerCaptureChanged(hasCapture: Boolean) {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) own.onPointerCaptureChanged(hasCapture)
    }
  }

  private fun settle(activity: Activity) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return
    runCatching {
      val bars = activity.window.insetsController ?: return
      bars.systemBarsBehavior = WindowInsetsController.BEHAVIOR_DEFAULT
      // With Android's own panel at the top edge, one pull is to bring that: it would only bring back the bar else.
      if (!topSwipe(activity)) return
      main.postDelayed({
        if (strip?.working == true && activity.hasWindowFocus()) bars.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
      }, SLIDE_MS)
    }
  }

  private fun topSwipe(context: Context) =
    context.getSharedPreferences("launcher_kit", Context.MODE_PRIVATE).getString("setting:${TopSwipe.SETTING}", "on") != "off"

  override fun onActivityResumed(activity: Activity) {
    if (!ours(activity)) return
    // On the way home by a swipe Android shows the next screen first and tells the one before only afterwards that it goes.
    front?.let {
      if (it === activity) return@let
      Log.w(TAG, "Bar: ${activity.javaClass.simpleName} came before ${it.javaClass.simpleName} had gone")
      if (isCall(it)) CallFlight.left(it)
      left(it)
      handOver(it)
    }
    shown = WeakReference(activity)
    since = SystemClock.uptimeMillis()
    bars(activity)
    strip?.ownCame(activity)
    RecentApps.ownCame()
    if (activity.javaClass.simpleName == "MainActivity") CallFlight.homeCame()
    if (isCall(activity)) CallFlight.changes()
    HomeEdge.soon()
  }

  override fun onActivityPaused(activity: Activity) {
    if (front !== activity) return
    if (isCall(activity)) CallFlight.left(activity)
    OwnApps.of(activity)?.let { pictureOwn(activity, it) }
    left(activity)
    if (activity.javaClass.simpleName == "MainActivity") runCatching { RecentApps.homeLeft(activity) }
    HomeEdge.soon()
    passOn(activity)
  }

  /**
   * React Native takes the end of the screen it spoke to last for the end of the whole app, and lets go of every picture it
   * keeps. A centre, the lock screen or a call that ends over another app is no such end: Home came back without wallpaper
   * and icons then, until they were read again. So it hears that the home screen, which is still there behind, is the one
   * that goes. [from] says so itself in a moment; that is once too often, and the screens take no notice of it.
   */
  private fun passOn(from: Activity) = runCatching {
    val behind = home?.get()?.takeUnless { it === from || it.isFinishing || it.isDestroyed } ?: return@runCatching
    val host = (from.application as? ReactApplication)?.reactHost ?: return@runCatching
    // While one of the launcher's screens is in front, this only changes which of them that is.
    host.onHostResume(behind)
    host.onHostPause(behind)
  }

  /**
   * React Native counts on the usual order: told of the next screen first, it would go on speaking to [from] (whether the
   * words of the bar are black, what Back does), and would not tell the launcher that it is in front again. So it hears
   * now that [from] goes. Heard once more when Android says it, it is none the worse (the screens skip that check).
   */
  private fun handOver(from: Activity) = runCatching { (from.application as? ReactApplication)?.reactHost?.onHostPause(from) }

  private fun left(activity: Activity) {
    shown = null
    since = SystemClock.uptimeMillis()
    strip?.ownLeft(activity)
  }

  /** Whether Android's bar is there on this screen: the screen asks for it, or Android forces it (over a call, under a banner). */
  fun asksForBar(activity: Activity): Boolean =
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && activity.window?.peekDecorView()?.rootWindowInsets?.isVisible(WindowInsets.Type.statusBars()) == true

  /** Puts Android's status bar away on this screen, or gives it back. */
  fun bars(activity: Activity) {
    val hide = strip?.working == true
    val mark = activity.window?.decorView ?: return
    if (activity is PanelActivity) {
      if (hide) runCatching { reachTop(activity) }
      return
    }
    // Given back only where it was taken: a screen may hide it for reasons of its own.
    if (!hide && mark.getTag(R.id.launcherkit_bar_hidden) != true) return
    mark.setTag(R.id.launcherkit_bar_hidden, hide)
    runCatching {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        val bars = activity.window.insetsController ?: return
        if (hide) {
          reachTop(activity)
          settle(activity)
          bars.hide(WindowInsets.Type.statusBars())
        } else {
          bars.show(WindowInsets.Type.statusBars())
        }
      } else if (hide) {
        reachTop(activity)
        activity.window.addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN)
      } else {
        activity.window.clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN)
      }
    }
  }

  /** Without its bar, Android would otherwise start a page only below the camera. */
  private fun reachTop(activity: Activity) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return
    val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
    else WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
    val at = activity.window.attributes
    if (at.layoutInDisplayCutoutMode == mode || at.layoutInDisplayCutoutMode == WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES) return
    at.layoutInDisplayCutoutMode = mode
    activity.window.attributes = at
  }

  /** The page in front asks for black words (it says so to Android, as any app does). */
  fun wantsDark(activity: Activity): Boolean = runCatching {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      ((activity.window.insetsController?.systemBarsAppearance ?: 0) and WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS) != 0
    } else {
      @Suppress("DEPRECATION")
      (activity.window.decorView.systemUiVisibility and View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR) != 0
    }
  }.getOrDefault(false)

  override fun onActivityCreated(activity: Activity, state: Bundle?) {}
  override fun onActivityStopped(activity: Activity) {
    seen(activity, false)
    // Not one that was closed, or sent away with the phone in use.
    if (isCall(activity)) callAsleep = !activity.isFinishing && activity.getSystemService(PowerManager::class.java)?.isInteractive != true
    // One that turns to the other centre is there again at once.
    if (!activity.isChangingConfigurations) strip?.gone(activity)
  }

  override fun onActivitySaveInstanceState(activity: Activity, state: Bundle) {}
  override fun onActivityDestroyed(activity: Activity) {
    if (isCall(activity)) callAsleep = false
    onActivityPaused(activity)
  }
}
