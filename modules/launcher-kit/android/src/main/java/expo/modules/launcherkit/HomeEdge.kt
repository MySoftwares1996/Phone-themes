package expo.modules.launcherkit

import android.annotation.SuppressLint
import android.app.Activity
import android.graphics.PixelFormat
import android.os.Build
import android.provider.Settings
import android.util.Log
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewTreeObserver
import android.view.WindowInsets
import android.view.WindowManager
import java.lang.ref.WeakReference

/**
 * The foot of the home screen, where a swipe up begins. A phone may keep that part for itself and never tell the page of a
 * finger there (seen on ColorOS: the launcher's own list then came only after the phone's). A see-through strip over it, laid
 * by the accessibility service, hears it first and hands everything on to the page, which does with it what it always does.
 * Only while the home screen is in front, with no keyboard and nothing else of its own over it.
 */
internal object HomeEdge {
  private var strip: View? = null
  private var page = WeakReference<Activity>(null)
  private var layout: ViewTreeObserver.OnGlobalLayoutListener? = null
  private var focus: ViewTreeObserver.OnWindowFocusChangeListener? = null

  private fun swipes(own: LockScreenService) = Settings.Secure.getInt(own.contentResolver, "navigation_mode", 0) == 2

  @SuppressLint("ClickableViewAccessibility")
  fun on(home: Activity) {
    off()
    val own = LockScreenService.instance ?: return
    if (Build.VERSION.SDK_INT < 30 || !RecentsOverride.isOn(own) || !RecentApps.works(own) || !swipes(own)) return
    if (!RecentList.tune(own).optBoolean("strip", true)) return
    val foot = home.window?.peekDecorView() ?: return
    if (foot.height < foot.width) return
    val tall = RecentApps.zone(home).toInt()
    val view = View(own)
    view.setOnTouchListener { _, e ->
      val to = page.get()?.window?.callback ?: return@setOnTouchListener false
      if (e.actionMasked == MotionEvent.ACTION_DOWN) Log.i("PhoneThemes", "recents: the strip at the foot hears a finger")
      // From this strip's own count to the page's, which fills the screen.
      val same = MotionEvent.obtain(e).apply { offsetLocation(e.rawX - e.x, e.rawY - e.y) }
      runCatching { to.dispatchTouchEvent(same) }
      same.recycle()
      true
    }
    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT, tall, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
      PixelFormat.TRANSLUCENT,
    )
    params.gravity = Gravity.BOTTOM
    params.title = "PhoneThemesFoot"
    params.windowAnimations = 0
    params.fitInsetsTypes = 0
    params.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
    runCatching { own.getSystemService(WindowManager::class.java).addView(view, params) }
      .onFailure { Log.w("PhoneThemes", "recents: no strip at the foot (${it.javaClass.simpleName})"); return }
    strip = view
    page = WeakReference(home)
    layout = ViewTreeObserver.OnGlobalLayoutListener { heed(home) }.also(foot.viewTreeObserver::addOnGlobalLayoutListener)
    focus = ViewTreeObserver.OnWindowFocusChangeListener { heed(home) }.also(foot.viewTreeObserver::addOnWindowFocusChangeListener)
    heed(home)
  }

  /** The keyboard's lowest row lies there, and what a small window of the page has there is that window's. */
  private fun heed(home: Activity) {
    val view = strip ?: return
    if (Build.VERSION.SDK_INT < 30) return
    val p = view.layoutParams as? WindowManager.LayoutParams ?: return
    val keys = home.window?.peekDecorView()?.rootWindowInsets?.isVisible(WindowInsets.Type.ime()) == true
    val not = WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
    val flags = if (keys || !home.hasWindowFocus()) p.flags or not else p.flags and not.inv()
    if (flags == p.flags) return
    p.flags = flags
    runCatching { view.context.getSystemService(WindowManager::class.java).updateViewLayout(view, p) }
  }

  fun off() {
    page.get()?.window?.peekDecorView()?.viewTreeObserver?.takeIf { it.isAlive }?.let { seen ->
      layout?.let(seen::removeOnGlobalLayoutListener)
      focus?.let(seen::removeOnWindowFocusChangeListener)
    }
    layout = null
    focus = null
    page.clear()
    val view = strip ?: return
    strip = null
    runCatching { view.context.getSystemService(WindowManager::class.java).removeViewImmediate(view) }
  }
}
