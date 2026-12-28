package expo.modules.launcherkit

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.os.Build
import android.view.View
import kotlin.math.max
import kotlin.math.min

/**
 * The launcher's status bar as the owner's picture has it, on clear glass: the time on the left, a black pill round the
 * camera, and the signal, Wi-Fi and iOS 27 battery on the right. Sizes are those of the approved preview, a bar 44 dp
 * tall.
 */
class StatusStripView(context: Context) : View(context) {
  /** What is seen through the glass over another app: a picture of that app's own top, or one colour until there is one. */
  class Ground(val picture: Bitmap?, val colour: Int)

  private val density = resources.displayMetrics.density
  private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
  private val line = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
  private val glass = Paint()
  private val photo = Paint(Paint.FILTER_BITMAP_FLAG)
  private val words = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    typeface = if (Build.VERSION.SDK_INT >= 28) Typeface.create(Typeface.create("sans-serif", Typeface.NORMAL), 600, false)
    else Typeface.create("sans-serif-medium", Typeface.NORMAL)
    textAlign = Paint.Align.CENTER
  }
  private val box = RectF()
  private val path = Path()
  private val whole = Rect()

  init {
    // Android's own bar is still there underneath for a screen reader: this picture of it has nothing to add.
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
    layoutDirection = LAYOUT_DIRECTION_LTR
  }

  var now = StatusNow()
    set(value) {
      if (field == value) return
      field = value
      invalidate()
    }

  /** Black words, for a light page. */
  var dark = false
    set(value) {
      if (field == value) return
      field = value
      invalidate()
    }

  /** The pill round the camera. Not when the screen lies on its side, where the camera is not at the top. */
  var upright = true
    set(value) {
      if (field == value) return
      field = value
      invalidate()
    }

  /** The camera's hole near the middle of the top edge, if the phone has one there. */
  var hole: RectF? = null
    set(value) {
      field = value
      invalidate()
    }

  /** Laid over the ground too, while a sheet of the launcher's own dims the whole screen (the charging animation). */
  var shade = Color.TRANSPARENT
    set(value) {
      if (field == value) return
      field = value
      invalidate()
    }

  private var ground: Ground? = null
  /** The ground before, while the new one comes in over it. */
  private var before: Ground? = null
  private var mix = 1f
  private var mixing: ValueAnimator? = null
  /** How much of the ground shows: 0 on the launcher's own screens, where the page itself is seen through the glass. */
  private var solid = 0f
  private var fading: ValueAnimator? = null

  fun ground(next: Ground, soft: Boolean) {
    mixing?.cancel()
    mixing = null
    before = if (soft && solid > 0f && isShown) ground else null
    ground = next
    mix = if (before == null) 1f else 0f
    if (before != null) mixing = run(0f, 1f, 0, 180) {
      mix = it
      if (it == 1f) before = null
    }
    invalidate()
  }

  /** Covers what is behind at once; lets the page show again softly, as Android's own bar slides away under it. */
  fun cover(on: Boolean) {
    fading?.cancel()
    fading = null
    if (on || solid == 0f || !isShown) {
      solid = if (on) 1f else 0f
      if (!on) clear()
      invalidate()
      return
    }
    fading = run(solid, 0f, 130, 190) {
      solid = it
      if (it == 0f) clear()
    }
  }

  private fun clear() {
    ground = null
    before = null
  }

  private fun run(from: Float, to: Float, wait: Long, time: Long, step: (Float) -> Unit) = ValueAnimator.ofFloat(from, to).apply {
    startDelay = wait
    duration = time
    addUpdateListener {
      step(it.animatedValue as Float)
      invalidate()
    }
    start()
  }

  /** Takes over the look of [other], whose place this one takes. */
  fun like(other: StatusStripView) {
    now = other.now
    dark = other.dark
    upright = other.upright
    hole = other.hole
    shade = other.shade
    ground = other.ground
    solid = if (other.solid > 0f) 1f else 0f
    alpha = other.alpha
    visibility = other.visibility
  }

  override fun onSizeChanged(w: Int, h: Int, oldW: Int, oldH: Int) {
    // Clear glass: only a gleam that is lost before the lower edge, so that no band is seen.
    glass.shader = LinearGradient(
      0f, 0f, 0f, h.toFloat(),
      intArrayOf(Color.argb(38, 255, 255, 255), Color.argb(10, 255, 255, 255), Color.argb(0, 255, 255, 255)),
      floatArrayOf(0f, 0.55f, 1f),
      Shader.TileMode.CLAMP,
    )
  }

  override fun onDraw(canvas: Canvas) {
    val w = width.toFloat()
    val h = height.toFloat()
    if (w <= 0 || h <= 0) return
    if (solid > 0f) {
      before?.let { lay(canvas, it, solid) }
      ground?.let { lay(canvas, it, solid * mix) }
      if (Color.alpha(shade) > 0) canvas.drawColor(shade)
    }
    canvas.drawRect(0f, 0f, w, h, glass)
    val u = density * (h / density / 44f).coerceIn(0.62f, 1.12f)
    val camera = if (upright) hole else null
    val mid = camera?.centerY()?.takeIf { it > h * 0.25f && it < h * 0.75f } ?: (h / 2)
    val ink = if (dark && Color.alpha(shade) < 110) Color.rgb(11, 13, 16) else Color.WHITE

    words.color = ink
    words.textSize = 16.5f * u
    canvas.drawText(now.time, w * SIDE, mid - (words.ascent() + words.descent()) / 2, words)
    if (upright) pill(canvas, camera, camera?.centerX() ?: (w / 2), mid, h, u)
    val left = w * (1 - SIDE) - 36 * u
    signal(canvas, left, mid, u, ink)
    network(canvas, left + 30.5f * u, mid, u, ink)
    battery(canvas, left + 45 * u, mid, u, ink)
  }

  private fun lay(canvas: Canvas, what: Ground, part: Float) {
    val alpha = (255 * part).toInt()
    if (alpha <= 0) return
    fill.color = what.colour
    fill.alpha = alpha
    canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), fill)
    val picture = what.picture ?: return
    photo.alpha = alpha
    whole.set(0, 0, width, height)
    canvas.drawBitmap(picture, null, whole, photo)
  }

  private fun pill(canvas: Canvas, camera: RectF?, cx: Float, mid: Float, h: Float, u: Float) {
    val room = 2 * (min(mid, h - mid) - density)
    val tall = min(max(29 * u, (camera?.height() ?: 0f) + 6 * density), room)
    val wide = max(108 * u, tall * 3)
    box.set(cx - wide / 2, mid - tall / 2, cx + wide / 2, mid + tall / 2)
    fill.color = Color.BLACK
    canvas.drawRoundRect(box, tall / 2, tall / 2, fill)
    if (now.mic || now.camera) {
      // As on Android: with both in use, the camera's dot.
      fill.color = if (now.camera) Color.rgb(48, 209, 88) else Color.rgb(255, 159, 10)
      canvas.drawCircle(cx + 23 * u, mid, 2.9f * u, fill)
    }
  }

  private fun soft(ink: Int, part: Float) = Color.argb((255 * part).toInt(), Color.red(ink), Color.green(ink), Color.blue(ink))

  private fun shape(points: List<Pair<Float, Float>>, x: Float, y: Float, size: Float) {
    path.reset()
    points.forEachIndexed { i, (px, py) -> if (i == 0) path.moveTo(x + px * size, y + py * size) else path.lineTo(x + px * size, y + py * size) }
    path.close()
  }

  private fun signal(canvas: Canvas, left: Float, mid: Float, u: Float, ink: Int) {
    if (now.airplane) {
      shape(PLANE, left - 1.7f * u, mid - 8.2f * u, 0.68f * u)
      fill.color = ink
      canvas.drawPath(path, fill)
      return
    }
    val foot = mid + 5.8f * u
    BARS.forEachIndexed { i, tall ->
      val x = left + i * 4.7f * u
      box.set(x, foot - tall * u, x + 3.2f * u, foot)
      fill.color = if (i < now.signal) ink else soft(ink, 0.32f)
      canvas.drawRoundRect(box, u, u, fill)
    }
  }

  private fun network(canvas: Canvas, cx: Float, mid: Float, u: Float, ink: Int) {
    if (now.wifi == 0) {
      if (now.mobile.isEmpty()) return
      words.color = ink
      words.textSize = 12.5f * u
      canvas.drawText(now.mobile, cx, mid - (words.ascent() + words.descent()) / 2, words)
      return
    }
    val foot = mid + 6.2f * u
    line.strokeWidth = 2.5f * u
    for (i in 0..1) {
      val r = if (i == 0) 6.4f * u else 10.3f * u
      line.color = if (now.wifi >= i + 2) ink else soft(ink, 0.32f)
      box.set(cx - r, foot - r, cx + r, foot + r)
      canvas.drawArc(box, 225f, 90f, false, line)
    }
    fill.color = ink
    box.set(cx - 3.8f * u, foot - 3.8f * u, cx + 3.8f * u, foot + 3.8f * u)
    canvas.drawArc(box, 225f, 90f, true, fill)
  }

  /** iOS 27's battery: one solid shape without an outline. The empty part is the rest of the same shape, see-through. */
  private fun battery(canvas: Canvas, left: Float, mid: Float, u: Float, ink: Int) {
    val wide = 24.5f * u
    val tall = 12.6f * u
    val top = mid - tall / 2
    val colour = when {
      now.saver -> Color.rgb(255, 204, 0)
      now.charging -> Color.rgb(52, 199, 89)
      now.battery <= 20 -> Color.rgb(255, 59, 48)
      else -> ink
    }
    // The nub, a gap away: solid only when the battery is full.
    fill.color = if (now.battery >= 99) colour else soft(ink, EMPTY)
    box.set(left + wide - 0.4f * u, mid - 2.2f * u, left + wide + 2.6f * u, mid + 2.2f * u)
    canvas.save()
    canvas.clipRect(left + wide + 1.1f * u, top, left + wide + 3 * u, top + tall)
    canvas.drawOval(box, fill)
    canvas.restore()

    fill.color = soft(ink, EMPTY)
    box.set(left, top, left + wide, top + tall)
    canvas.drawRoundRect(box, 4.1f * u, 4.1f * u, fill)
    // Never quite empty: a sliver says the battery is low, nothing at all says nothing.
    val level = left + wide * max(now.battery, 7) / 100f
    canvas.save()
    canvas.clipRect(left, top, level, top + tall)
    fill.color = colour
    canvas.drawRoundRect(box, 4.1f * u, 4.1f * u, fill)
    canvas.restore()
    if (!now.charging) return
    // The bolt, cut out of the solid part and drawn in the words' colour over the empty one.
    shape(BOLT, left + wide / 2, mid, 0.74f * u)
    fill.color = ink
    canvas.drawPath(path, fill)
    canvas.save()
    canvas.clipRect(left, top, level, top + tall)
    fill.color = if (now.saver) Color.rgb(27, 27, 31) else Color.WHITE
    canvas.drawPath(path, fill)
    canvas.restore()
  }

  private companion object {
    /** Where the middle of the time is, and of the icons from the other side. */
    const val SIDE = 0.16f
    const val EMPTY = 0.38f
    val BARS = floatArrayOf(4.4f, 6.6f, 9f, 11.6f)
    val BOLT = listOf(1.8f to -7f, -4f to 0.9f, -0.6f to 0.9f, -1.8f to 7f, 4f to -0.9f, 0.6f to -0.9f)
    /** On a 24 by 24 grid. */
    val PLANE = listOf(
      21f to 16f, 21f to 14f, 13f to 9f, 13f to 3.5f, 12.4f to 2.3f, 11.5f to 2f, 10.6f to 2.3f, 10f to 3.5f, 10f to 9f, 2f to 14f,
      2f to 16f, 10f to 13.5f, 10f to 19f, 8f to 20.5f, 8f to 22f, 11.5f to 21f, 15f to 22f, 15f to 20.5f, 13f to 19f, 13f to 13.5f,
    )
  }
}
