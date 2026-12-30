package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.res.Configuration
import android.provider.Settings
import android.util.Log
import android.view.KeyEvent
import android.view.accessibility.AccessibilityEvent

/**
 * The one service the user turns on under Accessibility. It opens the lock screen as the screen goes off (Android
 * only allows that from such a service), shows the charging animation, draws the status bar ([StatusStrip]) and runs the
 * swipe from the top of any screen ([TopSwipe]). It looks at which system windows are open; it reads no typing.
 */
class LockScreenService : AccessibilityService() {
  private var watching = false
  private val charging by lazy { ChargingOverlay(this) }
  private var topSwipe: TopSwipe? = null
  private var strip: StatusStrip? = null
  private var volume: VolumeKeys? = null
  private var reminder: ChargeReminder? = null
  private val screen = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
      when (intent?.action) {
        Intent.ACTION_SCREEN_OFF -> {
          charging.remove()
          runCatching { RecentApps.drop() }
          runCatching { strip?.screen(awake = false) }
          volume?.stop()
          topSwipe?.sync(off = true)
          LockScreenActivity.show(this@LockScreenService)
        }
        Intent.ACTION_SCREEN_ON -> {
          runCatching { strip?.screen(awake = true) }
          topSwipe?.sync()
          // Woken to the phone's own lock screen, the launcher's having been closed meanwhile.
          LockScreenActivity.comeBack(this@LockScreenService)
        }
        Intent.ACTION_USER_PRESENT -> {
          topSwipe?.sync()
          runCatching { strip?.unlocked() }
        }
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
    if (strip == null) strip = StatusStrip(this).also { made ->
      runCatching { made.start() }.onFailure { Log.w("PhoneThemes", "Status bar couldn't start: ${it.javaClass.simpleName}") }
    }
    if (reminder == null) reminder = ChargeReminder(this).also { runCatching { it.register() } }
    runCatching { RecentsOverride.ready(this) }
  }

  /** The screen turned or changed size: the strips are made again to fit. */
  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    runCatching { RecentApps.drop() }
    topSwipe?.restart()
    volume?.stop()
    runCatching { strip?.configured() }
  }

  override fun onTrimMemory(level: Int) {
    super.onTrimMemory(level)
    if (level >= TRIM_MEMORY_RUNNING_LOW) AppPictures.fewer(3)
  }

  override fun onDestroy() {
    runCatching { RecentApps.drop() }
    if (instance === this) instance = null
    topSwipe?.stop()
    topSwipe = null
    volume?.stop()
    volume = null
    runCatching { strip?.stop() }
    strip = null
    charging.remove()
    reminder?.let { runCatching { unregisterReceiver(it) } }
    reminder = null
    if (watching) runCatching { unregisterReceiver(screen) }
    watching = false
    super.onDestroy()
  }

  /** Runs for every window change on the phone: a failure here must never take the launcher down. */
  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    if (event == null) return
    runCatching { strip?.onEvent(event) }
    // Taps and scrolling only tell the status bar that the page behind it may have changed.
    if (event.eventType == AccessibilityEvent.TYPE_VIEW_CLICKED || event.eventType == AccessibilityEvent.TYPE_VIEW_SCROLLED) return
    runCatching { topSwipe?.onEvent(event) }
    runCatching { RecentsOverride.onEvent(this, event) }
  }

  /** Only the volume keys are looked at; every other one goes on at once. */
  override fun onKeyEvent(event: KeyEvent?): Boolean {
    if (event == null) return false
    return runCatching { (volume ?: VolumeKeys(this).also { volume = it }).key(event) }.getOrDefault(false)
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
