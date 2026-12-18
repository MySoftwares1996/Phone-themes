package expo.modules.launcherkit

import android.content.Intent
import android.os.Bundle
import android.os.SystemClock
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

/**
 * The control centre as its own transparent screen, so it can open over any
 * app (from the edge swipe zones). Renders the JS component "controlcenter",
 * which shows the control centre or the notification centre (launch prop "panel").
 */
class ControlCenterActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
    openedAt = SystemClock.uptimeMillis()
    overridePendingTransition(0, 0)
    // Opened behind the lock anyway: leave rather than appear on unlock.
    if (getSystemService(android.app.KeyguardManager::class.java)?.isKeyguardLocked == true) finish()
  }

  override fun getMainComponentName(): String = "controlcenter"

  /**
   * The launcher's screens share one React Native engine. Android can show Home before this screen has
   * finished pausing (Home -> Phone app -> Home), and React Native then stops the app on its strict
   * "pausing an activity that is not the current one" check. That order is harmless: the screen is
   * paused either way, so the check is skipped here instead of crashing the launcher.
   */
  override fun onStart() {
    super.onStart()
    visible = true
  }

  override fun onStop() {
    visible = false
    super.onStop()
    // Left for Home or another app: close, as Android's shade does. Kept, the next pull showed this screen as it
    // was left (the wrong panel, old state). Not when the screen is only being redrawn (the theme's colours).
    if (!isChangingConfigurations && !isFinishing) finish()
  }

  override fun onPause() {
    try {
      super.onPause()
    } catch (e: AssertionError) {
      android.util.Log.w("PhoneThemes", "Paused out of order: ${e.message}")
    }
  }

  override fun createReactActivityDelegate(): ReactActivityDelegate =
    object : DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled) {
      override fun getLaunchOptions(): Bundle =
        Bundle().apply { putString("panel", this@ControlCenterActivity.intent.getStringExtra(EXTRA_PANEL) ?: EdgeTriggerService.PANEL_CONTROLS) }
    }

  /** Already open and the other corner was swiped: show that panel instead. */
  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    // The same pull reported twice (the top edge, then Android's own shade it set off): keep the panel that opened.
    // Rebuilding the screen for the other one made it flicker, come late or swap by itself.
    if (SystemClock.uptimeMillis() - openedAt < SAME_SWIPE_MS) {
      android.util.Log.i("PhoneThemes", "Panel: second open within ${SAME_SWIPE_MS} ms ignored")
      return
    }
    if (intent.getStringExtra(EXTRA_PANEL) != this.intent.getStringExtra(EXTRA_PANEL)) {
      openedAt = SystemClock.uptimeMillis()
      setIntent(intent)
      recreate()
    }
  }

  companion object {
    const val EXTRA_PANEL = "panel"
    private const val SAME_SWIPE_MS = 1500L

    /** When the panel screen opened (or last swapped panels). */
    @Volatile
    private var openedAt = 0L

    /** The panel screen is on screen now. */
    @Volatile
    var visible = false
      private set
  }

  override fun finish() {
    super.finish()
    overridePendingTransition(0, 0)
  }
}
