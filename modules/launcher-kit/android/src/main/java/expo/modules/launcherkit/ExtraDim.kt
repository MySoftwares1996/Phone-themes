package expo.modules.launcherkit

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Paint
import android.graphics.Picture
import android.graphics.PixelFormat
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.view.View
import android.view.WindowManager

/**
 * Darker than the phone's lowest brightness: a black, see-through window over everything, which takes no touches. Switched on
 * and off in the Control Center. If the person wants it, with the automatic brightness on, it comes by itself in a dark room, and a little less dark. In
 * daylight nothing could be read under it: it goes by itself there, whoever switched it on.
 */
class ExtraDim(private val service: LockScreenService) : SensorEventListener {
  private val prefs = service.getSharedPreferences("launcher_kit", Context.MODE_PRIVATE)
  private val sensors = service.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
  private val sensor = sensors?.getDefaultSensor(Sensor.TYPE_LIGHT)
  private val main = Handler(Looper.getMainLooper())
  private val rule = DimRule()
  private var view: View? = null
  /** Still there until the one that takes its place is drawn. */
  private val leaving = ArrayList<View>()
  private var awake = true
  private var listening = false

  private val asking = Runnable { ask() }
  private val rising = Runnable { rise() }

  /** From any thread. */
  @Volatile
  var on = false
    private set

  fun start(lit: Boolean) {
    awake = lit
    current = this
    rule.chosen = prefs.getString(SETTING, null) == "on"
    show()
  }

  fun stop() {
    if (current === this) current = null
    deaf()
    main.removeCallbacks(rising)
    (leaving + listOfNotNull(view)).forEach(::drop)
    leaving.clear()
    view = null
    on = false
  }

  /** From any thread: the person's own switch. */
  fun switch(to: Boolean) {
    on = to
    main.post {
      rule.press(to)
      keep()
      show()
    }
  }

  /** The person makes the screen brighter: that is not to be dark. */
  fun brighter(bar: Float) {
    if (on && bar > BRIGHT) switch(false)
  }

  fun screen(lit: Boolean) {
    awake = lit
    if (!lit) rule.rest()
    // Not over the always-on picture.
    view?.visibility = if (lit) View.VISIBLE else View.INVISIBLE
    show()
  }

  /** The automatic brightness, or the choice in Settings, was switched. */
  fun again() {
    main.post { runCatching { show() } }
  }

  private fun byItself() = service.light?.wanted == true && prefs.getString(BY_ITSELF, null) == "on"

  private fun keep() = prefs.edit().putString(SETTING, if (rule.chosen) "on" else "off").apply()

  private fun show() {
    val part = rule.part
    on = part > 0f
    if (awake && (on || byItself())) listen() else deaf()
    if (on) {
      val v = view ?: add(0f) ?: return
      v.animate().alpha(part).setDuration(FADE_MS).withEndAction(null)
    } else view?.let { v ->
      view = null
      leaving.add(v)
      v.animate().alpha(0f).setDuration(FADE_MS)
      main.postDelayed({ if (leaving.remove(v)) drop(v) }, FADE_MS + 100)
    }
  }

  private fun add(from: Float): View? {
    val made = View(service)
    made.setBackgroundColor(Color.BLACK)
    made.alpha = from
    made.visibility = if (awake) View.VISIBLE else View.INVISIBLE
    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS or
        WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
      PixelFormat.TRANSLUCENT,
    )
    params.windowAnimations = 0
    params.title = "PhoneThemesDim"
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      params.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
      params.fitInsetsTypes = 0
    }
    return runCatching {
      windows().addView(made, params)
      view = made
      made
    }.onFailure { Log.w(TAG, "Extra dim: couldn't be shown (${it.javaClass.simpleName})") }.getOrNull()
  }

  /** Of windows like this one the last to come is the highest: it comes again, and the one before goes once that is drawn. */
  private fun rise() {
    val old = view ?: return
    view = null
    val made = add(rule.part)
    if (made == null) {
      view = old
      return
    }
    leaving.add(old)
    val gone = { if (leaving.remove(old)) drop(old) }
    if (Build.VERSION.SDK_INT >= 29 && awake) made.viewTreeObserver.registerFrameCommitCallback { main.post(gone) }
    main.postDelayed(gone, 120)
  }

  private fun drop(v: View) {
    v.animate().cancel()
    runCatching { windows().removeViewImmediate(v) }
  }

  private fun windows() = service.getSystemService(Context.WINDOW_SERVICE) as WindowManager

  // ---- The light in the room ----

  private fun listen() {
    if (listening || sensor == null) return
    listening = runCatching { sensors?.registerListener(this, sensor, SensorManager.SENSOR_DELAY_NORMAL, main) == true }.getOrDefault(false)
  }

  private fun deaf() {
    main.removeCallbacks(asking)
    if (listening) runCatching { sensors?.unregisterListener(this) }
    listening = false
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

  override fun onSensorChanged(event: SensorEvent?) {
    rule.read(event?.values?.firstOrNull() ?: return, SystemClock.uptimeMillis())
    ask()
  }

  /** No further reading comes while the light stays the same: asked again until it has lasted. */
  private fun ask() {
    main.removeCallbacks(asking)
    if (!listening) return
    val was = rule.chosen
    if (rule.settle(SystemClock.uptimeMillis(), byItself())) {
      if (was != rule.chosen) keep()
      show()
    }
    if (listening && rule.waits) main.postDelayed(asking, ASK_MS)
  }

  companion object {
    private const val TAG = "PhoneThemes"
    const val SETTING = "setting:extraDim"
    const val BY_ITSELF = "setting:extraDimAuto"
    private const val FADE_MS = 450L
    private const val ASK_MS = 250L
    /** As far up the brightness bar as this, the person wants light. */
    private const val BRIGHT = 0.3f

    @Volatile
    private var current: ExtraDim? = null

    /** Another window of the launcher's has just come over everything. Main thread. */
    fun over() {
      val own = current ?: return
      if (!own.on) return
      own.main.removeCallbacks(own.rising)
      own.main.post(own.rising)
    }

    /** A picture of the whole screen without the dark over it: its colours are looked at, or it is laid over the screen. */
    fun clear(whole: Bitmap): Bitmap {
      val part = current?.view?.alpha ?: return whole
      if (part < 0.02f || Build.VERSION.SDK_INT < 28) return whole
      return runCatching {
        val k = 1f / (1f - part)
        val light = Paint().apply { colorFilter = ColorMatrixColorFilter(ColorMatrix().apply { setScale(k, k, k, 1f) }) }
        val drawing = Picture()
        drawing.beginRecording(whole.width, whole.height).drawBitmap(whole, 0f, 0f, light)
        drawing.endRecording()
        Bitmap.createBitmap(drawing, whole.width, whole.height, Bitmap.Config.HARDWARE)
      }.getOrDefault(whole)
    }
  }
}

/** When it is dark enough for it, and when no more. Nothing of Android in here. */
internal class DimRule {
  /** Switched on by the person, and by the dark. */
  var chosen = false
  var came = false
    private set
  /** The person switched it off in the dark: not again before there was light. */
  private var refused = false
  private var lux = Float.NaN
  private var zone = 0
  private var since = 0L

  /** How much of the light it takes, 0 to 1. */
  val part get() = if (chosen) CHOSEN else if (came) CAME else 0f

  fun press(on: Boolean) {
    if (!on && (came || lux < ROOM)) refused = true
    chosen = on
    came = false
  }

  /** The screen is off: the light there is then is not known. */
  fun rest() {
    lux = Float.NaN
    zone = 0
  }

  fun read(lux: Float, now: Long) {
    if (lux.isNaN() || lux < 0) return
    this.lux = lux
    val next = if (lux < DARK) 1 else if (lux < ROOM) 2 else if (lux < DAY) 3 else 4
    if (next != zone) {
      // From a room out into the day it has been light all along, and only the day begins.
      zone = next
      since = now
    }
  }

  /** Whether anything has changed. [byItself]: it may come without being asked for. */
  fun settle(now: Long, byItself: Boolean): Boolean {
    val was = part
    if (came && !byItself) came = false
    val lasts = now - since
    when (zone) {
      1 -> if (lasts >= DARK_MS && byItself && !refused && !chosen) came = true
      3 -> if (lasts >= LIGHT_MS) {
        came = false
        refused = false
      }
      4 -> if (lasts >= LIGHT_MS) {
        came = false
        refused = false
        chosen = false
      }
    }
    return part != was
  }

  /** To be asked again although no reading comes. */
  val waits get() = (zone == 1 && !came && !chosen && !refused) || (zone >= 3 && (came || refused)) || (zone == 4 && chosen)

  private companion object {
    const val CHOSEN = 0.55f
    const val CAME = 0.3f
    /** Light in lux: a dark room; more than a lamp far away; by the window, or outside. */
    const val DARK = 1.5f
    const val ROOM = 8f
    const val DAY = 1000f
    /** A hand over the sensor, or a pocket, is dark for a moment too. */
    const val DARK_MS = 4000L
    const val LIGHT_MS = 1000L
  }
}
