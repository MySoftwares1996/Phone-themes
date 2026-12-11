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
  }

  override fun getMainComponentName(): String = "controlcenter"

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
