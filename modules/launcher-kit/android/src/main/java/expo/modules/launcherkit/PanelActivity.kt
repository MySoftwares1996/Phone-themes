package expo.modules.launcherkit

import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Build
import android.os.SystemClock
import android.view.WindowManager
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import java.lang.ref.WeakReference
import org.json.JSONObject

/** Where the launcher's settings are kept (LauncherKitModule). */
private const val PREFS = "launcher_kit"

/**
 * The Notification Center or Control Center as a screen of its own, so it opens over any app and closing it goes
 * back there. Shows the JS component "panel"; which of the two is the launch prop "panel".
 */
class PanelActivity : ReactActivity() {
  private var openedAt = 0L
  /** What is behind this window is blurred by the phone itself; the panel's tint can then be light. */
  private var blurred = false
  /** How far, in pixels; 0 for not at all. The status bar over it does the same to its own ground. */
  var radius = 0
    private set

  override fun onCreate(savedInstanceState: Bundle?) {
    // Worked out first: the JavaScript is told as it starts.
    radius = blurRadius()
    blurred = radius > 0
    super.onCreate(null)
    if (radius > 0 && Build.VERSION.SDK_INT >= 31) {
      window.addFlags(WindowManager.LayoutParams.FLAG_BLUR_BEHIND)
      window.attributes = window.attributes.also { it.blurBehindRadius = radius }
    }
    openedAt = SystemClock.uptimeMillis()
    stepsBack = false
    waiting = false
    overridePendingTransition(0, 0)
    // Never behind the lock, to appear later at unlock.
    if (getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true) finish()
  }

  override fun getMainComponentName(): String = "panel"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
    object : DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled) {
      override fun getLaunchOptions(): Bundle =
        Bundle().apply {
          putString("panel", wanted)
          putBoolean("blurred", blurred)
        }
    }

  /**
   * How far the phone is asked to blur behind, in pixels, as chosen under Appearance. 0 where it can't: before
   * Android 12, on a phone that has window blur switched off, and with Battery saver on.
   */
  private fun blurRadius(): Int {
    if (Build.VERSION.SDK_INT < 31) return 0
    if (getSystemService(WindowManager::class.java)?.isCrossWindowBlurEnabled != true) return 0
    val level = runCatching {
      val prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      JSONObject(prefs.getString("setting:launcherSettings", null) ?: "{}").optString("panelBlur")
    }.getOrDefault("")
    val dp = when (level) {
      "light" -> 20f
      "strong" -> 50f
      else -> 36f
    }
    return (dp * resources.displayMetrics.density).toInt()
  }

  /** Pulled again while open: show the side that was pulled now. */
  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    // One pull can be reported twice (the strip, then Android's panel it set off).
    if (SystemClock.uptimeMillis() - openedAt < 600) return
    recreate()
  }

  override fun onResume() {
    super.onResume()
    front = WeakReference(this)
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
    /** The panel last in front, for a picture of it. */
    @Volatile var front: WeakReference<PanelActivity>? = null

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
