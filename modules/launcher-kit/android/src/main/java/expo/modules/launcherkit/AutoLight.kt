package expo.modules.launcherkit

import android.content.Context
import android.database.ContentObserver
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import android.util.Log
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlin.math.sqrt

/**
 * Automatic brightness of the launcher's own: it reads the light sensor for as long as the screen is on and sets the
 * brightness by it. The phone's own automatic often stayed where it was, and moving the bar switched it off for good.
 * Here the bar only says how bright the person likes it in this light. Runs from the accessibility service; without
 * that, or on a phone without a light sensor, the phone's own automatic is used as before.
 */
class AutoLight(private val context: Context) : SensorEventListener {
  private val prefs = context.getSharedPreferences("launcher_kit", Context.MODE_PRIVATE)
  private val sensors = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
  private val sensor = sensors?.getDefaultSensor(Sensor.TYPE_LIGHT)
  private val main = Handler(Looper.getMainLooper())
  private var sense = LightSense(prefs.getString(OWN, null) ?: LightSense.moved(prefs.getString(OWN_BEFORE, null)))
  private var running = false
  private var listening = false
  private var awake = true
  /** Where the bar stands, where it is on its way to, and what was last written to the phone and when. */
  private var bar = 0f
  private var from = 0f
  private var goal = 0f
  private var began = 0L
  private var lasts = 1L
  private var wrote = -1
  private var wroteAt = 0L
  private var chosenAt = 0L
  /** In the sun the phone's own automatic has the screen, as only that goes above the top of the bar. */
  private var lent = false
  private var lentAt = 0L
  private var refused = false
  private val able get() = sensor != null && Settings.System.canWrite(context)

  private val asking = Runnable { ask() }
  private val moving = object : Runnable {
    override fun run() {
      val part = ((SystemClock.uptimeMillis() - began).toFloat() / lasts).coerceIn(0f, 1f)
      write(from + (goal - from) * part)
      if (part < 1f) main.postDelayed(this, STEP_MS)
    }
  }
  private val checking = Runnable { check() }
  private val learning = Runnable { prefs.edit().putString(OWN, sense.chosen(bar)).apply() }

  /** The brightness moved, or the automatic was switched, by another hand: in the phone's own settings or its shade. */
  private val others = object : ContentObserver(main) {
    override fun onChange(self: Boolean) {
      runCatching { changed() }
    }
  }

  /** Switched on, from the moment it is asked for. */
  @Volatile
  var wanted = false
    private set
  /** When the bar was last moved: the change of the settings that follows is not another hand's. */
  @Volatile
  private var barMoved = 0L

  fun start(lit: Boolean) {
    awake = lit
    val said = prefs.getString(SETTING, null)
    val phones = system(Settings.System.SCREEN_BRIGHTNESS_MODE, 0) == 1
    if (said == "on" || said == null && phones) turn(true)
  }

  /** From any thread. `false`: the phone's own switch is to be used, as this phone cannot, or as it is to be off there too. */
  fun switch(on: Boolean): Boolean {
    if (on && !able) return false
    wanted = on
    barMoved = SystemClock.uptimeMillis()
    main.post { turn(on) }
    return on
  }

  private fun turn(on: Boolean) {
    wanted = on && able
    if (!on) {
      halt()
      prefs.edit().putString(SETTING, "off").apply()
      return
    }
    if (!able) return
    prefs.edit().putString(SETTING, "on").apply()
    if (!running) {
      running = true
      runCatching {
        context.contentResolver.registerContentObserver(Settings.System.getUriFor(Settings.System.SCREEN_BRIGHTNESS), false, others)
        context.contentResolver.registerContentObserver(Settings.System.getUriFor(Settings.System.SCREEN_BRIGHTNESS_MODE), false, others)
      }
    }
    if (awake) listen()
  }

  /** The service ends: the phone's own automatic takes over again. */
  fun stop() {
    val was = running
    halt()
    if (was) runCatching { put(Settings.System.SCREEN_BRIGHTNESS_MODE, 1) }
  }

  private fun halt() {
    deaf()
    if (running) runCatching { context.contentResolver.unregisterContentObserver(others) }
    running = false
    lent = false
    if (learned()) learning.run()
  }

  /** A choice not yet written down. */
  private fun learned(): Boolean {
    val waits = chosenAt > 0 && SystemClock.uptimeMillis() - chosenAt < LEARN_MS
    main.removeCallbacks(learning)
    return waits
  }

  fun screen(on: Boolean) {
    awake = on
    if (!running) return
    if (on) listen() else deaf()
  }

  private fun listen() {
    if (listening) return
    sense.begin()
    refused = false
    bar = barOf(context, system(Settings.System.SCREEN_BRIGHTNESS, 0))
    listening = runCatching { sensors?.registerListener(this, sensor, SensorManager.SENSOR_DELAY_NORMAL, main) == true }.getOrDefault(false)
    // No reading to be had: better the phone's own than none.
    if (!listening) {
      Log.w("PhoneThemes", "Light sensor refused")
      runCatching { put(Settings.System.SCREEN_BRIGHTNESS_MODE, 1) }
      lent = true
    }
  }

  private fun deaf() {
    if (listening) runCatching { sensors?.unregisterListener(this) }
    listening = false
    main.removeCallbacks(asking)
    main.removeCallbacks(moving)
    main.removeCallbacks(checking)
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

  override fun onSensorChanged(event: SensorEvent?) {
    val lux = event?.values?.firstOrNull() ?: return
    sense.read(lux, SystemClock.uptimeMillis())
    ask()
  }

  private fun ask() {
    main.removeCallbacks(asking)
    if (!listening) return
    // While the person has a finger on the bar, it is theirs.
    val busy = chosenAt > 0 && SystemClock.uptimeMillis() - chosenAt < LEARN_MS
    if (!busy && sense.settle(SystemClock.uptimeMillis())) go(sense.bar())
    if (busy || sense.waits) main.postDelayed(asking, ASK_MS)
  }

  private fun go(to: Float) {
    main.removeCallbacks(checking)
    if (lent && sense.sunny) return
    if (lent) bar = barOf(context, system(Settings.System.SCREEN_BRIGHTNESS, 0))
    if (!runCatching { manual() }.getOrDefault(false)) return
    // So little is not seen by anybody, only the bar would move.
    if (abs(to - bar) < LITTLE) return
    from = bar
    goal = to
    began = SystemClock.uptimeMillis()
    lasts = if (sense.great) (if (to > from) UP_MS else DOWN_MS) else if (to > from) SOFT_UP_MS else SOFT_DOWN_MS
    main.removeCallbacks(moving)
    main.post(moving)
    if (sense.sunny && !refused) main.postDelayed(checking, UP_MS + 1500)
  }

  private fun manual(): Boolean {
    lent = false
    if (system(Settings.System.SCREEN_BRIGHTNESS_MODE, 0) == 0) return true
    return put(Settings.System.SCREEN_BRIGHTNESS_MODE, 0)
  }

  /** Still in the sun: lent to the phone's own automatic; and taken back if that made the screen darker. */
  private fun check() {
    if (!listening || !sense.sunny) return
    if (!lent) {
      // The person wants it darker than that even here.
      if (goal < 0.95f) return
      lentAt = SystemClock.uptimeMillis()
      lent = runCatching { put(Settings.System.SCREEN_BRIGHTNESS_MODE, 1) }.getOrDefault(false)
      if (lent) main.postDelayed(checking, 4000)
      return
    }
    if (barOf(context, system(Settings.System.SCREEN_BRIGHTNESS, 0)) > 0.9f) return
    refused = true
    runCatching { manual() }
    write(1f)
  }

  /** From any thread: the person moves the bar of the Control Center, and the caller sets the brightness itself. */
  fun byBar(to: Float) {
    barMoved = SystemClock.uptimeMillis()
    main.post {
      if (!running) return@post
      main.removeCallbacks(moving)
      main.removeCallbacks(checking)
      lent = false
      bar = to.coerceIn(0f, 1f)
      wrote = valueOf(context, bar)
      wroteAt = SystemClock.uptimeMillis()
      learnSoon()
    }
  }

  private fun learnSoon() {
    goal = bar
    chosenAt = SystemClock.uptimeMillis()
    main.removeCallbacks(learning)
    main.postDelayed(learning, LEARN_MS)
    if (listening) {
      main.removeCallbacks(asking)
      main.postDelayed(asking, LEARN_MS + 50)
    }
  }

  private fun changed() {
    if (!running || SystemClock.uptimeMillis() - barMoved < QUIET_MS) return
    val mode = system(Settings.System.SCREEN_BRIGHTNESS_MODE, 0)
    val now = SystemClock.uptimeMillis()
    if (lent) {
      // Switched off in the phone's own settings, while the phone's own had it.
      if (mode == 0 && now - lentAt > QUIET_MS && now - wroteAt > QUIET_MS) turn(false)
      return
    }
    if (mode == 1) {
      // Switched on in the phone's own settings: it may have it until the light changes.
      if (now - wroteAt > QUIET_MS) {
        lent = true
        lentAt = now
      }
      return
    }
    val value = system(Settings.System.SCREEN_BRIGHTNESS, 0)
    if (value == wrote || now - wroteAt < QUIET_MS || !awake) return
    val stands = barOf(context, value)
    if (abs(stands - bar) < 0.03f) return
    bar = stands
    learnSoon()
  }

  private fun write(to: Float) {
    bar = to
    val value = valueOf(context, to)
    if (value == wrote && value == system(Settings.System.SCREEN_BRIGHTNESS, 0)) return
    if (runCatching { put(Settings.System.SCREEN_BRIGHTNESS, value) }.getOrDefault(false)) {
      wrote = value
      wroteAt = SystemClock.uptimeMillis()
    }
  }

  private fun system(key: String, fallback: Int) = Settings.System.getInt(context.contentResolver, key, fallback)
  private fun put(key: String, value: Int) = Settings.System.putInt(context.contentResolver, key, value)

  companion object {
    private const val SETTING = "setting:autoLight"
    private const val OWN = "setting:autoLightOwn2"
    private const val OWN_BEFORE = "setting:autoLightOwn"
    private const val ASK_MS = 100L
    private const val STEP_MS = 40L
    /** Into the light and into the dark, and the same where the change is a smaller one. */
    private const val UP_MS = 600L
    private const val DOWN_MS = 1800L
    private const val SOFT_UP_MS = 3000L
    private const val SOFT_DOWN_MS = 5000L
    private const val LITTLE = 0.035f
    /** So long after the bar was last moved it counts as chosen. */
    private const val LEARN_MS = 900L
    /** So long after a change of its own, what it hears of is taken for that. */
    private const val QUIET_MS = 1500L

    /** Some phone makers use a far larger brightness scale than 255; the system's limits are looked up by name. */
    fun range(context: Context): Pair<Int, Int> {
      fun limit(name: String, fallback: Int): Int {
        val id = android.content.res.Resources.getSystem().getIdentifier(name, "integer", "android")
        return if (id != 0) runCatching { android.content.res.Resources.getSystem().getInteger(id) }.getOrDefault(fallback) else fallback
      }
      val min = limit("config_screenBrightnessSettingMinimum", 1).coerceAtLeast(1)
      val max = maxOf(limit("config_screenBrightnessSettingMaximum", 255), Settings.System.getInt(context.contentResolver, Settings.System.SCREEN_BRIGHTNESS, 0))
      return min to maxOf(max, min + 1)
    }

    /** The bar is squared on its way to the phone, so the dim end gets most of the travel. Never to 0. */
    fun valueOf(context: Context, bar: Float): Int {
      val (min, max) = range(context)
      val p = bar.coerceIn(0f, 1f)
      return (min + p * p * (max - min)).roundToInt().coerceIn(min, max)
    }

    fun barOf(context: Context, value: Int): Float {
      val (min, max) = range(context)
      return sqrt((value - min).coerceAtLeast(0).toFloat() / (max - min)).coerceIn(0f, 1f)
    }
  }
}
