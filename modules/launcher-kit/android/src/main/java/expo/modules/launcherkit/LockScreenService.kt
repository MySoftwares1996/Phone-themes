package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.res.Configuration
import android.provider.Settings
import android.view.accessibility.AccessibilityEvent

/**
 * The one service the user turns on under Accessibility. It opens the lock screen as the screen goes off (Android
 * only allows that from such a service), shows the charging animation, and runs the swipe from the top of any screen
 * ([TopSwipe]). It looks at which system windows are open; it reads no typing.
 */
class LockScreenService : AccessibilityService() {
  private var watching = false
  private val charging by lazy { ChargingOverlay(this) }
  private var topSwipe: TopSwipe? = null
  private var reminder: ChargeReminder? = null
  private val screen = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
      when (intent?.action) {
        Intent.ACTION_SCREEN_OFF -> {
          charging.remove()
          topSwipe?.sync(off = true)
          LockScreenActivity.show(this@LockScreenService)
        }
        Intent.ACTION_SCREEN_ON -> {
          topSwipe?.sync()
          // Woken to the phone's own lock screen, the launcher's having been closed meanwhile.
          LockScreenActivity.comeBack(this@LockScreenService)
        }
        Intent.ACTION_USER_PRESENT -> topSwipe?.sync()
        Intent.ACTION_POWER_CONNECTED -> charging.show(true)
        Intent.ACTION_POWER_DISCONNECTED -> charging.show(false)
      }
    }
  }

  override fun onServiceConnected() {
    CrashLog.install(this)
    instance = this
    if (!watching) watching = runCatching {
      val filter = IntentFilter(Intent.ACTION_SCREEN_OFF)
      filter.addAction(Intent.ACTION_POWER_CONNECTED)
      filter.addAction(Intent.ACTION_POWER_DISCONNECTED)
      filter.addAction(Intent.ACTION_SCREEN_ON)
      filter.addAction(Intent.ACTION_USER_PRESENT)
      registerReceiver(screen, filter)
    }.isSuccess
    if (topSwipe == null) topSwipe = TopSwipe(this).also { it.start() }
    if (reminder == null) reminder = ChargeReminder(this).also { runCatching { it.register() } }
    // Switched back on by Bank mode as the screen went off: the lock screen is still wanted.
    if (getSystemService(android.os.PowerManager::class.java)?.isInteractive == false) runCatching { LockScreenActivity.show(this) }
  }

  /** The screen turned or changed size: the strips are made again to fit. */
  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    topSwipe?.restart()
  }

  override fun onDestroy() {
    if (instance === this) instance = null
    topSwipe?.stop()
    topSwipe = null
    charging.remove()
    reminder?.let { runCatching { unregisterReceiver(it) } }
    reminder = null
    if (watching) runCatching { unregisterReceiver(screen) }
    watching = false
    super.onDestroy()
  }

  /** Runs for every window change on the phone: a failure here must never take the launcher down. */
  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    runCatching {
      if (event == null) return
      topSwipe?.onEvent(event)
      if (event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) event.packageName?.let { BankPause.opened(this, it.toString()) }
    }
  }

  override fun onInterrupt() {}

  companion object {
    /** The connected service, which alone may take a screenshot, show the power menu or lock the phone. */
    @Volatile
    var instance: LockScreenService? = null
      private set

    fun isOn(context: Context): Boolean {
      val enabled = Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: return false
      val me = ComponentName(context, LockScreenService::class.java)
      return enabled.split(':').any { ComponentName.unflattenFromString(it) == me }
    }
  }
}
