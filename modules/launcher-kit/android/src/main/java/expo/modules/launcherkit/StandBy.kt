package expo.modules.launcherkit

import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.Shader
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.BatteryManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.text.TextPaint
import android.text.TextUtils
import android.text.format.DateFormat
import android.util.Log
import android.view.GestureDetector
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin
import org.json.JSONObject

/** Whether the phone stands on its side, from how the earth pulls. [side]: 1 with its right edge up, -1 with its left one, 0 neither. */
internal class SideRule {
  var side = 0
    private set
  private var wants = 0
  private var since = 0L

  /** True when [side] has just changed. It has to stay so for a moment. */
  fun read(t: Long, x: Float, y: Float): Boolean {
    val now = when { abs(x) > STANDS && abs(y) < abs(x) * 0.6f -> if (x > 0) 1 else -1; abs(x) < FALLS || abs(y) > abs(x) -> 0; else -> side }
    if (now != wants) { wants = now; since = t }
    if (wants == side || t - since < (if (wants == 0) 700L else 1300L)) return false
    side = wants
    return true
  }

  private companion object { const val STANDS = 6f; const val FALLS = 4f }
}

/**
 * The charging clock: the phone locked, on its charger and standing on its side shows a large clock with the day, the weather and
 * what comes next, until it is taken off, stood up or tapped. A swipe brings another look. In a dark room it is dim and red.
 */
class StandBy(private val service: LockScreenService) : SensorEventListener {
  private val prefs = service.getSharedPreferences("launcher_kit", Context.MODE_PRIVATE)
  private val sensors = service.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
  private val main = Handler(Looper.getMainLooper())
  private var rule = SideRule()
  private var hears = false
  private var view: ClockFace? = null
  private var params: WindowManager.LayoutParams? = null
  /** Tapped away: not again before the phone has been stood up, or has slept. */
  private var sent = false
  private var plugged = false
  private var darkSince = 0L

  fun power(on: Boolean) { plugged = on; sync() }
  fun screen(lit: Boolean) { sent = false; if (!lit) remove(); sync(lit) }

  fun sync(lit: Boolean = LockScreenActivity.awake(service)) {
    val want = lit && prefs.getString("setting:standBy", null) != "off" && (plugged || charging()) && LockScreenActivity.locked(service)
    if (!want) { deaf(); remove(); return }
    if (hears) return
    rule = SideRule()
    val pull = sensors?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) ?: return
    hears = runCatching { sensors!!.registerListener(this, pull, SensorManager.SENSOR_DELAY_NORMAL, main) }.getOrDefault(false)
    sensors?.getDefaultSensor(Sensor.TYPE_LIGHT)?.let { runCatching { sensors?.registerListener(this, it, SensorManager.SENSOR_DELAY_NORMAL, main) } }
  }

  private fun deaf() { if (hears) sensors?.unregisterListener(this); hears = false }
  fun stop() { deaf(); remove() }

  private fun charging() = (service.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0).also { plugged = it != 0 } != 0
  private fun free() = !LockScreenActivity.inCall(service) && !Ringing.on && LockScreenActivity.locked(service)

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
  override fun onSensorChanged(event: SensorEvent?) {
    val v = event?.values ?: return
    val now = SystemClock.uptimeMillis()
    if (event.sensor.type == Sensor.TYPE_LIGHT) {
      // Dark for a while, and light again well above that: a hand over the phone is neither.
      val dark = if (v[0] < 2f) true else if (v[0] > 6f) false else return
      if (dark != view?.night) { if (darkSince == 0L) darkSince = now else if (now - darkSince > if (dark) 5000 else 1500) { darkSince = 0L; night(dark) } } else darkSince = 0L
      return
    }
    if (rule.read(now, v[0], v[1])) {
      if (rule.side == 0) { sent = false; remove() } else view?.let { it.side = rule.side; it.invalidate() }
    }
    if (view != null) { if (!free()) remove() } else if (rule.side != 0 && !sent && free()) show()
  }

  private fun night(dark: Boolean) {
    val v = view ?: return
    v.night = dark
    v.invalidate()
    params?.let { p ->
      // Out of the hand and in the dark nobody wants the light of the day.
      p.screenBrightness = if (dark) 0.04f else WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE
      runCatching { windows().updateViewLayout(v, p) }
    }
  }

  private fun show() {
    val made = ClockFace(service, prefs) { sent = true; remove() }
    made.side = rule.side
    val p = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS or
        WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON or WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
      PixelFormat.TRANSLUCENT,
    )
    p.title = "PhoneThemesStandBy"
    if (Build.VERSION.SDK_INT >= 30) { p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS; p.fitInsetsTypes = 0 }
    runCatching {
      windows().addView(made, p)
      view = made
      params = p
      on = true
      darkSince = 0L
      made.alpha = 0f
      made.animate().alpha(1f).setDuration(450)
    }.onFailure { Log.w("PhoneThemes", "Charging clock: not shown (${it.javaClass.simpleName})") }
  }

  private fun remove() {
    val was = view ?: return
    view = null
    params = null
    on = false
    runCatching { windows().removeViewImmediate(was) }
    runCatching { OwnScreens.strip?.over() }
  }

  private fun windows() = service.getSystemService(Context.WINDOW_SERVICE) as WindowManager

  companion object {
    /** It fills the screen: the status bar stays under it. */
    @Volatile var on = false
      private set
    val FACES = listOf("day", "big", "hands")
  }
}

/** What it shows, drawn on its side whichever way Android has turned the screen. */
internal class ClockFace(context: Context, private val prefs: android.content.SharedPreferences, private val away: () -> Unit) : View(context) {
  var side = 1
  var night = false
  /** Set in tests. */
  var clock: () -> Long = System::currentTimeMillis
  var battery: () -> Int = { context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))?.let { it.getIntExtra(BatteryManager.EXTRA_LEVEL, 0) * 100 / it.getIntExtra(BatteryManager.EXTRA_SCALE, 100).coerceAtLeast(1) } ?: 0 }
  var event: Map<String, Any?>? = null
  var face = prefs.getString("setting:standByFace", null).takeIf { it in StandBy.FACES } ?: "day"
  private val dp = resources.displayMetrics.density
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
  private val words = TextPaint(Paint.ANTI_ALIAS_FLAG)
  private val day24 get() = DateFormat.is24HourFormat(context)
  private val tick = object : Runnable {
    override fun run() {
      invalidate()
      val now = clock()
      if (now / 60_000 != minute) { minute = now / 60_000; if (minute % 5 == 0L) news() }
      postDelayed(this, 1000 - now % 1000)
    }
  }
  private var minute = 0L

  private val touch = GestureDetector(context, object : GestureDetector.SimpleOnGestureListener() {
    override fun onDown(e: MotionEvent) = true
    override fun onSingleTapUp(e: MotionEvent): Boolean { away(); return true }
    override fun onFling(a: MotionEvent?, b: MotionEvent, vx: Float, vy: Float): Boolean {
      // Along the long side, as the eye sees it.
      val along = if (width < height) vy * side else vx
      if (abs(along) < abs(if (width < height) vx else vy)) return false
      val at = StandBy.FACES.indexOf(face) + if (along < 0) 1 else -1
      face = StandBy.FACES[(at + StandBy.FACES.size) % StandBy.FACES.size]
      prefs.edit().putString("setting:standByFace", face).apply()
      invalidate()
      return true
    }
  })
  @android.annotation.SuppressLint("ClickableViewAccessibility")
  override fun onTouchEvent(e: MotionEvent) = touch.onTouchEvent(e)

  private fun news() { Thread { val next = runCatching { HomeData.nextEvent(context) }.getOrNull(); post { event = next; invalidate() } }.start() }
  override fun onAttachedToWindow() { super.onAttachedToWindow(); contentDescription = "Charging clock"; news(); post(tick) }
  override fun onDetachedFromWindow() { removeCallbacks(tick); super.onDetachedFromWindow() }

  private val ink get() = if (night) RED else Color.WHITE
  private val dim get() = if (night) Color.rgb(196, 58, 46) else Color.rgb(160, 160, 170)
  private val light get() = if (night) RED else Color.rgb(255, 159, 10)

  private fun text(canvas: Canvas, s: String, x: Float, y: Float, size: Float, weight: Int, colour: Int, align: Paint.Align = Paint.Align.LEFT, most: Float = 0f): Float {
    words.typeface = StatusFont.of(context, weight)
    words.textSize = size
    words.color = colour
    words.shader = null
    words.textAlign = align
    val said = if (most > 0) TextUtils.ellipsize(s, words, most, TextUtils.TruncateAt.END).toString() else s
    canvas.drawText(said, x, y, words)
    return words.measureText(said)
  }

  override fun onDraw(canvas: Canvas) {
    canvas.drawColor(Color.BLACK)
    val lies = width >= height
    val w = (if (lies) width else height) / dp
    val h = (if (lies) height else width) / dp
    canvas.save()
    if (!lies) { if (side > 0) { canvas.translate(width.toFloat(), 0f); canvas.rotate(90f) } else { canvas.translate(0f, height.toFloat()); canvas.rotate(-90f) } }
    canvas.scale(dp, dp)
    val now = clock()
    // Never the same points alight for hours: everything wanders a little, a step each minute.
    val step = now / 60_000
    canvas.translate((SHIFT[(step % 8).toInt()] - 1) * 4f, (SHIFT[((step + 2) % 8).toInt()] - 1) * 4f)
    val at = Calendar.getInstance().apply { timeInMillis = now }
    when (face) { "big" -> big(canvas, w, h, at); "hands" -> hands(canvas, w, h, at); else -> day(canvas, w, h, at) }
    canvas.restore()
  }

  private fun hour(at: Calendar) = if (day24) String.format(Locale.US, "%02d", at.get(Calendar.HOUR_OF_DAY)) else ((at.get(Calendar.HOUR_OF_DAY) + 11) % 12 + 1).toString()
  private fun two(n: Int) = String.format(Locale.US, "%02d", n)
  private fun named(at: Calendar, how: String) = SimpleDateFormat(how, Locale.getDefault()).format(at.time)

  /** The largest size at which it is no wider than [most]. */
  private fun fits(s: String, weight: Int, size: Float, most: Float): Float { words.typeface = StatusFont.of(context, weight); words.textSize = size; words.textAlign = Paint.Align.LEFT; return size * min(1f, most / words.measureText(s)) }

  /** Its foot: the battery. */
  private fun power(canvas: Canvas, w: Float, h: Float) {
    val part = battery()
    text(canvas, "$part%", w - 56, h - 28, 17f, 600, if (night) dim else GREEN, Paint.Align.RIGHT)
    paint.shader = null
    paint.style = Paint.Style.FILL
    paint.color = if (night) dim else GREEN
    val x = w - 50
    val y = h - 34
    canvas.drawPath(android.graphics.Path().apply { moveTo(x + 7, y - 9); lineTo(x, y + 2); lineTo(x + 5, y + 2); lineTo(x + 3, y + 10); lineTo(x + 11, y - 2); lineTo(x + 6, y - 2); close() }, paint)
  }

  private fun sky() = listOf("c", "f").mapNotNull { prefs.getString("setting:weatherCache:$it", null) }.maxByOrNull { runCatching { JSONObject(it).getLong("at") }.getOrDefault(0L) }
    ?.let { RoomRules.sky(it, clock()) }?.takeIf { clock() - it.at < 6 * 3600_000L }

  private fun sign(canvas: Canvas, name: String, x: Float, y: Float, size: Float, colour: Int) {
    val sign = RoomSigns.of(name)
    canvas.save()
    canvas.translate(x, y - size / 2)
    canvas.scale(size / 512f, size / 512f)
    paint.shader = null
    paint.style = Paint.Style.FILL
    paint.color = colour
    canvas.drawPath(sign.path, paint)
    canvas.restore()
  }

  private fun weather(canvas: Canvas, x: Float, y: Float, size: Float): Boolean {
    val sky = sky() ?: return false
    val (name, colour) = RoomRules.sign(sky)
    sign(canvas, name, x, y - size * 0.36f, size * 1.15f, if (night) RED else if (colour == 0) Color.rgb(200, 205, 215) else colour)
    text(canvas, "${sky.temp}°", x + size * 1.4f, y, size, 600, ink)
    return true
  }

  private fun next(): Pair<String, String>? {
    val e = event ?: return null
    val title = (e["title"] as? String)?.takeIf { it.isNotBlank() } ?: return null
    val begin = (e["begin"] as? Number)?.toLong() ?: return null
    val today = Calendar.getInstance().apply { timeInMillis = clock() }
    val on = Calendar.getInstance().apply { timeInMillis = begin }
    val same = today.get(Calendar.DAY_OF_YEAR) == on.get(Calendar.DAY_OF_YEAR) && today.get(Calendar.YEAR) == on.get(Calendar.YEAR)
    val time = SimpleDateFormat(if (day24) "HH:mm" else "h:mm a", Locale.getDefault()).format(Date(begin))
    return title to when { e["allDay"] == true -> if (begin <= clock()) "Today" else named(on, "EEE d MMM"); begin <= clock() -> "Now"; same -> time; else -> named(on, "EEE") + ", " + time }
  }

  private fun day(canvas: Canvas, w: Float, h: Float, at: Calendar) {
    val time = hour(at) + ":" + two(at.get(Calendar.MINUTE))
    val room = w * 0.56f - 56
    val size = fits(time, 600, h * 0.62f, room)
    text(canvas, time, 56f, h / 2 + size * 0.355f, size, 600, ink)
    val x = w * 0.56f + 32
    val wide = w - x - 48
    val coming = next()
    val sky = sky() != null
    var y = h / 2 - (listOf(66f, if (sky) 56f else 0f, if (coming != null) 74f else 0f).sum()) / 2 + 24
    text(canvas, named(at, "EEEE"), x, y, 24f, 600, light, most = wide)
    y += 36
    text(canvas, named(at, "d MMMM"), x, y, 32f, 700, ink, most = wide)
    if (sky) { y += 54; weather(canvas, x, y, 30f) }
    if (coming != null) {
      y += 50
      paint.shader = null; paint.style = Paint.Style.FILL; paint.color = light
      canvas.drawRoundRect(x, y - 16, x + 4, y + 26, 2f, 2f, paint)
      text(canvas, coming.first, x + 16, y, 19f, 600, ink, most = wide - 16)
      text(canvas, coming.second, x + 16, y + 24, 16f, 500, dim, most = wide - 16)
    }
    power(canvas, w, h)
  }

  private fun big(canvas: Canvas, w: Float, h: Float, at: Calendar) {
    val hours = hour(at)
    val minutes = two(at.get(Calendar.MINUTE))
    val size = min(fits(hours + minutes, 800, h * 1.12f, w - 150), h * 1.12f)
    words.typeface = StatusFont.of(context, 800)
    words.textSize = size
    val a = words.measureText(hours)
    val b = words.measureText(minutes)
    val gap = 26f
    val x = (w - a - b - gap) / 2
    val y = h / 2 + size * 0.355f
    fun part(s: String, x: Float, from: Int, to: Int) {
      text(canvas, "", 0f, 0f, size, 800, Color.WHITE)
      words.shader = LinearGradient(0f, y - size * 0.72f, 0f, y, from, to, Shader.TileMode.CLAMP)
      canvas.drawText(s, x, y, words)
      words.shader = null
    }
    if (night) { part(hours, x, RED, RED); part(minutes, x + a + gap, Color.rgb(170, 30, 22), Color.rgb(170, 30, 22)) }
    else { part(hours, x, Color.rgb(255, 214, 102), Color.rgb(255, 122, 61)); part(minutes, x + a + gap, Color.rgb(255, 138, 196), Color.rgb(150, 92, 255)) }
    power(canvas, w, h)
  }

  private fun hands(canvas: Canvas, w: Float, h: Float, at: Calendar) {
    val r = h / 2 - 34
    val cx = 60 + r
    val cy = h / 2
    paint.shader = null
    paint.style = Paint.Style.FILL
    paint.color = if (night) Color.rgb(26, 5, 4) else Color.rgb(28, 28, 32)
    canvas.drawCircle(cx, cy, r + 8, paint)
    paint.style = Paint.Style.STROKE
    paint.strokeCap = Paint.Cap.ROUND
    for (i in 0 until 60) {
      val turn = i * Math.PI / 30
      val hourly = i % 5 == 0
      paint.strokeWidth = if (hourly) 3f else 1.4f
      paint.color = if (hourly) ink else dim
      val inner = r - if (hourly) 10 else 6
      canvas.drawLine(cx + (sin(turn) * inner).toFloat(), cy - (cos(turn) * inner).toFloat(), cx + (sin(turn) * r).toFloat(), cy - (cos(turn) * r).toFloat(), paint)
    }
    for (i in 1..12) {
      val turn = i * Math.PI / 6
      text(canvas, "$i", cx + (sin(turn) * (r - 28)).toFloat(), cy - (cos(turn) * (r - 28)).toFloat() + 8.5f, 24f, 600, ink, Paint.Align.CENTER)
    }
    val s = at.get(Calendar.SECOND)
    val m = at.get(Calendar.MINUTE) + s / 60f
    val o = at.get(Calendar.HOUR) + m / 60f
    fun hand(part: Float, long: Float, thick: Float, colour: Int, back: Float = 0f) {
      val turn = part * 2 * Math.PI
      paint.style = Paint.Style.STROKE
      paint.strokeWidth = thick
      paint.color = colour
      canvas.drawLine(cx - (sin(turn) * back).toFloat(), cy + (cos(turn) * back).toFloat(), cx + (sin(turn) * long).toFloat(), cy - (cos(turn) * long).toFloat(), paint)
    }
    hand(o / 12, r * 0.5f, 8f, ink)
    hand(m / 60, r * 0.74f, 6f, ink)
    hand(s / 60f, r * 0.86f, 2f, light, 18f)
    paint.style = Paint.Style.FILL
    paint.color = light
    canvas.drawCircle(cx, cy, 5f, paint)
    val x = cx + r + 56
    val wide = w - x - 48
    val coming = next()
    var y = cy - 54
    text(canvas, named(at, "EEEE"), x, y, 26f, 600, light, most = wide)
    y += 74
    text(canvas, "${at.get(Calendar.DAY_OF_MONTH)}", x, y, 78f, 700, ink)
    weather(canvas, x + 124, y, 30f)
    if (coming != null) {
      y += 46
      text(canvas, coming.first, x, y, 19f, 600, ink, most = wide)
      text(canvas, coming.second, x, y + 24, 16f, 500, dim, most = wide)
    }
    power(canvas, w, h)
  }

  private companion object {
    val RED = Color.rgb(255, 59, 48)
    val GREEN = Color.rgb(52, 199, 89)
    val SHIFT = intArrayOf(1, 2, 2, 1, 0, 0, 1, 2)
  }
}
