package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.RectF
import android.os.BatteryManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import android.view.View
import android.view.WindowManager
import kotlin.math.min
import kotlin.math.sin

/**
 * A few seconds over whatever is on screen when the charger goes in or out: a ring with liquid inside, at the
 * battery's level. It fills when plugged in and drains when unplugged. A tap puts it away.
 */
class ChargingOverlay(private val service: AccessibilityService) {
  private val handler = Handler(Looper.getMainLooper())
  private var shown: View? = null
  private val hide = Runnable { remove() }

  fun show(plugged: Boolean) {
    remove()
    if (!enabled(service) || LockScreenActivity.inCall(service)) return
    val battery = service.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED)) ?: return
    val scale = battery.getIntExtra(BatteryManager.EXTRA_SCALE, 100)
    val level = battery.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
    if (level < 0 || scale <= 0) return
    val percent = (level * 100 / scale).coerceIn(0, 100)
    val still = Settings.Global.getFloat(service.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
    val title = if (!plugged) "Charger removed" else if (percent >= 100) "Fully charged" else "Charging"
    val view = RingView(service, percent, plugged, title, timeLeft(plugged, percent), still)
    view.contentDescription = "$title, $percent percent"
    view.setOnClickListener { remove() }
    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
        WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
      PixelFormat.TRANSLUCENT,
    )
    params.title = "PhoneThemesCharging"
    runCatching {
      windows().addView(view, params)
      shown = view
      OwnScreens.strip?.over()
      ExtraDim.over()
      handler.postDelayed(hide, SHOW_MS)
    }.onFailure { android.util.Log.w("PhoneThemes", "Charging animation couldn't show: ${it.javaClass.simpleName}") }
  }

  fun remove() {
    handler.removeCallbacks(hide)
    val view = shown ?: return
    shown = null
    runCatching { windows().removeView(view) }
    runCatching { OwnScreens.strip?.shade(Color.TRANSPARENT) }
  }

  private fun windows() = service.getSystemService(Context.WINDOW_SERVICE) as WindowManager

  /** "About 1 h 10 min to full", when Android knows. */
  private fun timeLeft(plugged: Boolean, percent: Int): String {
    if (!plugged) return "Battery $percent%"
    if (percent >= 100) return "Charger connected"
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return ""
    val ms = service.getSystemService(BatteryManager::class.java)?.computeChargeTimeRemaining() ?: -1L
    if (ms <= 0) return ""
    val minutes = (ms / 60000).toInt().coerceAtLeast(1)
    return if (minutes < 60) "About $minutes min to full" else "About ${minutes / 60} h ${minutes % 60} min to full"
  }

  private class RingView(
    context: Context,
    private val percent: Int,
    private val plugged: Boolean,
    private val title: String,
    private val detail: String,
    private val still: Boolean,
  ) : View(context) {
    private val started = SystemClock.uptimeMillis()
    private val dp = resources.displayMetrics.density
    private val colour = if (plugged) Color.rgb(62, 224, 138) else Color.rgb(255, 157, 77)
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val path = Path()
    private val circle = Path()
    private val box = RectF()

    override fun onDraw(canvas: Canvas) {
      val t = if (still) SHOW_MS / 2 else SystemClock.uptimeMillis() - started
      // In over a quarter second, out over the last quarter second.
      val fade = if (still) 1f else (min(t, (SHOW_MS - t).coerceAtLeast(0)) / 250f).coerceIn(0f, 1f)
      val eased = (t / 1600f).coerceIn(0f, 1f).let { 1f - (1f - it) * (1f - it) }
      // Plugged in: rises from empty to the level. Unplugged: drains from the level to empty.
      val fill = percent / 100f * (if (still) 1f else if (plugged) eased else 1f - eased)
      val sheet = Color.argb((235 * fade).toInt(), 16, 18, 34)
      canvas.drawColor(sheet)
      // The status bar lies above this, dimmed as much as the rest of the screen.
      OwnScreens.strip?.shade(sheet)
      val cx = width / 2f
      val cy = height * 0.42f
      val r = min(width, height) * 0.3f

      circle.reset()
      circle.addCircle(cx, cy, r - 10 * dp, Path.Direction.CW)
      canvas.save()
      canvas.clipPath(circle)
      val inner = r - 10 * dp
      val surface = cy + inner - 2 * inner * fill
      for ((shift, alpha) in listOf(0.0 to 110, 2.4 to 200)) {
        path.reset()
        path.moveTo(cx - inner, cy + inner)
        var x = cx - inner
        while (x <= cx + inner + dp) {
          val wave = if (still || fill <= 0f) 0f else (sin((x - cx) / inner * 3.4 + t / 260.0 + shift) * 5 * dp).toFloat()
          path.lineTo(x, surface + wave)
          x += 4 * dp
        }
        path.lineTo(cx + inner, cy + inner)
        path.close()
        paint.style = Paint.Style.FILL
        paint.color = colour
        paint.alpha = (alpha * fade).toInt()
        if (fill > 0f) canvas.drawPath(path, paint)
      }
      canvas.restore()

      paint.style = Paint.Style.STROKE
      paint.strokeWidth = 9 * dp
      paint.strokeCap = Paint.Cap.ROUND
      box.set(cx - r, cy - r, cx + r, cy + r)
      paint.color = Color.WHITE
      paint.alpha = (40 * fade).toInt()
      canvas.drawOval(box, paint)
      paint.color = colour
      paint.alpha = (255 * fade).toInt()
      if (fill > 0f) canvas.drawArc(box, -90f, 360f * fill, false, paint)

      paint.style = Paint.Style.FILL
      paint.textAlign = Paint.Align.CENTER
      paint.color = Color.WHITE
      paint.alpha = (255 * fade).toInt()
      paint.textSize = r * 0.46f
      canvas.drawText("$percent%", cx, cy + paint.textSize * 0.35f, paint)
      paint.textSize = 22 * dp
      paint.isFakeBoldText = true
      canvas.drawText(title, cx, cy + r + 52 * dp, paint)
      paint.isFakeBoldText = false
      paint.textSize = 15 * dp
      paint.alpha = (190 * fade).toInt()
      canvas.drawText(detail, cx, cy + r + 78 * dp, paint)

      if (!still && t < SHOW_MS) postInvalidateOnAnimation()
    }
  }

  companion object {
    private const val SHOW_MS = 3200L

    /** On unless switched off in the launcher's Settings. */
    fun enabled(context: Context): Boolean =
      context.getSharedPreferences("launcher_kit", Context.MODE_PRIVATE).getString("setting:chargingAnimationOn", null) != "off"
  }
}
