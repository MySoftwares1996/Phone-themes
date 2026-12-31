package expo.modules.launcherkit

import android.animation.TimeInterpolator
import android.app.Notification
import android.content.ComponentName
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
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

/** As the tint of a centre comes, with what is blurred behind it: a soft beginning and a long end; and as both go when it is pushed up. */
internal val TINT_COMES: TimeInterpolator = PathInterpolator(0.3f, 0.3f, 0.2f, 1f)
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
    override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Bitmap>?) = size > 80
  }

  /** The icon of [app] ([RecentsOverride.DIALER] for the phone app of this package), [px] wide. Null when it has none. */
  @Synchronized
  fun of(context: Context, app: String, px: Int): Bitmap? {
    val pm = context.packageManager
    if (Copies.isOne(app)) {
      val page = Copies.page(context, app) ?: return null
      return kept.getOrPut("$app/$px/${runCatching { pm.getPackageInfo(Copies.packageOf(app), 0).lastUpdateTime }.getOrDefault(0L)}") {
        runCatching { tile(page.getIcon(0).mutate(), px).also { Copies.badge(Canvas(it), px.toFloat(), 0.05f) } }.getOrNull() ?: return null
      }
    }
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

  /** What a notification's sign is good for. */
  enum class Kind {
    /** A shape that is made white, as Android wants its signs. */
    SHAPE,
    /** A picture in its own colours, as many of a ColorOS phone's own parts give: made white, all that is on it is lost. */
    PICTURE,
    /** Only a full square, or nothing at all: it says nothing. */
    EMPTY,
  }

  /** [like]: the same number for the same sign. [part]: where in its square something is to be seen, from 0 to 1. */
  class Look(val kind: Kind, val like: Int, val part: RectF)

  /** Looks at a sign before it is shown, small, as it comes: many are not what Android asks for. */
  fun look(sign: Drawable?): Look {
    val nothing = Look(Kind.EMPTY, 0, RectF(0f, 0f, 1f, 1f))
    if (sign == null) return nothing
    val px = 32
    val drawn = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888)
    fit(sign.constantState?.newDrawable()?.mutate() ?: sign, Canvas(drawn), px, 1f)
    val all = IntArray(px * px)
    drawn.getPixels(all, 0, px, 0, 0, px, px)
    val seen = all.indices.filter { Color.alpha(all[it]) > 60 }
    if (seen.size < 14) return nothing
    val left = seen.minOf { it % px }
    val right = seen.maxOf { it % px } + 1
    val top = seen.minOf { it / px }
    val foot = seen.maxOf { it / px } + 1
    val full = seen.filter { Color.alpha(all[it]) > 190 }
    // Two colours far apart, each on more than a few points: something is drawn on something.
    fun spread(channel: (Int) -> Int): Int {
      if (full.size < px) return 0
      val values = full.map { channel(all[it]) }.sorted()
      return values[values.size * 93 / 100] - values[values.size * 7 / 100]
    }
    val kind = when {
      maxOf(spread(Color::red), spread(Color::green), spread(Color::blue)) > 64 -> Kind.PICTURE
      full.size > (right - left) * (foot - top) * 0.77f -> Kind.EMPTY
      else -> Kind.SHAPE
    }
    return Look(kind, all.contentHashCode(), RectF(left / px.toFloat(), top / px.toFloat(), right / px.toFloat(), foot / px.toFloat()))
  }

  /** Those the person knows by their icon. */
  private val known = HashSet<String>()

  /** An app the person knows by its icon on the home screen. Android's own parts have none: they show the sign in their notification. */
  @Synchronized
  fun isKnown(context: Context, app: String) = app == RecentsOverride.DIALER || app == context.packageName || app in known ||
    // Only a yes is kept: an app that is being updated this moment has none.
    ((if (Copies.isOne(app)) Copies.page(context, app) != null else runCatching { context.packageManager.getLaunchIntentForPackage(app) != null }.getOrDefault(false)) && known.add(app))

  /** The icon of a part of the phone, where it has one of its own: Android gives a green robot for all others. */
  private fun own(context: Context, app: String, px: Int) =
    if (runCatching { context.packageManager.getApplicationInfo(Copies.packageOf(app), 0).icon != 0 }.getOrDefault(false)) of(context, app, px) else null

  /**
   * What stands for [app] beside its notification [n]: its icon if the person knows it by that, else the sign in the
   * notification. There is always a symbol on it, at the least a bell. The same picture for the same sign.
   */
  fun of(context: Context, app: String, n: Notification, px: Int): Bitmap {
    if (isKnown(context, app)) of(context, app, px)?.let { return it }
    val sign = runCatching { n.smallIcon?.loadDrawable(context) }.getOrNull()
    val look = look(sign)
    if (sign == null || look.kind == Kind.EMPTY) return own(context, app, px) ?: keep("bell/$px/${n.color}") { symbol(px, n.color, BELL) }
    return keep("$app/$px/${look.like}/${n.color}") { if (look.kind == Kind.PICTURE) picture(sign, look, px) else mark(sign, px, n.color) }
  }

  /** For the song's card, where the player has no icon. */
  fun player(context: Context, app: String, px: Int): Bitmap = of(context, app, px) ?: keep("note/$px") { symbol(px, 0, NOTE) }

  /** What runs is a recording: a dot in a ring, as on every recorder. */
  fun recording(px: Int, colour: Int): Bitmap = keep("recording/$px/$colour") { symbol(px, colour, RECORD) }

  /** An empty battery with a little in it, on nothing. */
  fun battery(px: Int, colour: Int): Bitmap = keep("battery/$px/$colour") {
    val made = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(made)
    canvas.scale(px / 24f, px / 24f)
    val line = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = colour
      style = Paint.Style.STROKE
      strokeWidth = 1.7f
    }
    val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = colour }
    canvas.drawRoundRect(1.6f, 6.6f, 20f, 17.4f, 3.6f, 3.6f, line)
    canvas.drawRoundRect(21.4f, 10f, 23f, 14f, 0.8f, 0.8f, fill)
    canvas.drawRoundRect(3.9f, 8.9f, 7.5f, 15.1f, 1.3f, 1.3f, fill)
    made
  }

  @Synchronized
  private fun keep(key: String, make: () -> Bitmap) = kept.getOrPut(key, make)

  /** The white sign of a notification on a tile of [colour], or a grey one: for what has no icon the person knows. */
  fun mark(sign: Drawable, px: Int, colour: Int): Bitmap = blank(px, colour) { canvas ->
    sign.mutate().let {
      it.setTint(Color.WHITE)
      fit(it, canvas, px, 0.62f)
    }
  }

  /** In its own colours: as large as the tile when it is a tile itself, else on a light one. */
  private fun picture(sign: Drawable, look: Look, px: Int): Bitmap {
    val made = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(made)
    val wide = look.part.width()
    val tall = look.part.height()
    val whole = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888)
    fit(sign, Canvas(whole), px, 1f)
    val corner = whole.getPixel(((look.part.left + wide * 0.12f) * px).toInt().coerceIn(0, px - 1), ((look.part.top + tall * 0.12f) * px).toInt().coerceIn(0, px - 1))
    val isTile = Color.alpha(corner) > 200 && abs(wide - tall) < 0.12f
    if (!isTile) canvas.drawColor(Color.rgb(242, 244, 248))
    // Without the empty edge round it.
    val size = px * (if (isTile) 1f else 0.76f) / max(wide, tall)
    val x = px / 2f - (look.part.left + wide / 2) * size
    val y = px / 2f - (look.part.top + tall / 2) * size
    canvas.drawBitmap(whole, null, RectF(x, y, x + size, y + size), Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG))
    return made
  }

  /** One of our own white symbols on a tile. */
  private fun symbol(px: Int, colour: Int, shape: Path): Bitmap = blank(px, colour) { canvas ->
    canvas.translate(px * 0.19f, px * 0.19f)
    canvas.scale(px * 0.62f / 24, px * 0.62f / 24)
    canvas.drawPath(shape, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE })
  }

  /** On a 24 by 24 grid. */
  private val BELL = Path().apply {
    moveTo(18f, 16f)
    lineTo(18f, 11f)
    cubicTo(18f, 7.93f, 16.36f, 5.36f, 13.5f, 4.68f)
    lineTo(13.5f, 4f)
    cubicTo(13.5f, 3.17f, 12.83f, 2.5f, 12f, 2.5f)
    cubicTo(11.17f, 2.5f, 10.5f, 3.17f, 10.5f, 4f)
    lineTo(10.5f, 4.68f)
    cubicTo(7.63f, 5.36f, 6f, 7.92f, 6f, 11f)
    lineTo(6f, 16f)
    lineTo(4f, 18f)
    lineTo(4f, 19f)
    lineTo(20f, 19f)
    lineTo(20f, 18f)
    close()
    moveTo(12f, 22f)
    cubicTo(13.1f, 22f, 14f, 21.1f, 14f, 20f)
    lineTo(10f, 20f)
    cubicTo(10f, 21.1f, 10.89f, 22f, 12f, 22f)
    close()
  }
  private val NOTE = Path().apply {
    addCircle(9.5f, 17f, 4f, Path.Direction.CW)
    addRect(11.4f, 3f, 13.5f, 17f, Path.Direction.CW)
    addRect(11.4f, 3f, 18.5f, 7f, Path.Direction.CW)
  }
  private val RECORD = Path().apply {
    addCircle(12f, 12f, 6f, Path.Direction.CW)
    addCircle(12f, 12f, 11.4f, Path.Direction.CW)
    addCircle(12f, 12f, 9.2f, Path.Direction.CCW)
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

/** Every point becomes the middle of those [r] to each side of it; past the edge the last one goes on. */
internal fun smear(from: IntArray, to: IntArray, w: Int, h: Int, r: Int, across: Boolean) {
  val lines = if (across) h else w
  val length = if (across) w else h
  val step = if (across) 1 else w
  val n = 2 * r + 1
  for (l in 0 until lines) {
    val start = if (across) l * w else l
    fun at(i: Int) = from[start + i.coerceIn(0, length - 1) * step]
    var red = 0
    var green = 0
    var blue = 0
    for (i in -r..r) at(i).let {
      red += it shr 16 and 255
      green += it shr 8 and 255
      blue += it and 255
    }
    for (i in 0 until length) {
      to[start + i * step] = Color.rgb(red / n, green / n, blue / n)
      val on = at(i + r + 1)
      val off = at(i - r)
      red += (on shr 16 and 255) - (off shr 16 and 255)
      green += (on shr 8 and 255) - (off shr 8 and 255)
      blue += (on and 255) - (off and 255)
    }
  }
}

/** [less] times smaller and quite soft: three times over comes to the same as the phone's own way of blurring. */
internal fun softened(picture: Bitmap, less: Int, r: Int): Bitmap {
  val w = (picture.width / less).coerceAtLeast(2)
  val h = (picture.height / less).coerceAtLeast(2)
  var small = soft(picture)
  while (small.width >= w * 2) small = Bitmap.createScaledBitmap(small, small.width / 2, (small.height / 2).coerceAtLeast(1), true)
  small = Bitmap.createScaledBitmap(small, w, h, true)
  val from = IntArray(w * h)
  val to = IntArray(w * h)
  small.getPixels(from, 0, w, 0, 0, w, h)
  repeat(3) {
    smear(from, to, w, h, r, true)
    smear(to, from, w, h, r, false)
  }
  return Bitmap.createBitmap(from, w, h, Bitmap.Config.ARGB_8888)
}
