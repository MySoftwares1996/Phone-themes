package expo.modules.launcherkit

import android.content.Intent
import android.os.Bundle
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
    if (intent.getStringExtra(EXTRA_PANEL) != this.intent.getStringExtra(EXTRA_PANEL)) {
      setIntent(intent)
      recreate()
    }
  }

  companion object {
    const val EXTRA_PANEL = "panel"
  }

  override fun finish() {
    super.finish()
    overridePendingTransition(0, 0)
  }
}
