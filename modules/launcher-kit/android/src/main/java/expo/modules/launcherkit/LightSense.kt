package expo.modules.launcherkit

import kotlin.math.abs
import kotlin.math.ln

/**
 * What the light around the phone asks of the screen. Nothing of Android in here: it is given readings and the time,
 * and says how bright the screen is to be, as a place on the brightness bar from 0 to 1.
 */
class LightSense(kept: String?) {
  /** What the person added or took away, in the dark, in a room, in the day and in the sun. */
  private val own = FloatArray(PLACES.size).also { all ->
    kept?.split(',')?.map { it.toFloatOrNull() ?: 0f }?.takeIf { it.size == all.size }?.forEachIndexed { i, v -> all[i] = v.coerceIn(-MOST, MOST) }
  }

  /** The last reading, and the readings evened out; both on a scale on which twice as bright is a step of the same size everywhere. */
  private var last = Float.NaN
  private var even = Float.NaN
  private var evenAt = 0L
  /** The light the screen is set for. */
  private var set = Float.NaN
  /** Since when it has been brighter (1) or darker (-1) than that, and since when by far (0: it is not). */
  private var side = 0
  private var since = 0L
  private var farSince = 0L
  /** Of what was read since half of that time: the reading nearest to [set]. */
  private var mild = Float.NaN
  /** When the screen came on. */
  private var onAt = 0L
  private var fresh = true
  /** The change that was last taken was a great one: the screen follows at once, else so slowly that it is not seen. */
  var great = true
    private set

  /**
   * The screen has just come on. What it was set for still holds: the phone comes out of a pocket or from under a hand, and the
   * first readings are as dark as that.
   */
  fun begin() {
    last = Float.NaN
    even = Float.NaN
    fresh = true
    quiet()
  }

  private fun quiet() {
    side = 0
    farSince = 0L
    mild = Float.NaN
  }

  fun read(lux: Float, now: Long) {
    if (lux.isNaN() || lux < 0) return
    step(now)
    last = ln(1f + lux)
    if (even.isNaN()) {
      even = last
      evenAt = now
      since = now
      if (fresh) onAt = now
      fresh = false
    }
  }

  private fun step(now: Long) {
    if (even.isNaN()) return
    val part = ((now - evenAt) / EVEN_MS).coerceIn(0f, 1f)
    even += (last - even) * part
    evenAt = now
  }

  /**
   * Whether the light has changed for good. `true`: the screen is to go to `bar()`. The same room gives very different readings: a
   * hand, a shadow, the way the phone is held, and under some screens the screen's own page. So nothing moves until there is three to
   * four times the light, or a quarter of it, and that stays.
   */
  fun settle(now: Long): Boolean {
    if (even.isNaN()) return false
    step(now)
    if (set.isNaN()) {
      if (now - since < FIRST_MS) return false
      return take(even, true)
    }
    val off = even - set
    val to = if (off > BRIGHTER) 1 else if (off < -DARKER) -1 else 0
    if (to == 0) {
      quiet()
      return false
    }
    if (to != side) {
      quiet()
      side = to
      since = now
    }
    if (abs(off) > FAR) { if (farSince == 0L) farSince = now } else farSince = 0L
    val young = now - onAt < YOUNG_MS
    val sun = to > 0 && even >= SUN_SOON
    // Out into the sun or from the dark into a lit room: soon. Into the dark: later, as a hand over the sensor is dark too.
    val soon = if (sun) 300L else if (to > 0) (if (young) 400L else 800L) else if (young) 2500L else 4000L
    val slow = if (to > 0) (if (young) 2000L else 5000L) else if (young) 5000L else 10_000L
    val far = farSince > 0L
    val from = if (far) farSince else since
    val wait = if (far) soon else slow
    if (now - from >= wait / 2) mild = if (mild.isNaN()) even else if (to > 0) minOf(mild, even) else maxOf(mild, even)
    if (now - from < wait) return false
    return take(if (mild.isNaN()) even else mild, far)
  }

  private fun take(light: Float, far: Boolean): Boolean {
    set = light
    great = far
    quiet()
    return true
  }

  /** Still to be asked again shortly: no further reading comes while the light stays the same. */
  val waits get() = !even.isNaN() && (set.isNaN() || side != 0 || abs(last - even) > 0.05f)

  /** Direct sun, where the phone's own automatic can go above the top of the bar. */
  val sunny get() = !set.isNaN() && set >= SUN

  private val light get() = if (!set.isNaN()) set else even
  fun bar(): Float = barAt(light)

  private fun barAt(at: Float): Float {
    if (at.isNaN()) return 0.5f
    var extra = 0f
    weights(at).forEachIndexed { i, w -> extra += w * own[i] }
    return (between(at) + extra).coerceIn(LEAST, 1f)
  }

  /** The person moved the bar: right for this light from now on, and less so the more another light differs from it. */
  fun chosen(bar: Float): String {
    // Their hand may shade the sensor just now: only a quite different light is a new one.
    if (!set.isNaN() && !even.isNaN() && (even - set > BRIGHTER || set - even > DARKER)) set = even
    quiet()
    if (light.isNaN()) return kept()
    val w = weights(light)
    var all = 0f
    w.forEach { all += it * it }
    var now = 0f
    w.forEachIndexed { i, x -> now += x * own[i] }
    val missing = bar.coerceIn(0f, 1f) - between(light) - now
    w.forEachIndexed { i, x -> own[i] = (own[i] + missing * x / all).coerceIn(-MOST, MOST) }
    return kept()
  }

  fun kept() = own.joinToString(",")

  private fun between(at: Float): Float {
    val next = CURVE.indexOfFirst { it.first >= at }
    if (next < 0) return CURVE.last().second
    if (next == 0) return CURVE[0].second
    val (a, from) = CURVE[next - 1]
    val (b, to) = CURVE[next]
    return from + (to - from) * (at - a) / (b - a)
  }

  private fun weights(at: Float): FloatArray {
    val w = FloatArray(PLACES.size)
    val next = PLACES.indexOfFirst { it >= at }
    if (next < 0) w[w.size - 1] = 1f
    else if (next == 0) w[0] = 1f
    else {
      val part = (at - PLACES[next - 1]) / (PLACES[next] - PLACES[next - 1])
      w[next] = part
      w[next - 1] = 1f - part
    }
    return w
  }

  companion object {
    /** What was added under the darker nights of before, where these are now lighter by so much: nothing is added twice. */
    fun moved(kept: String?): String? {
      val all = kept?.split(',')?.map { it.toFloatOrNull() ?: 0f }?.takeIf { it.size == PLACES.size } ?: return kept
      return all.mapIndexed { i, v -> if (v > 0f) (v - LIGHTER[i]).coerceAtLeast(0f) else v }.joinToString(",")
    }
    private val LIGHTER = floatArrayOf(0.08f, 0.02f, 0f, 0f)

    private fun scale(lux: Int) = ln(1f + lux)
    /** Light in lux, and the place on the bar: night, a dark room, a lamp, a lit room, an office, by the window, shade, sun. */
    private val CURVE = listOf(0 to 0.18f, 2 to 0.25f, 10 to 0.34f, 50 to 0.43f, 150 to 0.52f, 400 to 0.61f, 1000 to 0.74f, 3000 to 0.88f, 8000 to 1f)
      .map { (lux, bar) -> scale(lux) to bar }
    private val PLACES = floatArrayOf(scale(1), scale(100), scale(1500), scale(10000))
    private val SUN = scale(8000)
    /** Never darker than this by itself, whatever was taken away: for less there is Extra dim. */
    private const val LEAST = 0.12f
    private const val MOST = 0.6f
    private const val EVEN_MS = 600f
    private const val FIRST_MS = 600L
    /** As long as the screen has only just come on, a change counts sooner. */
    private const val YOUNG_MS = 4000L
    /** So much more, or less, light than the screen is set for is a change: three and a half times as much, and less than a quarter. */
    private const val BRIGHTER = 1.25f
    private const val DARKER = 1.5f
    /** Eight times the light, or an eighth of it. */
    private const val FAR = 2.1f
    private val SUN_SOON = scale(5000)
  }
}
