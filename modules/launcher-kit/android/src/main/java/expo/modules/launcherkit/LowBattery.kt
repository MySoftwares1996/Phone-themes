package expo.modules.launcherkit

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Color
import android.os.BatteryManager
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.provider.Settings

/**
 * At 20 % and again at 10 % the pill round the camera says so, small and in red. Its card, after a tap, has the phone's battery
 * saver on it. It goes on the charger, with "Not now", or by itself after a while.
 */
class LowBattery(private val service: LockScreenService) : BroadcastReceiver() {
  private val main = Handler(Looper.getMainLooper())
  private val rule = LowRule()
  private val over = Runnable { put(0) }
  private var last = -1

  override fun onReceive(c: Context?, intent: Intent?) {
    intent ?: return
    val level = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
    val scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, 100)
    if (level < 0 || scale <= 0) return
    val percent = level * 100 / scale
    if (percent != last) RecentApps.goesOn()
    last = percent
    when (rule.see(percent, intent.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0)) {
      LowRule.Say.NOW -> {
        since = SystemClock.elapsedRealtime()
        put(percent)
        main.removeCallbacks(over)
        main.postDelayed(over, SHOW_MS)
      }
      LowRule.Say.GO -> put(0)
      LowRule.Say.STAY -> if (left > 0) put(percent)
    }
  }

  fun register() {
    current = this
    service.registerReceiver(this, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
  }

  fun stop() {
    if (current === this) current = null
    main.removeCallbacks(over)
    left = 0
    service.unregisterReceiver(this)
  }

  private fun put(percent: Int) {
    if (percent == left) return
    left = percent
    if (percent == 0) main.removeCallbacks(over)
    Running.current?.anew()
  }

  private fun save() {
    OwnScreens.strip?.fold()
    put(0)
    fun page() = runCatching { service.startActivity(Intent(Settings.ACTION_BATTERY_SAVER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
    // Its own switch among the phone's quick settings; where that is not found, the phone's page for it.
    val asked = runCatching { QuickTap.press(service, "batterySaver", null) { main.postDelayed({ if (!saving(service)) page() }, 1500) } }.getOrDefault("failed")
    if (asked != "ok") page()
  }

  companion object {
    private const val SHOW_MS = 10 * 60_000L
    private val RED = Color.rgb(255, 69, 58)

    @Volatile private var current: LowBattery? = null
    /** What is left in percent while it is to be seen, else 0. */
    @Volatile private var left = 0
    @Volatile private var since = 0L

    private fun saving(context: Context) = context.getSystemService(PowerManager::class.java)?.isPowerSaveMode == true

    /** For the pill, while there is something to say. */
    internal fun act(context: Context, px: Int): Act? {
      val own = current ?: return null
      val percent = left
      if (percent <= 0) return null
      val a = Act("battery")
      a.kind = "battery"
      a.icon = Pic(AppIcons.battery(px, RED))
      a.colour = RED
      a.value = "$percent%"
      a.title = "Low battery"
      a.text = "$percent% left"
      val no = Act.Key("Not now") { own.main.post { OwnScreens.strip?.fold(); own.put(0) } }
      a.keys = if (saving(context)) listOf(no) else listOf(Act.Key("Battery Saver", yellow = true) { own.main.post { own.save() } }, no)
      a.since = since
      return a
    }
  }
}

/** Once at 20 %, once at 10 %, and anew only after the charger. Nothing of Android in here. */
internal class LowRule {
  enum class Say { NOW, STAY, GO }
  private var first = true
  private var told = 100

  fun see(percent: Int, plugged: Boolean): Say {
    val mark = if (percent <= 10) 10 else if (percent <= 20) 20 else 100
    val was = told
    val begins = first
    first = false
    if (plugged || mark == 100) {
      told = 100
      return Say.GO
    }
    told = minOf(was, mark)
    // It was low before anyone looked: the phone itself has said so then.
    return if (mark < was && !begins) Say.NOW else Say.STAY
  }
}
