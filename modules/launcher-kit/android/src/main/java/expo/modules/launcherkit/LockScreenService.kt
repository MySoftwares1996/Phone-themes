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
 * turned on under Accessibility. It hears the screen going off and nothing else; it reads no screen and no typing.
 */
class LockScreenService : AccessibilityService() {
  private var watching = false
  private val screen = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) = LockScreenActivity.show(this@LockScreenService)
  }

  override fun onServiceConnected() {
    CrashLog.install(this)
    if (!watching) watching = runCatching { registerReceiver(screen, IntentFilter(Intent.ACTION_SCREEN_OFF)) }.isSuccess
  }

  override fun onDestroy() {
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
