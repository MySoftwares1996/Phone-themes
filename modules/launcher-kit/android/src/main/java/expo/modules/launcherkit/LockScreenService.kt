package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.provider.Settings
import android.view.accessibility.AccessibilityEvent

/**
 * Lets the lock screen appear: Android only allows a screen to be opened from the background by a service the user
 * turned on under Accessibility. It hears the screen going off and the charger going in or out, and shows the
 * charging animation on top; it reads no screen and no typing.
 */
class LockScreenService : AccessibilityService() {
  private var watching = false
  private val charging by lazy { ChargingOverlay(this) }
  private val screen = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
      when (intent?.action) {
        Intent.ACTION_SCREEN_OFF -> {
          charging.remove()
          LockScreenActivity.show(this@LockScreenService)
        }
        Intent.ACTION_POWER_CONNECTED -> charging.show(true)
        Intent.ACTION_POWER_DISCONNECTED -> charging.show(false)
      }
    }
  }

  override fun onServiceConnected() {
    CrashLog.install(this)
    if (!watching) watching = runCatching {
      val filter = IntentFilter(Intent.ACTION_SCREEN_OFF)
      filter.addAction(Intent.ACTION_POWER_CONNECTED)
      filter.addAction(Intent.ACTION_POWER_DISCONNECTED)
      registerReceiver(screen, filter)
    }.isSuccess
  }

  override fun onDestroy() {
    charging.remove()
    if (watching) runCatching { unregisterReceiver(screen) }
    watching = false
    super.onDestroy()
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {}

  override fun onInterrupt() {}

  companion object {
    fun isOn(context: Context): Boolean {
      val enabled = Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: return false
      val me = ComponentName(context, LockScreenService::class.java)
      return enabled.split(':').any { ComponentName.unflattenFromString(it) == me }
    }
  }
}
