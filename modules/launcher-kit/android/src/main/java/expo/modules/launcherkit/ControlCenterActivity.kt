package expo.modules.launcherkit

import android.os.Bundle
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

/**
 * The control centre as its own transparent screen, so it can open over any
 * app (from the edge swipe zone). Renders the JS component "controlcenter".
 */
class ControlCenterActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
    overridePendingTransition(0, 0)
  }

  override fun getMainComponentName(): String = "controlcenter"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
    DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)

  override fun finish() {
    super.finish()
    overridePendingTransition(0, 0)
  }
}
