package expo.modules.launcherkit

import android.animation.TimeInterpolator
import android.content.ComponentName
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.graphics.drawable.AdaptiveIconDrawable
import android.graphics.drawable.Drawable
import android.graphics.fonts.Font
import android.graphics.fonts.FontFamily
import android.graphics.fonts.FontStyle
import android.os.Build
import android.util.Log
import android.view.animation.PathInterpolator
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min

/**
 * A size, a place or a strength that goes to its goal on its own and can be turned round at any moment without a jump.
 * [quick]: how fast; [damp]: 1 without any swing.
 */
internal class Spring(var x: Float, private var quick: Float = 15f, private val damp: Float = 1f) {
  var goal = x
    private set
  var speed = 0f

  fun go(to: Float, faster: Float = quick) {
    goal = to
    quick = faster
  }

  fun put(at: Float) {
    x = at
    goal = at
    speed = 0f
  }

  /** One frame on; false once it rests. [calm]: the phone's animations are switched off. */
  fun step(dt: Float, calm: Boolean): Boolean {
    if (x == goal && speed == 0f) return false
    if (!calm) {
      val times = ceil(dt / 0.004f).toInt()
      val d = if (times > 0) dt / times else 0f
      repeat(times) {
        speed += (-quick * quick * (x - goal) - 2 * damp * quick * speed) * d
        x += speed * d
      }
      if (abs(x - goal) > 0.002f || abs(speed) > 0.01f) return true
    }
    x = goal
    speed = 0f
    return false
  }
}

/** Never more than this in one picture, in seconds. */
internal const val MOST_STEP = 0.25f

internal fun part(v: Float) = v.coerceIn(0f, 1f)

/** As the tint of a centre comes, with what is blurred behind it (`slide` in the design folder), and as both go when it is pushed up. */
internal val TINT_COMES: TimeInterpolator = PathInterpolator(0.16f, 1f, 0.3f, 1f)
internal val TINT_LEAVES = TimeInterpolator { t ->
  // A spring without swing takes the page away; the tint is gone at seven tenths of the way (Panel.tsx).
  val x = t * 2.44f
  part((1 - (1 + x) * exp(-x)) / 0.7f)
}

internal fun between(a: Float, b: Float, t: Float) = a + (b - a) * t

/** The letters of the approved preview, the same on every phone whatever font it is set to. */
internal object StatusFont {
  private val made = HashMap<Int, Typeface>()

  fun of(context: Context, weight: Int): Typeface = made.getOrPut(weight) {
    runCatching { roboto(context, weight) }.onFailure { Log.w("PhoneThemes", "Status bar: its font isn't there (${it.javaClass.simpleName})") }.getOrNull()
      ?: if (Build.VERSION.SDK_INT >= 28) Typeface.create(Typeface.create("sans-serif", Typeface.NORMAL), weight, false)
      else Typeface.create(if (weight >= 500) "sans-serif-medium" else "sans-serif", Typeface.NORMAL)
  }

  /** Letters it does not have (Hindi, Telugu, ...) come from the phone. */
  private fun roboto(context: Context, weight: Int): Typeface? {
    if (Build.VERSION.SDK_INT < 29) return null
    val font = Font.Builder(context.assets, "launcherkit/roboto.ttf").setFontVariationSettings("'wght' $weight").setWeight(weight).build()
    return Typeface.CustomFallbackBuilder(FontFamily.Builder(font).build())
      .setStyle(FontStyle(weight, FontStyle.FONT_SLANT_UPRIGHT)).setSystemFallback("sans-serif").build()
  }
}

/** The same picture where its points can be read and drawn anywhere. */
internal fun soft(picture: Bitmap): Bitmap =
  if (Build.VERSION.SDK_INT >= 26 && picture.config == Bitmap.Config.HARDWARE) picture.copy(Bitmap.Config.ARGB_8888, false) ?: picture else picture

/** A square picture and its halves, so that it is sharp at every size it is drawn in. */
internal class Pic(whole: Bitmap) {
  private val sizes = generateSequence(soft(whole)) { if (it.width > 64) Bitmap.createScaledBitmap(it, it.width / 2, it.height / 2, true) else null }.toList()
  private val shaders = arrayOfNulls<BitmapShader>(sizes.size)
  private val place = Matrix()

  /** [size] wide with round corners. [px]: how many pixels one unit of the canvas is. */
  fun draw(canvas: Canvas, paint: Paint, x: Float, y: Float, size: Float, corner: Float, px: Float, strength: Float) {
    if (strength <= 0.004f || size <= 0f) return
    val i = sizes.indexOfLast { it.width >= size * px }.coerceAtLeast(0)
    val shader = shaders[i] ?: BitmapShader(sizes[i], Shader.TileMode.CLAMP, Shader.TileMode.CLAMP).also { shaders[i] = it }
    place.setScale(size / sizes[i].width, size / sizes[i].height)
    place.postTranslate(x, y)
    shader.setLocalMatrix(place)
    paint.color = Color.BLACK
    paint.shader = shader
    paint.alpha = (255 * part(strength)).toInt()
    canvas.drawRoundRect(x, y, x + size, y + size, corner, corner, paint)
    paint.shader = null
    paint.alpha = 255
  }
}

/** Apps' icons as whole tiles, right into the corners: whoever draws one rounds it. */
internal object AppIcons {
  private val kept = object : LinkedHashMap<String, Bitmap>(16, 0.75f, true) {
    override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Bitmap>?) = size > 60
  }

  /** The icon of [app] ([RecentsOverride.DIALER] for the phone app of this package), [px] wide. Null when it has none. */
  @Synchronized
  fun of(context: Context, app: String, px: Int): Bitmap? {
    val pm = context.packageManager
    val dialer = app == RecentsOverride.DIALER
    // Another version of the app may have another icon.
    val version = runCatching { pm.getPackageInfo(if (dialer) context.packageName else app, 0).lastUpdateTime }.getOrNull() ?: return null
    return kept.getOrPut("$app/$px/$version") {
      runCatching {
        val icon = if (dialer) pm.getActivityIcon(ComponentName(context.packageName, RecentsOverride.DIALER_ACTIVITY)) else pm.getApplicationIcon(app)
        tile(icon.mutate(), px)
      }.getOrNull() ?: return null
    }
  }

  fun tile(icon: Drawable, px: Int): Bitmap {
    val made = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(made)
    if (Build.VERSION.SDK_INT >= 26 && icon is AdaptiveIconDrawable) {
      // Its layers reach out over the part that is seen on every side.
      val over = (px * AdaptiveIconDrawable.getExtraInsetFraction()).toInt()
      for (layer in listOf(icon.background, icon.foreground)) {
        layer?.setBounds(-over, -over, px + over, px + over)
        layer?.draw(canvas)
      }
    } else {
      icon.setBounds(0, 0, px, px)
      icon.draw(canvas)
    }
    return made
  }

  /** The middle square of a picture, [px] wide. */
  fun square(picture: Bitmap, px: Int): Bitmap {
    var from = soft(picture)
    val side = min(from.width, from.height)
    from = Bitmap.createBitmap(from, (from.width - side) / 2, (from.height - side) / 2, side, side)
    // By halves: a large picture shrunk in one step gets rough.
    while (from.width >= px * 2) from = Bitmap.createScaledBitmap(from, from.width / 2, from.height / 2, true)
    return if (from.width == px) from else Bitmap.createScaledBitmap(from, px, px, true)
  }

  /** The white sign of a notification on a tile of [colour], or a grey one: for what has no icon the person knows. */
  fun mark(sign: Drawable?, px: Int, colour: Int): Bitmap = blank(px, colour) { canvas ->
    sign?.mutate()?.let {
      it.setTint(Color.WHITE)
      fit(it, canvas, px, 0.62f)
    }
  }

  /** A picture that may be see-through, such as the arrow to the next turn: on a tile then. */
  fun sign(picture: Bitmap, px: Int, colour: Int): Bitmap {
    val p = soft(picture)
    val corners = listOf(0 to 0, p.width - 1 to 0, 0 to p.height - 1, p.width - 1 to p.height - 1)
    if (corners.all { (x, y) -> Color.alpha(p.getPixel(x, y)) > 200 }) return square(p, px)
    return blank(px, if (Color.alpha(colour) == 0 || colour == 0) Color.rgb(34, 160, 94) else colour) { canvas ->
      val scale = px * 0.74f / max(p.width, p.height)
      val w = p.width * scale
      val h = p.height * scale
      canvas.drawBitmap(p, null, RectF((px - w) / 2, (px - h) / 2, (px + w) / 2, (px + h) / 2), Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG))
    }
  }

  /** Only its shape, dark: the one who is on the way, on a light round. */
  fun silhouette(icon: Drawable, px: Int): Bitmap = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888).also {
    val shape = icon.mutate()
    shape.setTint(Color.rgb(20, 16, 8))
    fit(shape, Canvas(it), px, 1f)
  }

  /** As it is, within a square. */
  fun plain(icon: Drawable, px: Int): Bitmap = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888).also { fit(icon, Canvas(it), px, 1f) }

  private fun fit(icon: Drawable, canvas: Canvas, px: Int, part: Float) {
    val wide = icon.intrinsicWidth.takeIf { it > 0 } ?: 1
    val tall = icon.intrinsicHeight.takeIf { it > 0 } ?: 1
    val scale = px * part / max(wide, tall)
    val w = (wide * scale / 2).toInt()
    val h = (tall * scale / 2).toInt()
    icon.setBounds(px / 2 - w, px / 2 - h, px / 2 + w, px / 2 + h)
    icon.draw(canvas)
  }

  /** A tile of one colour, a little darker towards its foot. */
  private fun blank(px: Int, colour: Int, draw: (Canvas) -> Unit): Bitmap {
    val made = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(made)
    val top = if (colour == 0) Color.rgb(143, 155, 176) else colour or (0xff shl 24)
    val hsv = FloatArray(3)
    Color.colorToHSV(top, hsv)
    hsv[2] *= 0.66f
    val paint = Paint()
    paint.shader = LinearGradient(0f, 0f, 0f, px.toFloat(), top, Color.HSVToColor(hsv), Shader.TileMode.CLAMP)
    canvas.drawRect(0f, 0f, px.toFloat(), px.toFloat(), paint)
    draw(canvas)
    return made
  }

  /** The strongest colour in a picture. */
  fun vivid(picture: Bitmap): Int {
    val small = Bitmap.createScaledBitmap(soft(picture), 24, 24, true)
    val hsv = FloatArray(3)
    val weight = FloatArray(12)
    val red = FloatArray(12)
    val green = FloatArray(12)
    val blue = FloatArray(12)
    for (y in 0 until small.height) for (x in 0 until small.width) {
      val c = small.getPixel(x, y)
      if (Color.alpha(c) < 200) continue
      Color.colorToHSV(c, hsv)
      val much = hsv[1] * hsv[1] * hsv[2]
      if (much < 0.08f) continue
      val i = (hsv[0] / 30f).toInt().coerceIn(0, 11)
      weight[i] += much
      red[i] += Color.red(c) * much
      green[i] += Color.green(c) * much
      blue[i] += Color.blue(c) * much
    }
    val best = weight.indices.maxByOrNull { weight[it] } ?: 0
    if (weight[best] < 4f) return Color.rgb(232, 236, 242)
    return Color.rgb((red[best] / weight[best]).toInt(), (green[best] / weight[best]).toInt(), (blue[best] / weight[best]).toInt())
  }

  /** The same colour, light enough to be read on black. */
  fun onBlack(colour: Int): Int {
    val hsv = FloatArray(3)
    Color.colorToHSV(colour, hsv)
    if (hsv[1] < 0.12f) return Color.rgb(232, 236, 242)
    // Blue and violet look darker than the others.
    hsv[1] = hsv[1].coerceAtMost(if (hsv[0] in 195f..300f) 0.58f else 0.72f)
    hsv[2] = 1f
    return Color.HSVToColor(hsv)
  }
}
