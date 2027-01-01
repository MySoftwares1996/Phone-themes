package expo.modules.launcherkit

import android.animation.TimeInterpolator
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
import android.graphics.Region
import android.graphics.Shader
import android.os.Build
import android.view.View
import android.view.animation.AnimationUtils
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

/** How many pixels a dp of the approved preview is on a bar this tall: smaller only on a very low one. */
internal fun barUnit(bar: Int, density: Float) = density * (bar / density / 40f).coerceIn(0.62f, 1f)

/**
 * The launcher's status bar as the owner approved it, on clear glass, over the whole width: the time, the internet speed
 * and the icons of the apps with a notification on the left, the black pill ([Island]) round the camera, and the signal
 * of both SIMs, Wi-Fi or 4G and the iOS 27 battery on the right. Sizes are the approved preview's, in dp.
 */
internal class StatusStripView(context: Context, private val island: Island) : View(context) {
  /** What is seen through the glass over another app: a picture of that app's own top, or one colour until there is one. */
  class Ground(val picture: Bitmap?, val colour: Int, /** As many of its rows as the bar has. */ val rows: Int)

  private val density = resources.displayMetrics.density
  private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
  private val line = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
  private val glass = Paint()
  private val photo = Paint(Paint.FILTER_BITMAP_FLAG)
  private val icon = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
  private fun pen(weight: Int) = Paint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG).apply { typeface = StatusFont.of(context, weight) }
  private val words = pen(600)
  private val figures = pen(700)
  private val box = RectF()
  private val path = Path()
  private val from = Rect()
  private val whole = RectF()

  init {
    // Android's own bar is still there underneath for a screen reader: this picture of it has nothing to add.
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
    layoutDirection = LAYOUT_DIRECTION_LTR
  }

  /** How tall the bar itself is: the window reaches further down while the pill does. */
  var bar = 0
    set(value) {
      if (field == value) return
      field = value
      // Clear glass: only a gleam that is lost before the lower edge, so that no band is seen.
      glass.shader = LinearGradient(
        0f, 0f, 0f, value.toFloat(),
        intArrayOf(Color.argb(38, 255, 255, 255), Color.argb(10, 255, 255, 255), Color.argb(0, 255, 255, 255)),
        floatArrayOf(0f, 0.55f, 1f),
        Shader.TileMode.CLAMP,
      )
      invalidate()
    }

  var now = StatusNow()
    set(value) {
      if (field == value) return
      field = value
      invalidate()
    }

  /** Black words, for a light page. They turn softly, with the ground. */
  var dark = false
    set(value) {
      if (field == value) return
      field = value
      invalidate()
    }
  private val black = Spring(0f, 22f)
  /** How much of the black ground is there, where the person wants the bar always black. */
  private val floor = Spring(0f, 14f)

  /** The pill round the camera. Not when the screen lies on its side, where the camera is not at the top. */
  var upright = true
    set(value) {
      if (field == value) return
      field = value
      invalidate()
    }

  /** From where to where the icons of the apps with a notification lie, in pixels; the same twice where there are none. */
  var iconsFrom = 0f
    private set
  var iconsEnd = 0f
    private set
  private var iconsWide = 0f

  /** The camera's hole near the middle of the top edge, if the phone has one there. */
  var hole: RectF? = null
    set(value) {
      field = value
      invalidate()
    }

  /** How far down the middle of it all is while the phone stands upright, in pixels. */
  /** The whole screen, for what grows out of the pill. */
  var tall = resources.displayMetrics.heightPixels
  var middle = 0f
    set(value) {
      if (field == value) return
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

  /** The person's own choices. */
  var look = BarLook()
    set(value) {
      if (field == value) return
      field = value
      invalidate()
    }

  /** How many notifications wait. */
  var many = 0
    set(value) {
      if (field == value) return
      field = value
      invalidate()
    }

  /** The icons of the apps with a notification, the newest first. Side by side in a small capsule of glass, or one behind the other. */
  var apps: List<Pic> = emptyList()
    set(value) {
      if (field == value) return
      if (isShown) {
        gone = field
        come.put(0f)
      }
      field = value
      come.go(1f)
      invalidate()
    }
  private var gone: List<Pic> = emptyList()
  private val come = Spring(1f, 15f)

  /** One icon in the capsule: which place it is on its way to, and how far it has come. */
  private class Tile(val pic: Pic, place: Float, there: Float) {
    val at = Spring(place, 14f)
    val come = Spring(there, 14f)
  }
  private val tiles = ArrayList<Tile>()
  /** The capsule itself: how much of it is there, and how wide it is. */
  private val capsule = Spring(0f, 14f)
  private val capsuleWide = Spring(0f, 14f)
  /** Drawn before: from then on what changes in it moves. */
  private var tilesKnown = false
  /** Where the speed is: 0 beside the time, 1 beside the signal. */
  private val side = Spring(0f, 11f)
  private var sideKnown = false
  /** How much of the battery's number is there beside it: it makes room for a wide pill. */
  private val numbered = Spring(1f, 13f)
  /** How much of the Bluetooth device is there, and how wide it is: its sign, and its battery where it tells of one. */
  private val near = Spring(0f, 13f)
  private val nearWide = Spring(RUNE_WIDE, 13f)
  /** Its battery as it was last told, for the moment it takes to go. */
  private var nearLevel = -1
  // ---- The free room ----

  /** What would be useful there, the most important first; the first that has room is shown. */
  var useful: List<Useful> = emptyList()
    set(value) {
      if (field == value) return
      field = value
      invalidate()
    }

  /** One of them with the words that have room, on the right beside the other signs, or on the left before the pill. */
  private data class Told(val what: Useful, val words: String, val right: Boolean)
  private var stands: Told? = null
  /** How much of its place on the right is made, how wide it is, and how much of it is to be seen. */
  private val taken = Spring(0f, 13f)
  private val toldWide = Spring(0f, 13f)
  private val there = Spring(0f, 18f)
  /** From where to where it lies, in pixels, and what it is; the same twice while there is nothing. */
  var usefulFrom = 0f
    private set
  var usefulEnd = 0f
    private set
  val usefulKind: String? get() = stands?.what?.kind
  private var toldAt = 0f
  private var toldTo = 0f

  /** The battery's size: it grows and shrinks to the one chosen, and the others make room for it. */
  private val cell = Spring(1f, 13f)

  // ---- What it lies on ----

  private var ground: Ground? = null
  /** The ground before, while the new one comes in over it. */
  private var before: Ground? = null
  private var mix = 1f
  private var mixing: ValueAnimator? = null
  /** How much of the ground shows: 0 on the launcher's own screens, where the page itself is seen through the glass. */
  private var solid = 0f
  private var fading: ValueAnimator? = null
  /** The centres' own dark tint, which comes and goes as theirs does. */
  private var veil = 0f
  private var veilGoal = 0f
  private var veiling: ValueAnimator? = null
  /** A centre's tint is on, or on its way. */
  val veiled get() = veilGoal > 0f

  fun ground(next: Ground, soft: Boolean) {
    if (soft || mix >= 1f) {
      mixing?.cancel()
      mixing = null
      before = if (soft && solid > 0f && isShown) ground else null
      mix = if (before == null) 1f else 0f
      if (before != null) mixing = run(0f, 1f, 0, MIX_MS) {
        mix = it
        if (it == 1f) before = null
      }
    }
    // Another picture of the same page while it is still coming in: that goes on.
    ground = next
    invalidate()
  }

  /** Covers what is behind at once; lets the page show again softly, where nothing of Android's is under it any more. */
  fun cover(on: Boolean) {
    fading?.cancel()
    fading = null
    if (on || solid == 0f || !isShown) {
      solid = if (on) 1f else 0f
      if (!on) clear()
      invalidate()
      return
    }
    fading = run(solid, 0f, 0, 160) {
      solid = it
      if (it == 0f) clear()
    }
  }

  private fun clear() {
    ground = null
    before = null
  }

  /** The tint of a centre goes to [part] in [time], as it does on the page itself; [leaves]: pushed up and away. */
  fun veil(part: Float, time: Long, leaves: Boolean) {
    veiling?.cancel()
    veiling = null
    veilGoal = part
    if (time <= 0 || !isShown) {
      veil = part
      return invalidate()
    }
    veiling = run(veil, part, 0, time, if (leaves) TINT_LEAVES else TINT_COMES) { veil = it }
  }

  private fun run(from: Float, to: Float, wait: Long, time: Long, way: TimeInterpolator? = null, step: (Float) -> Unit) = ValueAnimator.ofFloat(from, to).apply {
    startDelay = wait
    duration = time
    if (way != null) interpolator = way
    addUpdateListener {
      step(it.animatedValue as Float)
      invalidate()
    }
    start()
  }

  /** Takes over the look of [other], whose place this one takes. */
  fun like(other: StatusStripView) {
    bar = other.bar
    now = other.now
    dark = other.dark
    black.put(other.black.goal)
    upright = other.upright
    hole = other.hole
    middle = other.middle
    shade = other.shade
    look = other.look
    many = other.many
    apps = other.apps
    come.put(1f)
    side.put(other.side.goal)
    sideKnown = other.sideKnown
    numbered.put(other.numbered.goal)
    near.put(other.near.goal)
    nearWide.put(other.nearWide.goal)
    nearLevel = other.nearLevel
    useful = other.useful
    stands = other.stands
    taken.put(other.taken.goal)
    toldWide.put(other.toldWide.goal)
    there.put(other.there.goal)
    usefulFrom = other.usefulFrom
    usefulEnd = other.usefulEnd
    cell.put(other.look.battery)
    ground = other.ground
    solid = if (other.solid > 0f) 1f else 0f
    veil = other.veilGoal
    veilGoal = veil
    alpha = other.alpha
    visibility = other.visibility
  }

  // ---- Time ----

  private val still = Runnable { invalidate() }

  /** The next picture: at once while something moves, or when a clock or the sound's bars look different by themselves. */
  private fun next(moving: Boolean, calm: Boolean) {
    removeCallbacks(still)
    if (moving) return postInvalidateOnAnimation()
    val wait = if (upright) island.beat(calm) else -1
    if (wait >= 0) postDelayed(still, wait)
  }

  override fun onVisibilityChanged(changedView: View, visibility: Int) {
    super.onVisibilityChanged(changedView, visibility)
    fresh = true
    if (visibility == VISIBLE) invalidate() else removeCallbacks(still)
  }

  /** Off with the screen: nothing in it is drawn on in the dark. */
  var awake = true
    set(value) {
      if (field == value) return
      field = value
      if (value) invalidate() else removeCallbacks(still)
    }

  private fun calm() = when {
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU -> ValueAnimator.getDurationScale() == 0f
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.O -> !ValueAnimator.areAnimatorsEnabled()
    else -> false
  }

  // ---- Drawing ----

  override fun onDraw(canvas: Canvas) {
    val h = bar.toFloat()
    if (width <= 0 || h <= 0) return
    floor.go(if (look.ground == "black") 1f else 0f)
    if (fresh) floor.put(floor.goal)
    val floored = part(floor.x)
    if (solid > 0f && floored < 1f) {
      before?.let { lay(canvas, it, solid) }
      ground?.let { lay(canvas, it, solid * mix) }
      if (veil > 0f) {
        fill.color = Color.argb((255 * part(veil * solid)).toInt(), 10, 18, 34)
        canvas.drawRect(0f, 0f, width.toFloat(), h, fill)
      }
      if (Color.alpha(shade) > 0) {
        fill.color = shade
        canvas.drawRect(0f, 0f, width.toFloat(), h, fill)
      }
    }
    glass.alpha = (255 * (1 - floored)).toInt()
    if (floored < 1f) canvas.drawRect(0f, 0f, width.toFloat(), h, glass)
    if (floored > 0f) {
      fill.color = Color.argb((255 * floored).toInt(), 0, 0, 0)
      canvas.drawRect(0f, 0f, width.toFloat(), h, fill)
    }

    // The sizes of the approved preview, however tall the phone's own bar is; smaller only on a very low one.
    val u = barUnit(bar, density)
    val camera = if (upright) hole else null
    val mid = (if (upright && middle > 0f) middle else h / 2) / u
    val wide = width / u
    val cx = (camera?.centerX() ?: (width / 2f)) / u

    val calm = calm()
    val time = AnimationUtils.currentAnimationTimeMillis()
    // By the time that went, however few pictures a busy phone draws meanwhile. After a rest: one small step on, not a jump.
    val dt = if (time - last > 100 && !went) 0.008f else ((time - last) / 1000f).coerceIn(0f, MOST_STEP)
    last = time
    var moving = upright && island.step(time, calm)
    if (come.step(dt, calm)) moving = true else gone = emptyList()
    if (floor.step(dt, calm)) moving = true
    black.go(if (dark && floor.goal == 0f && Color.alpha(shade) < 110 && !(upright && island.far > 0.35f)) 1f else 0f)
    // Not seen until now: there is nothing to turn from.
    if (fresh) black.put(black.goal)
    if (fresh) cell.put(look.battery) else cell.go(look.battery)
    fresh = false
    if (black.step(dt, calm)) moving = true
    val ink = tone(black.x)
    if (capsule.step(dt, calm)) moving = true
    if (capsuleWide.step(dt, calm)) moving = true
    for (tile in tiles) {
      if (tile.at.step(dt, calm)) moving = true
      if (tile.come.step(dt, calm)) moving = true
    }
    side.step(dt, calm)
    numbered.step(dt, calm)
    near.step(dt, calm)
    nearWide.step(dt, calm)
    taken.step(dt, calm)
    toldWide.step(dt, calm)
    there.step(dt, calm)
    if (cell.step(dt, calm)) moving = true
    canvas.save()
    canvas.scale(u, u)
    // The time and the battery stand over the call screen too, as that goes into the pill or comes out of it.
    val over = upright && island.whole
    if (over) island.draw(canvas, u, cx, mid, wide, tall / u)
    if (words(canvas, wide, mid, cx, u, ink)) moving = true
    if (upright) {
      if (!over) island.draw(canvas, u, cx, mid, wide, tall / u)
      dot(canvas, cx, mid)
    }
    canvas.restore()
    went = moving
    if (awake) next(moving, calm)
  }

  private var last = 0L
  /** Something was on its way in the last picture. */
  private var went = false
  private var fresh = true

  private fun lay(canvas: Canvas, what: Ground, part: Float) {
    val alpha = (255 * part).toInt()
    if (alpha <= 0) return
    fill.color = what.colour
    fill.alpha = alpha
    whole.set(0f, 0f, width.toFloat(), bar.toFloat())
    canvas.drawRect(whole, fill)
    val picture = what.picture ?: return
    photo.alpha = alpha
    from.set(0, 0, picture.width, what.rows.coerceIn(1, picture.height))
    canvas.drawBitmap(picture, from, whole, photo)
  }

  private val dotted get() = now.mic || now.camera

  /** As on Android: with both in use, the camera's dot. */
  private fun dot(canvas: Canvas, cx: Float, mid: Float) {
    if (!dotted) return
    fill.color = soft(if (now.camera) Color.rgb(48, 209, 88) else Color.rgb(255, 159, 10), island.rest)
    canvas.drawCircle(if (island.empty) cx + 23 else cx - 17.5f, mid, 2.9f, fill)
  }

  private fun soft(ink: Int, part: Float) = Color.argb((255 * part(part)).toInt(), Color.red(ink), Color.green(ink), Color.blue(ink))

  /** The line words of [size] stand on to be in the middle. */
  private fun foot(mid: Float, size: Float) = mid + (0.927734f - 0.244141f) * size / 2

  private fun put(canvas: Canvas, text: String, x: Float, y: Float, size: Float, pen: Paint, colour: Int, align: Paint.Align = Paint.Align.LEFT) {
    pen.textSize = size
    pen.textAlign = align
    pen.color = colour
    canvas.drawText(text, x, y, pen)
  }

  private fun speed(canvas: Canvas, x: Float, mid: Float, ink: Int, part: Float) {
    if (part <= 0.004f) return
    put(canvas, now.speed, x + SPEED / 2, mid - 0.1f, 9.8f, figures, soft(ink, part), Paint.Align.CENTER)
    put(canvas, now.unit, x + SPEED / 2, mid + 7, 7.1f, words, soft(ink, part), Paint.Align.CENTER)
  }

  /** From white (0) to black (1). */
  private fun tone(part: Float): Int {
    val k = part(part)
    if (k == 0f || k == 1f) return if (k == 0f) Color.WHITE else DARK
    return Color.rgb(between(255f, Color.red(DARK).toFloat(), k).toInt(), between(255f, Color.green(DARK).toFloat(), k).toInt(), between(255f, Color.blue(DARK).toFloat(), k).toInt())
  }

  /** The other one of black and white: what is written on a solid shape of the words' ink. */
  private fun on() = tone(1 - black.x)

  /** Everything beside the pill. True while something of it is on its way from one place to another. */
  private fun words(canvas: Canvas, wide: Float, mid: Float, cx: Float, u: Float, ink: Int): Boolean {
    val al = if (upright) island.rest else 1f
    val pill = if (upright) island.wide else PILL
    val round = if (upright) island.beside else 0f
    val edge = pill / 2
    // As small or large as the person wants it: all lengths here are before that, only the edges and the pill stay.
    val k = look.size
    val margin = SIDE / k
    val hasSpeed = look.speed && now.speed.isNotEmpty()
    // Without a pill the dot for the microphone or the camera stands free, and the signal keeps clear of it.
    val spot = if (upright && dotted) 12 * (1 - island.shown) else 0f

    words.textSize = TIME
    val clock = words.measureText(now.time)
    val kind = if (now.wifi > 0) WIFI else if (now.mobile.isEmpty()) 0f else {
      words.textSize = MOBILE
      words.measureText(now.mobile)
    }
    val number = if (look.percent != "out") 0f else {
      words.textSize = MOBILE
      words.measureText("${now.battery}%") + BESIDE
    }
    var least = SIGNAL + batteryWide + kind
    var count = if (kind > 0) 3 else 2
    val soon = (if (upright) island.wideSoon else PILL) / 2
    val roomRight = (wide - END - (cx + soon + 5 + spot)) / k
    val roomNumber = if (upright && island.besideSoon) roomRight - 34 / k else roomRight
    // The Bluetooth device, while one is connected: a wide pill takes its room before all others'.
    val told = look.bluetooth && now.device > -2
    if (told) {
      nearLevel = now.device
      val wide = RUNE_WIDE + if (now.device < 0) 0f else CELL_OFF + CELL_WIDE
      if (near.x < 0.01f) nearWide.put(wide) else nearWide.go(wide)
    }
    near.go(if (told && (roomNumber - 4 * count) / (least + nearWide.goal) >= 0.74f) 1f else 0f)
    if (near.goal == 1f) {
      least += nearWide.goal
      count++
    }
    // It goes only where a wide pill or the round one takes its room; sizes the person chose make all of them a little smaller.
    numbered.go(if (number > 0 && (roomNumber - 4 * (count - 1)) / (least + number) >= 0.74f) 1f else 0f)
    val signs = least + batteryWide * (look.battery - 1) + number * numbered.goal
    val first = !sideKnown
    // Where the speed goes: beside the signal; beside the time only while that side is full. Once there it waits for a little
    // more than just enough, or it would go to and fro.
    var moves = false
    val left = !hasSpeed || (upright && island.besideSoon) || (roomRight - 4 * count) / (signs + SPEED) < if (side.goal == 1f) 0.86f else 0.9f
    val goal = if (left) 0f else 1f
    if (!sideKnown) {
      side.put(goal)
      numbered.put(numbered.goal)
      near.put(near.goal)
      sideKnown = true
    } else side.go(goal)
    val go = part(side.x)
    var on = false
    usefulFrom = 0f
    usefulEnd = 0f

    if (al > 0.004f) {
      canvas.save()
      canvas.scale(k, k, 0f, mid)
      var x = margin
      put(canvas, now.time, x, foot(mid, TIME), TIME, words, soft(ink, al))
      x += clock
      if (hasSpeed && go < 1) {
        speed(canvas, x + 5.5f, mid, ink, al * part(1 - go * 2))
        x += (5.5f + SPEED) * (1 - go)
      }
      val end = (cx - edge - 4.2f) / k
      val q = part(come.x)
      iconsWide = 0f
      val iconsAt = x + 5.5f
      if (look.apps == "capsule") {
        moves = capsule(canvas, x + 5.5f, end, mid, u * k, ink, al)
      } else if (look.apps == "stacked") {
        if (q < 1) stack(canvas, gone, x + 5.5f, end, mid, u * k, al * (1 - q))
        stack(canvas, apps, x + 5.5f, end, mid, u * k, al * q)
      } else if (look.apps == "count" && many > 0) count(canvas, x + 5.5f, end, mid, ink, if (gone.isEmpty()) al * q else al)
      iconsFrom = iconsAt * k * u
      iconsEnd = iconsFrom + iconsWide * k * u
      // What is useful takes what all the others leave: on the right with them, else between the icons and the pill.
      val fast = if (goal == 1f) SPEED else 0f
      on = chooses(
        roomNumber - 4 * (if (fast > 0) count + 1 else count), signs + fast,
        (cx - soon - 4.2f) / k - (iconsAt + iconsWide) - (if (iconsWide > 0) 8 else 6), first,
      )
      val shown = stands
      if (shown != null && !shown.right && there.x > 0.004f) {
        val free = iconsAt + if (look.apps == "capsule") capsuleWide.x * part(capsule.x) else iconsWide
        val at = free + max(0f, (end - free - toldWide.x) / 2)
        sign(canvas, shown, at, mid, ink, al * part(there.x))
        usefulFrom = at * k * u
        usefulEnd = (at + toldWide.x) * k * u
      }
      canvas.restore()
      val to = wide - END
      canvas.save()
      canvas.scale(k, k, to, mid)
      right(canvas, to - (to - (cx + edge + 5 + spot + 34 * round)) / k, to, mid, ink, al, if (hasSpeed) go else 0f, kind, number)
      canvas.restore()
      if (stands?.right == true && there.goal == 1f) {
        usefulFrom = (to - (to - toldAt) * k) * u
        usefulEnd = (to - (to - toldTo) * k) * u
      }
    }
    return moves || on || side.x != side.goal || numbered.x != numbered.goal || near.x != near.goal || nearWide.x != nearWide.goal
  }

  private fun wideOf(what: Useful, said: String): Float {
    words.textSize = MOBILE
    return signWide(what) + if (said.isEmpty()) 0f else SIGN_OFF + words.measureText(said)
  }

  private fun signWide(what: Useful) = if (what.icon != null) APP + APP_OVER else RoomSigns.of(what.sign).wide * SIGN / 512

  /**
   * The most important thing that has room, with as many of its words as have it. The others on the right, [others] wide with
   * [room] for them, may get a little smaller for it; [left]: the room before the pill. What stands there already keeps its
   * place for a little less than it needed to come. True while something is on its way.
   */
  private fun chooses(room: Float, others: Float, left: Float, first: Boolean): Boolean {
    var next: Told? = null
    search@ for (what in useful) for (said in what.words) {
      val wide = wideOf(what, said)
      for (right in SIDES) {
        val one = Told(what, said, right)
        val now = stands.let { it != null && it.what.kind == what.kind && it.right == right && it.words.length == said.length }
        if (if (right) room / (others + wide) >= (if (now) 0.8f else 0.85f) else left >= wide - (if (now) 3 else 0)) {
          next = one
          break@search
        }
      }
    }
    val was = stands
    // The same thing in the same place: only its words are others now.
    if (next != null && was != null && next.what.kind == was.what.kind && next.right == was.right) {
      stands = next
      toldWide.go(wideOf(next.what, next.words))
      there.go(1f)
      taken.go(if (next.right) 1f else 0f)
    } else if (next != was || there.goal == 0f) {
      // What was there goes first.
      if (was == null || there.x < 0.03f || first) {
        stands = next
        there.put(0f)
        if (next != null) {
          val wide = wideOf(next.what, next.words)
          if (taken.x < 0.01f || !next.right) toldWide.put(wide) else toldWide.go(wide)
          there.go(1f)
        }
      } else there.go(0f)
      taken.go(if (next?.right == true) 1f else 0f)
    }
    if (first) listOf(taken, toldWide, there).forEach { it.put(it.goal) }
    return there.x != there.goal || taken.x != taken.goal || toldWide.x != toldWide.goal || stands != next
  }

  /** The sign in its own colour, a little deeper on a light page, and its words like the bar's others. */
  private fun sign(canvas: Canvas, one: Told, x: Float, mid: Float, ink: Int, al: Float) {
    if (al <= 0.004f) return
    val app = one.what.icon
    if (app != null) ringing(canvas, app, x, mid, al)
    else {
      val sign = RoomSigns.of(one.what.sign)
      val k = SIGN / 512
      val own = one.what.colour
      fill.color = soft(if (own == 0) ink else deeper(own), al)
      canvas.save()
      canvas.translate(x - sign.from * k, mid - SIGN / 2)
      canvas.scale(k, k)
      canvas.drawPath(sign.path, fill)
      canvas.restore()
    }
    if (one.words.isNotEmpty()) put(canvas, one.words, x + signWide(one.what) + SIGN_OFF, foot(mid, MOBILE), MOBILE, words, soft(ink, al))
  }

  /** The app whose alarm is next: its icon, and on the corner of it a small orange clock with a clear rim. */
  private fun ringing(canvas: Canvas, app: Pic, x: Float, mid: Float, al: Float) {
    val cx = x + APP + APP_OVER - DIAL
    val cy = mid + APP / 2 + APP_OVER - DIAL
    canvas.save()
    path.reset()
    path.addCircle(cx, cy, DIAL + 1.25f, Path.Direction.CW)
    if (Build.VERSION.SDK_INT >= 26) canvas.clipOutPath(path) else @Suppress("DEPRECATION") canvas.clipPath(path, Region.Op.DIFFERENCE)
    app.draw(canvas, icon, x, mid - APP / 2, APP, APP * 0.24f, barUnit(bar, density), al)
    canvas.restore()
    fill.color = soft(CLOCK, al)
    canvas.drawCircle(cx, cy, DIAL, fill)
    // The hands, of two bars: three o'clock.
    fill.color = soft(Color.WHITE, al)
    canvas.drawRoundRect(cx - 0.5f, cy - 2.4f, cx + 0.5f, cy + 0.7f, 0.5f, 0.5f, fill)
    canvas.drawRoundRect(cx - 0.5f, cy - 0.3f, cx + 2f, cy + 0.7f, 0.5f, 0.5f, fill)
  }

  private fun deeper(colour: Int): Int {
    val k = 0.3f * part(black.x)
    return Color.rgb((Color.red(colour) * (1 - k)).toInt(), (Color.green(colour) * (1 - k)).toInt(), (Color.blue(colour) * (1 - k)).toInt())
  }

  private fun manyWords() = if (many > 99) "99+" else many.toString()

  private fun countWide(): Float {
    figures.textSize = COUNT
    return max(15f, figures.measureText(manyWords()) + 8.6f)
  }

  /** Only how many notifications there are, in a small solid shape. */
  private fun count(canvas: Canvas, x: Float, end: Float, mid: Float, ink: Int, part: Float) {
    val wide = countWide()
    if (x + wide > end + 0.2f || part <= 0.004f) return
    iconsWide = wide
    fill.color = soft(ink, part)
    canvas.drawRoundRect(x, mid - 7.5f, x + wide, mid + 7.5f, 7.5f, 7.5f, fill)
    put(canvas, manyWords(), x + wide / 2, foot(mid, COUNT), COUNT, figures, soft(on(), part), Paint.Align.CENTER)
  }

  /** [n] whole icons side by side, and the number of those that do not fit. */
  private fun capsuleWide(n: Int, more: Int): Float {
    val icons = 2 * PAD + ICON * n + BETWEEN * (n - 1)
    if (more == 0) return icons
    figures.textSize = COUNT
    return icons + BETWEEN + figures.measureText("+$more") + 1
  }

  /**
   * The apps with a notification: every icon whole, side by side in one capsule of clear glass, the newest first. Where
   * not all of them fit, the last place says how many more there are. True while something in it is on its way.
   */
  private fun capsule(canvas: Canvas, x: Float, end: Float, mid: Float, u: Float, ink: Int, al: Float): Boolean {
    val room = end - x + 0.2f
    var n = apps.size
    while (n > 1 && capsuleWide(n, apps.size - n) > room) n--
    // One app, and no room for the number of the others: the icon alone; no room for that either: nothing.
    if (n > 0 && capsuleWide(n, 0) > room) n = 0
    val more = if (n > 0 && capsuleWide(n, apps.size - n) <= room) apps.size - n else 0

    val shown = apps.take(n)
    for (tile in tiles) {
      val place = shown.indexOf(tile.pic)
      if (place >= 0) tile.at.go(place.toFloat()) else if (tile.pic in apps) tile.at.go(n.toFloat())
      tile.come.go(if (place >= 0) 1f else 0f)
    }
    shown.forEachIndexed { i, pic -> if (tiles.none { it.pic == pic }) tiles.add(Tile(pic, i.toFloat(), if (tilesKnown) 0f else 1f).apply { come.go(1f) }) }
    tiles.removeAll { it.come.goal == 0f && it.come.x < 0.01f }
    capsule.go(if (n > 0) 1f else 0f)
    if (n > 0) capsuleWide.go(capsuleWide(n, more))
    iconsWide = if (n > 0) capsuleWide.goal else 0f
    // The first icon after none: the capsule is as wide as it needs to be at once, and only comes in.
    if (!tilesKnown) capsule.put(capsule.goal)
    if (!tilesKnown || capsule.x < 0.01f) capsuleWide.put(capsuleWide.goal)
    tilesKnown = true

    val there = al * part(capsule.x)
    val wide = capsuleWide.x
    if (there > 0.004f && wide > 0f) {
      val half = CAPSULE / 2
      canvas.save()
      // It grows a little as it comes, from the side of the time.
      val grown = 0.86f + 0.14f * part(capsule.x)
      canvas.scale(grown, grown, x, mid)
      fill.color = soft(ink, (0.17f - 0.07f * black.x) * there)
      canvas.drawRoundRect(x, mid - half, x + wide, mid + half, half, half, fill)
      path.reset()
      path.addRoundRect(x, mid - half, x + wide, mid + half, half, half, Path.Direction.CW)
      canvas.save()
      canvas.clipPath(path)
      for (tile in tiles) {
        val size = ICON * (0.5f + 0.5f * tile.come.x)
        val left = x + PAD + tile.at.x * (ICON + BETWEEN) + (ICON - size) / 2
        tile.pic.draw(canvas, icon, left, mid - size / 2, size, size * 0.28f, u, there * part(tile.come.x))
      }
      if (more > 0) put(canvas, "+$more", x + PAD + n * (ICON + BETWEEN), foot(mid, COUNT), COUNT, figures, soft(ink, there))
      canvas.restore()
      line.strokeWidth = 0.7f
      line.color = soft(ink, (0.34f - 0.18f * black.x) * there)
      canvas.drawRoundRect(x + 0.35f, mid - half + 0.35f, x + wide - 0.35f, mid + half - 0.35f, half, half, line)
      canvas.restore()
    }
    return capsule.x != capsule.goal || capsuleWide.x != capsuleWide.goal || tiles.any { it.at.x != it.at.goal || it.come.x != it.come.goal }
  }

  /** The apps with a notification, one behind the other, the newest in front. Each has a clear rim, so that all are told apart. */
  private fun stack(canvas: Canvas, icons: List<Pic>, x: Float, end: Float, mid: Float, u: Float, part: Float) {
    val room = end - x - BEHIND
    if (icons.isEmpty() || room < -0.2f || part <= 0.004f) return
    val n = min(min(icons.size, STACKED), floor((room + 0.2f) / 8.6f).toInt() + 1)
    val step = if (n > 1) min(9.4f, room / (n - 1)) else 0f
    if (part > 0.5f) iconsWide = BEHIND + step * (n - 1)
    val y = mid - BEHIND / 2
    for (i in n - 1 downTo 0) {
      canvas.save()
      if (i > 0) {
        val over = x + (i - 1) * step - 1.2f
        path.reset()
        path.addRoundRect(over, y - 1.2f, over + BEHIND + 2.4f, y + BEHIND + 1.2f, 5.4f, 5.4f, Path.Direction.CW)
        if (Build.VERSION.SDK_INT >= 26) canvas.clipOutPath(path) else @Suppress("DEPRECATION") canvas.clipPath(path, Region.Op.DIFFERENCE)
      }
      icons[i].draw(canvas, icon, x + i * step, y, BEHIND, BEHIND * 0.28f, u, part)
      canvas.restore()
    }
  }

  /** (The speed, the Bluetooth device,) the signal, Wi-Fi or 4G, (the number) and the battery, spread over all the room there is. */
  private fun right(canvas: Canvas, from: Float, to: Float, mid: Float, ink: Int, al: Float, go: Float, kind: Float, number: Float) {
    val by = part(near.x)
    val free = part(taken.x)
    val n = (if (kind > 0) 2 else 1) + go + by + free
    val more = number * part(numbered.x)
    val size = cell.x
    val all = SIGNAL + kind + batteryWide * size + more + SPEED * go + nearWide.x * by + toldWide.x * free
    val gap = min(12f, (to - from - all) / n)
    canvas.save()
    // Hardly any room (the round one is there): all of them a little smaller rather than one against the other.
    var end = to
    var between = gap
    var small = 1f
    if (gap < 4f) {
      val k = ((to - from - 4 * n) / all).coerceIn(0.7f, 1f)
      small = k
      canvas.scale(k, k, to, mid)
      between = min(12f, ((to - from) / k - all) / n)
    }
    end -= batteryWide * size
    canvas.save()
    canvas.scale(size, size, end, mid)
    battery(canvas, end, mid, ink, al)
    canvas.restore()
    if (more > 0) {
      // There once its place is.
      put(canvas, "${now.battery}%", end - BESIDE, foot(mid, MOBILE), MOBILE, words, soft(ink, al * part(numbered.x * 2 - 1)), Paint.Align.RIGHT)
      end -= more
    }
    if (kind > 0) {
      end -= between + kind
      if (now.wifi > 0) wifi(canvas, end + WIFI / 2, mid, ink, al)
      else put(canvas, now.mobile, end, foot(mid, MOBILE), MOBILE, words, soft(ink, al))
    }
    end -= between + SIGNAL
    signal(canvas, end, mid, ink, al)
    if (by > 0) {
      end -= (between + nearWide.x) * by
      device(canvas, end, mid, ink, al * part(by * 2 - 1))
    }
    if (go > 0) speed(canvas, end - (between + SPEED) * go - SPEED * (1 - go) / 2, mid, ink, al * part(go * 2 - 1))
    val shown = stands
    if (shown?.right == true && free > 0) {
      val x = end - (between + SPEED) * go - (between + toldWide.x) * free
      sign(canvas, shown, x, mid, ink, al * part(there.x) * part(free * 2 - 1))
      toldAt = to - (to - x) * small
      toldTo = toldAt + toldWide.x * small
    }
    canvas.restore()
  }

  /** The sign for Bluetooth, and beside it the device's own small battery, standing: solid as far as it is full, red when it is low. */
  private fun device(canvas: Canvas, left: Float, mid: Float, ink: Int, al: Float) {
    if (al <= 0.004f) return
    fill.color = soft(ink, al)
    canvas.save()
    canvas.translate(left - 5 * RUNE_TALL / 24, mid - RUNE_TALL / 2)
    canvas.scale(RUNE_TALL / 24, RUNE_TALL / 24)
    canvas.drawPath(rune, fill)
    canvas.restore()
    if (nearLevel < 0) return
    val there = al * part((nearWide.x - RUNE_WIDE) / (CELL_OFF + CELL_WIDE) * 2 - 1)
    val x = left + RUNE_WIDE + CELL_OFF
    val top = mid - CELL_TALL / 2 + 0.7f
    val colour = if (nearLevel <= 20) Color.rgb(255, 59, 48) else ink
    fill.color = soft(colour, there * EMPTY)
    canvas.drawRoundRect(x, top, x + CELL_WIDE, top + CELL_TALL, 1.5f, 1.5f, fill)
    if (nearLevel >= 99) fill.color = soft(colour, there)
    canvas.drawRoundRect(x + 1.4f, top - 1.7f, x + 3.8f, top - 0.6f, 0.5f, 0.5f, fill)
    fill.color = soft(colour, there)
    canvas.save()
    // Never quite empty: a sliver says that it is low.
    canvas.clipRect(x, top + CELL_TALL * (1 - max(nearLevel, 12) / 100f), x + CELL_WIDE, top + CELL_TALL)
    canvas.drawRoundRect(x, top, x + CELL_WIDE, top + CELL_TALL, 1.5f, 1.5f, fill)
    canvas.restore()
  }
  private val rune = Path().apply {
    fillType = Path.FillType.EVEN_ODD
    for (part in RUNE) {
      part.forEachIndexed { i, (x, y) -> if (i == 0) moveTo(x, y) else lineTo(x, y) }
      close()
    }
  }

  private fun shape(points: List<Pair<Float, Float>>, x: Float, y: Float, size: Float) {
    path.reset()
    points.forEachIndexed { i, (px, py) -> if (i == 0) path.moveTo(x + px * size, y + py * size) else path.lineTo(x + px * size, y + py * size) }
    path.close()
  }

  private fun signal(canvas: Canvas, left: Float, mid: Float, ink: Int, al: Float) {
    if (now.airplane) {
      shape(PLANE, left + 0.4f, mid - 8.2f, 0.68f)
      fill.color = soft(ink, al)
      canvas.drawPath(path, fill)
      return
    }
    val two = now.second >= 0 && look.second
    val foot = if (two) mid + 2.4f else mid + 5.8f
    (if (two) LOW_BARS else BARS).forEachIndexed { i, tall ->
      val x = left + i * 4.7f
      fill.color = soft(ink, if (i < now.signal) al else al * FAINT)
      canvas.drawRoundRect(x, foot - tall, x + 3.2f, foot, 1f, 1f, fill)
      if (two) {
        fill.color = soft(ink, if (i < now.second) al else al * FAINT)
        canvas.drawRoundRect(x, mid + 3.8f, x + 3.2f, mid + 6.4f, 1f, 1f, fill)
      }
    }
  }

  private fun wifi(canvas: Canvas, cx: Float, mid: Float, ink: Int, al: Float) {
    val foot = mid + 6.2f
    line.strokeWidth = 2.5f
    for (i in 0..1) {
      val r = if (i == 0) 6.4f else 10.3f
      line.color = soft(ink, if (now.wifi >= i + 2) al else al * FAINT)
      box.set(cx - r, foot - r, cx + r, foot + r)
      canvas.drawArc(box, 225f, 90f, false, line)
    }
    fill.color = soft(ink, al)
    box.set(cx - 3.8f, foot - 3.8f, cx + 3.8f, foot + 3.8f)
    canvas.drawArc(box, 225f, 90f, true, fill)
  }

  /** With its nub, before its size ([cell]); a little longer with the number in it. */
  private val batteryWide get() = if (look.percent == "in") BATTERY + INSIDE else BATTERY

  /** iOS 27's battery: one solid shape without an outline. The empty part is the rest of the same shape, see-through. */
  private fun battery(canvas: Canvas, left: Float, mid: Float, ink: Int, al: Float) {
    val wide = batteryWide - 2.6f
    val tall = 12.6f
    val top = mid - tall / 2
    val colour = when {
      now.saver -> Color.rgb(255, 204, 0)
      now.charging -> Color.rgb(52, 199, 89)
      now.battery <= 20 -> Color.rgb(255, 59, 48)
      else -> ink
    }
    // The nub, a gap away: solid only when the battery is full.
    fill.color = soft(if (now.battery >= 99) colour else ink, if (now.battery >= 99) al else al * EMPTY)
    box.set(left + wide - 0.4f, mid - 2.2f, left + wide + 2.6f, mid + 2.2f)
    canvas.save()
    canvas.clipRect(left + wide + 1.1f, top, left + wide + 3, top + tall)
    canvas.drawOval(box, fill)
    canvas.restore()

    // With the number in it, the empty part is as light or dark as the solid one, near enough: the number lies on both, whole
    // and in one colour. Cut in two colours where the solid part ended, it could not be read (the owner's picture at 34%).
    val inside = look.percent == "in"
    val empty = if (!inside) EMPTY else if (colour == ink) INKED else between(INKED, PALE, black.x)
    fill.color = soft(ink, al * empty)
    canvas.drawRoundRect(left, top, left + wide, top + tall, 4.1f, 4.1f, fill)
    // Never quite empty: a sliver says the battery is low, nothing at all says nothing.
    val level = left + wide * max(now.battery, 7) / 100f
    canvas.save()
    canvas.clipRect(left, top, level, top + tall)
    fill.color = soft(colour, al)
    canvas.drawRoundRect(left, top, left + wide, top + tall, 4.1f, 4.1f, fill)
    canvas.restore()
    if (inside) return number(canvas, left, left + wide, mid, if (colour == ink) on() else DARK, al)
    if (!now.charging) return
    // The bolt, cut out of the solid part and drawn in the words' colour over the empty one.
    shape(BOLT, left + wide / 2, mid, 0.74f)
    fill.color = soft(ink, al)
    canvas.drawPath(path, fill)
    canvas.save()
    canvas.clipRect(left, top, level, top + tall)
    fill.color = soft(if (now.saver) Color.rgb(27, 27, 31) else Color.WHITE, al)
    canvas.drawPath(path, fill)
    canvas.restore()
  }

  /** The number in the battery, and a small bolt after it while it charges, in one [colour]. */
  private fun number(canvas: Canvas, left: Float, right: Float, mid: Float, colour: Int, al: Float) {
    val text = now.battery.toString()
    var size = INNER
    figures.textSize = size
    val bolt = if (now.charging) 5.8f else 0f
    // Three figures and a bolt are a little smaller than two alone.
    val k = min(1f, (right - left - 3.6f) / (figures.measureText(text) + bolt))
    size *= k
    figures.textSize = size
    val long = figures.measureText(text)
    val x = left + (right - left - long - bolt * k) / 2
    put(canvas, text, x, foot(mid, size), size, figures, soft(colour, al))
    if (bolt > 0) {
      shape(BOLT, x + long + 3.5f * k, mid, 0.5f * k)
      fill.color = soft(colour, al)
      canvas.drawPath(path, fill)
    }
  }

  private companion object {
    /** From the left edge to the time. */
    const val SIDE = 16f
    /**
     * From the battery to the right edge. Where Android's own bar is hidden (the launcher's screens, films), Android puts
     * a small blue light over everything while an app uses the location: it is just beside the battery then, not on it.
     */
    const val END = 25.5f
    const val PILL = 108f
    const val TIME = 16.5f
    const val SPEED = 19.5f
    /** The apps' icons, the room between two of them and beside them, and how tall their capsule is. */
    const val ICON = 13f
    const val BETWEEN = 2.4f
    const val PAD = 4f
    const val CAPSULE = 21f
    /** Beside the time and the speed there is never room for more of them. */
    const val MOST = 4
    /** One behind the other: how large each is, and as many as are told apart at a glance. */
    const val BEHIND = 15f
    const val STACKED = 6
    const val SIGNAL = 17.3f
    const val WIFI = 16.4f
    const val MOBILE = 12.5f
    const val BATTERY = 27.1f
    /** How much longer the battery is with its number inside, how large that is, and how far it stands from the battery outside. */
    const val INSIDE = 2.5f
    const val INNER = 10.8f
    const val BESIDE = 3.4f
    /** The sign for Bluetooth, and the small battery beside it. */
    const val RUNE_WIDE = 7.9f
    const val RUNE_TALL = 14.6f
    const val CELL_OFF = 2.4f
    const val CELL_WIDE = 5.2f
    const val CELL_TALL = 10.6f
    /** The free room's sign, how far its words stand from it, and where it is looked for a place first. */
    const val SIGN = 15f
    const val SIGN_OFF = 2.8f
    /** An app's icon in place of the sign, and how far the small clock on its corner stands out; that clock, from its middle. */
    const val APP = 16f
    const val APP_OVER = 2.1f
    const val DIAL = 3.9f
    val CLOCK = Color.rgb(240, 138, 0)
    val SIDES = booleanArrayOf(true, false)
    /** The number of notifications. */
    const val COUNT = 10.5f
    val DARK = Color.rgb(11, 13, 16)
    const val FAINT = 0.32f
    const val EMPTY = 0.38f
    /** The same with a number on it: under a dark one on a dark page, and under a dark one on a light page. */
    const val INKED = 0.62f
    const val PALE = 0.2f
    const val MIX_MS = 180L
    val BARS = floatArrayOf(4.4f, 6.6f, 9f, 11.6f)
    /** Lower, with the other SIM's dots under them. */
    val LOW_BARS = floatArrayOf(3.2f, 5f, 6.8f, 8.7f)
    val BOLT = listOf(1.8f to -7f, -4f to 0.9f, -0.6f to 0.9f, -1.8f to 7f, 4f to -0.9f, 0.6f to -0.9f)
    /** On a 24 by 24 grid: the sign for Bluetooth with its two holes. */
    val RUNE = listOf(
      listOf(
        17.71f to 7.71f, 12f to 2f, 11f to 2f, 11f to 9.59f, 6.41f to 5f, 5f to 6.41f, 10.59f to 12f, 5f to 17.59f, 6.41f to 19f,
        11f to 14.41f, 11f to 22f, 12f to 22f, 17.71f to 16.29f, 13.41f to 12f,
      ),
      listOf(13f to 5.83f, 14.88f to 7.71f, 13f to 9.59f),
      listOf(14.88f to 16.29f, 13f to 18.17f, 13f to 14.41f),
    )
    /** On a 24 by 24 grid. */
    val PLANE = listOf(
      21f to 16f, 21f to 14f, 13f to 9f, 13f to 3.5f, 12.4f to 2.3f, 11.5f to 2f, 10.6f to 2.3f, 10f to 3.5f, 10f to 9f, 2f to 14f,
      2f to 16f, 10f to 13.5f, 10f to 19f, 8f to 20.5f, 8f to 22f, 11.5f to 21f, 15f to 22f, 15f to 20.5f, 13f to 19f, 13f to 13.5f,
    )
  }
}
