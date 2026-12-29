package expo.modules.launcherkit

import android.app.Activity
import android.app.Application
import android.content.Context
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.KeyboardShortcutGroup
import android.view.Menu
import android.view.MotionEvent
import android.view.View
import android.view.Window
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import java.lang.ref.WeakReference

/**
 * The launcher's own screens (home, lock screen, centres, phone app) and which of them is in front. While the launcher
 * draws the status bar, each of them puts Android's away, so that the page itself is seen behind the bar. Not the
 * centres: they are see-through, and the bar covers Android's over them.
 */
object OwnScreens : Application.ActivityLifecycleCallbacks {
  /** Screens drawn by this app, up to the very top. Others in its package (a photo cropper) are like any other app's. */
  private val NAMES = setOf("MainActivity", "LockScreenActivity", "PanelActivity", "DialerActivity", "InCallActivity")
  /** Android's bar slides away in a third of a second. */
  private const val SLIDE_MS = 600L

  private val main = Handler(Looper.getMainLooper())
  private var installed = false
  private var shown: WeakReference<Activity>? = null
  /** The bar, while the accessibility service runs. */
  internal var strip: StatusStrip? = null
  /** When the screen in front came there, or was last left. */
  var since = 0L
    private set

  val front: Activity? get() = shown?.get()

  private fun ours(activity: Activity) = activity.javaClass.simpleName in NAMES

  /** On the main thread. [now]: a screen that was already there before anything was watching. */
  fun install(context: Context, now: Activity? = null) {
    if (!installed) {
      (context.applicationContext as? Application ?: return).registerActivityLifecycleCallbacks(this)
      installed = true
    }
    if (now != null && front == null && now.window?.peekDecorView()?.windowVisibility == View.VISIBLE) onActivityResumed(now)
  }

  override fun onActivityStarted(activity: Activity) {
    if (!ours(activity)) return
    follow(activity)
    bars(activity)
  }

  /**
   * How Android's bar goes is settled as this screen gets the say over it, which is with the focus: it slides away at
   * once, or fades out over a second and a half (two bars) if it may come back for a moment only. So that is asked for
   * a little later.
   */
  private fun follow(activity: Activity) {
    val page = activity.window?.decorView ?: return
    if (page.getTag(R.id.launcherkit_bar_followed) == true) return
    page.setTag(R.id.launcherkit_bar_followed, true)
    activity.window.callback?.let { activity.window.callback = Look(it) }
    if (activity is PanelActivity) return
    page.viewTreeObserver.addOnWindowFocusChangeListener { if (strip?.working == true) settle(activity) }
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return
    val screen = WeakReference(activity)
    runCatching {
      activity.window.insetsController?.addOnControllableInsetsChangedListener { _, types ->
        screen.get()?.let { strip?.decides(it, types and WindowInsets.Type.statusBars() != 0) }
      }
    }
  }

  /** Sees a finger that comes down from the top edge, where Android may answer with its own bar. It changes nothing. */
  private class Look(private val own: Window.Callback) : Window.Callback by own {
    override fun dispatchTouchEvent(event: MotionEvent?): Boolean {
      if (event != null) runCatching { strip?.finger(event) }
      return own.dispatchTouchEvent(event)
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
    shown = WeakReference(activity)
    since = SystemClock.uptimeMillis()
    bars(activity)
    strip?.ownCame(activity)
  }

  override fun onActivityPaused(activity: Activity) {
    if (front !== activity) return
    shown = null
    since = SystemClock.uptimeMillis()
    strip?.ownLeft(activity)
  }

  /** Whether Android shows its bar on this screen because the screen asks for it. */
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
  override fun onActivityStopped(activity: Activity) {}
  override fun onActivitySaveInstanceState(activity: Activity, state: Bundle) {}
  override fun onActivityDestroyed(activity: Activity) {}
}
