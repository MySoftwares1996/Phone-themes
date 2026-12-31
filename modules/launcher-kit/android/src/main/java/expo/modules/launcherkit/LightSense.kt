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
  /** The light the screen is set for, and since when it has been brighter (1) or darker (-1) than that. */
  private var set = Float.NaN
  private var side = 0
  private var since = 0L

  /** The screen has just come on: the first readings count at once, wherever the phone was before. */
  fun begin() {
    last = Float.NaN
    even = Float.NaN
    set = Float.NaN
    side = 0
  }

  fun read(lux: Float, now: Long) {
    if (lux.isNaN() || lux < 0) return
    step(now)
    last = ln(1f + lux)
    if (even.isNaN()) {
      even = last
      evenAt = now
      since = now
    }
  }

  private fun step(now: Long) {
    if (even.isNaN()) return
    val part = ((now - evenAt) / EVEN_MS).coerceIn(0f, 1f)
    even += (last - even) * part
    evenAt = now
  }

  /** Whether the light has changed for good. `true`: the screen is to go to `bar()`. */
  fun settle(now: Long): Boolean {
    if (even.isNaN()) return false
    step(now)
    if (set.isNaN()) {
      if (now - since < FIRST_MS) return false
      return take()
    }
    val off = even - set
    val to = if (off > BRIGHTER) 1 else if (off < -DARKER) -1 else 0
    if (to != side) {
      side = to
      since = now
    }
    if (to == 0) return false
    // Out into the sun: at once. Into the dark: a little later, as a hand over the sensor is dark too.
    val far = abs(off) > FAR
    val wait = if (to > 0) (if (far) 200 else 700) else if (far) 1200 else 2200
    if (now - since < wait) return false
    return take()
  }

  private fun take(): Boolean {
    set = even
    side = 0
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
    private const val EVEN_MS = 350f
    private const val FIRST_MS = 250L
    /** So much more, or less, light than the screen is set for is a change: about half as much again, and a third less. */
    private const val BRIGHTER = 0.4f
    private const val DARKER = 0.45f
    /** Five times the light, or a fifth of it. */
    private const val FAR = 1.6f
  }
}
