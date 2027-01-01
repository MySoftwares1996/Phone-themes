package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.res.Configuration
import android.os.Build
import android.os.SystemClock
import android.provider.Settings
import android.util.Log
import android.view.InputDevice
import android.view.KeyEvent
import android.view.MotionEvent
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
  /** The automatic brightness. */
  var light: AutoLight? = null
    private set
  /** Darker than the lowest brightness. */
  var dim: ExtraDim? = null
    private set
  private var low: LowBattery? = null
  private var knock: BackTap? = null
  private var limits: AppLimits? = null
  private var beside: StandBy? = null
  private var cover: LockCover? = null
  /** The screen went dark, and nothing said yet that it is lit again; and when that was last told. */
  private var isDark = false
  private var darkAt = 0L
  private val screen = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
      when (intent?.action) {
        // These two may come late, when the phone has been woken, or put away, again: the display told of it before (`LockCover`).
        Intent.ACTION_SCREEN_OFF -> dark()
        Intent.ACTION_SCREEN_ON -> {
          lit()
          if (!isDark) topSwipe?.sync()
        }
        Intent.ACTION_USER_PRESENT -> {
          LockScreenActivity.unlockedNow()
          runCatching { beside?.sync() }
          cover?.away()
          topSwipe?.sync()
          runCatching { strip?.unlocked() }
          HomeEdge.soon()
        }
        Intent.ACTION_TIME_TICK -> RecentApps.goesOn()
        Intent.ACTION_POWER_CONNECTED -> { runCatching { beside?.power(true) }; charging.show(true) }
        Intent.ACTION_POWER_DISCONNECTED -> { runCatching { beside?.power(false) }; charging.show(false) }
      }
    }
  }

  /** Connected before, and not ended since. */
  private var linked = false

  /** Android says that its panels are to close, and why: the phone's launcher does as its list of recent apps begins to open. */
  private var hearing = false
  private val dialogs = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
      runCatching { RecentApps.sign(this@LockScreenService, intent?.getStringExtra("reason")) }
    }
  }

  private fun dark() {
    if (isDark) return
    if (LockScreenActivity.awake(this)) {
      // Woken again since. Unless the display told in time, the lock screen was not even asked for.
      if (SystemClock.uptimeMillis() - darkAt < LATE_MS || !LockScreenActivity.locked(this)) return
      LockScreenActivity.screenOff(this)
      LockScreenActivity.comeBack(this)
      cover?.lit()
      return
    }
    isDark = true
    darkAt = SystemClock.uptimeMillis()
    charging.remove()
    runCatching { RecentApps.drop() }
    runCatching { strip?.screen(awake = false) }
    volume?.stop()
    runCatching { light?.screen(false) }
    runCatching { dim?.screen(false) }
    runCatching { knock?.screen(false) }
    runCatching { limits?.front(null) }
    runCatching { beside?.screen(false) }
    topSwipe?.sync(off = true)
    LockScreenActivity.screenOff(this)
    cover?.dark()
  }

  private fun lit() {
    if (!isDark || !LockScreenActivity.awake(this)) return
    isDark = false
    cover?.lit()
    runCatching { light?.screen(true) }
    runCatching { dim?.screen(true) }
    runCatching { strip?.screen(awake = true) }
    runCatching { knock?.screen(true) }
    runCatching { beside?.screen(true) }
    runCatching { NightRoutine.soon(this) }
    runCatching { FocusModes.soon(this) }
    topSwipe?.sync()
    // Woken to the phone's own lock screen, the launcher's having been closed meanwhile.
    LockScreenActivity.comeBack(this)
  }

  /** Something of these was changed in Settings. On the main thread. */
  fun extras() {
    runCatching { knock?.sync() }
    runCatching { beside?.sync() }
    runCatching { limits?.changed() }
  }

  /** The phone's own lock screen is in front: hidden until the launcher's has come over it. */
  fun coverLock() {
    cover?.put()
  }

  override fun onServiceConnected() {
    CrashLog.install(this)
    instance = this
    isDark = !LockScreenActivity.awake(this)
    HomeEdge.born()
    runCatching { Copies.watch(this) }
    runCatching { RecentApps.turned(resources.configuration) }
    if (!hearing) hearing = runCatching {
      val filter = IntentFilter(@Suppress("DEPRECATION") Intent.ACTION_CLOSE_SYSTEM_DIALOGS)
      if (Build.VERSION.SDK_INT >= 33) registerReceiver(dialogs, filter, RECEIVER_EXPORTED) else registerReceiver(dialogs, filter)
    }.isSuccess
    if (!watching) watching = runCatching {
      val filter = IntentFilter(Intent.ACTION_SCREEN_OFF)
      filter.addAction(Intent.ACTION_TIME_TICK)
      filter.addAction(Intent.ACTION_POWER_CONNECTED)
      filter.addAction(Intent.ACTION_POWER_DISCONNECTED)
      filter.addAction(Intent.ACTION_SCREEN_ON)
      filter.addAction(Intent.ACTION_USER_PRESENT)
      registerReceiver(screen, filter)
    }.isSuccess
    // Connected a second time without an end before it: every window went with the first connection.
    val anew = linked
    linked = true
    if (anew) {
      Log.w("PhoneThemes", "Connected anew")
      runCatching { RecentApps.drop() }
      runCatching { cover?.away() }
    }
    if (topSwipe == null) topSwipe = TopSwipe(this).also { it.start() } else if (anew) runCatching { topSwipe?.restart() }
    if (strip == null) strip = StatusStrip(this).also { made ->
      runCatching { made.start() }.onFailure { Log.w("PhoneThemes", "Status bar couldn't start: ${it.javaClass.simpleName}") }
    } else if (anew) runCatching { strip?.anew() }
    if (cover == null) cover = LockCover(this) { dark -> if (dark) dark() else lit() }.also { it.start() }
    if (reminder == null) reminder = ChargeReminder(this).also { runCatching { it.register() } }
    if (light == null) light = AutoLight(this).also { made -> runCatching { made.start(!isDark) } }
    // Its window went with the first connection, too.
    if (anew) dim?.let { was -> runCatching { was.stop() }; dim = null }
    if (dim == null) dim = ExtraDim(this).also { made -> runCatching { made.start(!isDark) } }
    if (low == null) low = LowBattery(this).also { runCatching { it.register() } }
    // Their windows went with the first connection.
    if (anew) { runCatching { limits?.stop() }; limits = null; runCatching { beside?.stop() }; beside = null }
    if (knock == null) knock = BackTap(this).also { made -> runCatching { made.screen(!isDark) } }
    if (limits == null) limits = AppLimits(this)
    if (beside == null) beside = StandBy(this).also { made -> runCatching { made.screen(!isDark) } }
    runCatching { NightRoutine.soon(this) }
    runCatching { FocusModes.soon(this) }
    runCatching { RecentsOverride.ready(this) }
    HomeEdge.soon()
    runCatching { if (isDark) LockScreenActivity.screenOff(this) else LockScreenActivity.begun(this) }
  }

  /** The screen turned or changed size: the strips are made again to fit. */
  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    runCatching { RecentApps.turned(newConfig) }
    topSwipe?.restart()
    volume?.stop()
    runCatching { strip?.configured() }
    HomeEdge.soon()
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
    cover?.stop()
    cover = null
    charging.remove()
    reminder?.let { runCatching { unregisterReceiver(it) } }
    reminder = null
    runCatching { dim?.stop() }
    dim = null
    low?.let { runCatching { it.stop() } }
    low = null
    runCatching { knock?.stop() }
    knock = null
    runCatching { limits?.stop() }
    limits = null
    runCatching { beside?.stop() }
    beside = null
    runCatching { light?.stop() }
    light = null
    if (watching) runCatching { unregisterReceiver(screen) }
    watching = false
    if (hearing) runCatching { unregisterReceiver(dialogs) }
    hearing = false
    super.onDestroy()
  }

  /** Runs for every window change on the phone: a failure here must never take the launcher down. */
  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    if (event == null) return
    runCatching { strip?.onEvent(event) }
    // Taps and scrolling only tell the status bar that the page behind it may have changed.
    if (event.eventType == AccessibilityEvent.TYPE_VIEW_CLICKED) {
      RecentApps.clicked()
      runCatching { ClockWatch.clicked(event.packageName?.toString()) }
    }
    if (event.eventType == AccessibilityEvent.TYPE_VIEW_CLICKED || event.eventType == AccessibilityEvent.TYPE_VIEW_SCROLLED) {
      knock?.touched()
      return
    }
    if (event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) runCatching { limits?.onEvent(event) }
    runCatching { topSwipe?.onEvent(event) }
    runCatching { RecentsOverride.onEvent(this, event) }
    runCatching { LockScreenActivity.windowsChanged(this) }
    HomeEdge.soon()
  }

  /** Only the volume keys are looked at; every other one goes on at once. */
  override fun onKeyEvent(event: KeyEvent?): Boolean {
    if (event == null) return false
    // A key for recent apps: this list opens, not the phone's.
    if (event.keyCode == KeyEvent.KEYCODE_APP_SWITCH && RecentsOverride.isOn(this) && RecentApps.works(this)) {
      if (event.action == KeyEvent.ACTION_UP && !event.isCanceled) runCatching { RecentApps.pressed(this) }
      return true
    }
    return runCatching { (volume ?: VolumeKeys(this).also { volume = it }).key(event) }.getOrDefault(false)
  }

  /**
   * Only for the finger that goes up from the foot of the screen ([HomeEdge]). [on]: every touch goes to this service alone.
   * [ready]: it listens to a kind of thing that no phone has, so that it can be switched over while a finger is down. Any thread.
   */
  @Synchronized
  fun hear(on: Boolean, ready: Boolean, tries: Int = 0) {
    if (Build.VERSION.SDK_INT < 34) return
    val sources = (if (on) InputDevice.SOURCE_TOUCHSCREEN else 0) or (if (ready) InputDevice.SOURCE_SENSOR else 0)
    if (tries > 0 && sources != ears) return
    ears = sources
    val told = runCatching { serviceInfo = serviceInfo!!.apply { motionEventSources = sources } }
    if (told.isSuccess) return
    Log.w("PhoneThemes", "recents: can't listen to $sources (${told.exceptionOrNull()?.javaClass?.simpleName})")
    // The screen is not to stay untouchable.
    if (!on && tries < 12) mainExecutor.execute { android.os.Handler(mainLooper).postDelayed({ hear(false, ready, tries + 1) }, 400) }
  }
  private var ears = 0

  override fun onMotionEvent(event: MotionEvent) {
    runCatching { HomeEdge.heard(event) }
  }

  override fun onInterrupt() {}

  companion object {
    /** The connected service, which alone may take a screenshot, show the power menu or lock the phone. */
    @Volatile
    var instance: LockScreenService? = null
      private set

    /** A message about the screen may be this old. */
    private const val LATE_MS = 10_000L

    fun isOn(context: Context): Boolean {
      val enabled = Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: return false
      val me = ComponentName(context, LockScreenService::class.java)
      return enabled.split(':').any { ComponentName.unflattenFromString(it) == me }
    }
  }
}
