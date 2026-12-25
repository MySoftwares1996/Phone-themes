package expo.modules.launcherkit

import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.graphics.Rect
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

/**
 * The Notification Center or Control Center as a screen of its own, so it opens over any app and closing it goes
 * back there. Shows the JS component "panel"; which of the two is the launch prop "panel".
 */
class PanelActivity : ReactActivity() {
  private var openedAt = 0L

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
    openedAt = SystemClock.uptimeMillis()
    stepsBack = false
    waiting = false
    overridePendingTransition(0, 0)
    // Never behind the lock, to appear later at unlock.
    if (getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true) finish()
  }

  /**
   * A sideways swipe from the screen's edge is Android's Back, which would close the panel where the person meant to
   * change sides. Over the middle of both edges the swipe is left to the panel (200 dp is the most Android allows).
   */
  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (!hasFocus || Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return
    val view = window.decorView
    val half = (100 * resources.displayMetrics.density).toInt()
    view.systemGestureExclusionRects = listOf(Rect(0, view.height / 2 - half, view.width, view.height / 2 + half))
  }

  override fun getMainComponentName(): String = "panel"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
    object : DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled) {
      override fun getLaunchOptions(): Bundle =
        Bundle().apply { putString("panel", wanted) }
    }

  /** Pulled again while open: show the side that was pulled now. */
  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    // One pull can be reported twice (the strip, then Android's panel it set off).
    if (SystemClock.uptimeMillis() - openedAt < 600) return
    recreate()
  }

  override fun onStart() {
    super.onStart()
    visible = true
  }

  /** Left for another app or Home: closed, as Android's own panel is. */
  override fun onStop() {
    visible = false
    super.onStop()
    if (!isChangingConfigurations && !isFinishing && !waiting) finish()
  }

  override fun onPause() {
    try {
      super.onPause()
    } catch (e: AssertionError) {
      android.util.Log.w("PhoneThemes", "Paused out of order: ${e.message}")
    }
  }

  /**
   * Back closes the panel, whatever the home screen behind it would do with Back (its JavaScript shares the panel's).
   * Only while the panel says it has a step of its own to go back (the tile editor, History) is Back handed to it.
   */
  @Deprecated("Back is handled here on purpose")
  override fun onBackPressed() {
    @Suppress("DEPRECATION")
    if (stepsBack) super.onBackPressed() else finish()
  }

  override fun finish() {
    super.finish()
    overridePendingTransition(0, 0)
  }

  companion object {
    @Volatile
    var visible = false
      private set

    /** A screen of ours is waiting for an answer (the code scanner): the panel stays to receive it. */
    @Volatile var waiting = false

    @Volatile var stepsBack = false

    /** The side last pulled. Kept here: a recreated activity is handed its first Intent again. */
    @Volatile private var wanted = TopSwipe.CONTROLS

    fun open(context: Context, panel: String) {
      if (context.getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true) return
      wanted = panel
      android.util.Log.i("PhoneThemes", "Opening the $panel centre")
      runCatching {
        context.startActivity(
          Intent(context, PanelActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION),
        )
      }.onFailure { android.util.Log.w("PhoneThemes", "Panel couldn't open: ${it.javaClass.simpleName}") }
    }
  }
}
