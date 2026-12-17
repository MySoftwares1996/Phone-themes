package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.RectF
import android.graphics.Typeface
import android.os.BatteryManager
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.WindowManager
import android.view.animation.DecelerateInterpolator
import kotlin.math.min

/**
 * The charging animation over other apps (the home screen and the theme's lock screen draw their own): a glass
 * orb that fills to the battery level with a ring pulsing out, the bolt and the percentage, for about two seconds.
 * It never takes a touch, and it's skipped while the screen is off or the user turned it off in Settings.
 */
object ChargeOverlay {
  private const val SHOW_MS = 2300L
  private var view: View? = null
  private val main = Handler(Looper.getMainLooper())

  fun enabled(context: Context): Boolean =
    context.getSharedPreferences("launcher_kit", Context.MODE_PRIVATE).getString("setting:chargeAnimation", null) != "off"

  fun show(service: AccessibilityService) {
    if (view != null || !enabled(service)) return
    val level = service.getSystemService(BatteryManager::class.java)
      ?.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY) ?: return
    if (level !in 0..100) return
    val wm = service.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    val orb = OrbView(service, level)
    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
        WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
      PixelFormat.TRANSLUCENT,
    )
    try {
      wm.addView(orb, params)
      view = orb
      orb.start()
      main.postDelayed({ hide(service) }, SHOW_MS)
    } catch (e: Exception) {
      view = null
    }
  }

  fun hide(context: Context) {
    val v = view ?: return
    view = null
    runCatching { (context.getSystemService(Context.WINDOW_SERVICE) as WindowManager).removeView(v) }
  }

  private class OrbView(context: Context, private val level: Int) : View(context) {
    private val density = resources.displayMetrics.density
    private val color = if (level > 20) Color.rgb(48, 209, 88) else Color.rgb(255, 159, 10)
    private var t = 0f
    private val animator = ValueAnimator.ofFloat(0f, 1f).apply {
      duration = SHOW_MS
      interpolator = DecelerateInterpolator()
      addUpdateListener {
        t = it.animatedValue as Float
        invalidate()
      }
    }
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val text = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.WHITE
      textAlign = Paint.Align.CENTER
      typeface = Typeface.create("sans-serif", Typeface.BOLD)
      setShadowLayer(4 * density, 0f, 1 * density, Color.argb(90, 0, 0, 0))
    }
    private val clip = Path()

    fun start() = animator.start()

    override fun onDetachedFromWindow() {
      animator.cancel()
      super.onDetachedFromWindow()
    }

    override fun onDraw(canvas: Canvas) {
      val cx = width / 2f
      val cy = height / 2f
      val r = 78 * density
      // Fade in fast, hold, fade out over the last fifth.
      val alpha = when {
        t < 0.08f -> t / 0.08f
        t > 0.8f -> (1f - t) / 0.2f
        else -> 1f
      }.coerceIn(0f, 1f)
      paint.style = Paint.Style.FILL
      paint.color = Color.argb((90 * alpha).toInt(), 0, 0, 0)
      canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), paint)

      // The ring pulsing out.
      val pulse = min(1f, t / 0.55f)
      paint.style = Paint.Style.STROKE
      paint.strokeWidth = 3 * density
      paint.color = Color.argb((200 * (1 - pulse) * alpha).toInt(), Color.red(color), Color.green(color), Color.blue(color))
      canvas.drawCircle(cx, cy, r * (1 + 0.7f * pulse), paint)

      // Glass body and the rising liquid.
      paint.style = Paint.Style.FILL
      paint.color = Color.argb((40 * alpha).toInt(), 255, 255, 255)
      canvas.drawCircle(cx, cy, r, paint)
      val rise = min(1f, t / 0.45f)
      val top = cy + r - 2 * r * (level.coerceAtLeast(6) / 100f) * rise
      clip.reset()
      clip.addCircle(cx, cy, r, Path.Direction.CW)
      canvas.save()
      canvas.clipPath(clip)
      paint.color = Color.argb((225 * alpha).toInt(), Color.red(color), Color.green(color), Color.blue(color))
      canvas.drawRect(RectF(cx - r, top, cx + r, cy + r), paint)
      paint.color = Color.argb((150 * alpha).toInt(), 255, 255, 255)
      canvas.drawRect(RectF(cx - r, top, cx + r, top + 3 * density), paint)
      canvas.restore()
      paint.style = Paint.Style.STROKE
      paint.strokeWidth = 3 * density
      paint.color = Color.argb((140 * alpha).toInt(), 255, 255, 255)
      canvas.drawCircle(cx, cy, r, paint)

      // The bolt, the percentage and "Charging".
      text.alpha = (255 * alpha).toInt()
      text.textSize = 30 * density
      canvas.drawText("⚡", cx, cy - 14 * density, text)
      text.textSize = 32 * density
      canvas.drawText("$level%", cx, cy + 24 * density, text)
      text.textSize = 12 * density
      canvas.drawText("Charging", cx, cy + 42 * density, text)
    }
  }
}
