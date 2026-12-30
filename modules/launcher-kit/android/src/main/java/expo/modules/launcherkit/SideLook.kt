package expo.modules.launcherkit

import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/**
 * ColorOS's side bar, found by how it looks: for a phone where its windows tell the service nothing (the owner's film of 30 Dec,
 * 11:13 pm: its handle stood at the edge and was not found). The handle is a short upright line near the edge of the screen; in the
 * bar, pulled out, the recorder is a red square with a white camera on it. Only numbers in here, so that it can be tried without a
 * phone: [px] is a picture of the whole screen, [wide] by [tall], with [per] pixels to a dp.
 */
internal class SideLook(private val px: IntArray, private val wide: Int, private val tall: Int, private val per: Float) {
  /** The middle of the handle, in dp, and at which edge it stands. */
  class Handle(val x: Float, val y: Float, val right: Boolean)

  private fun red(at: Int) = px[at] shr 16 and 255
  private fun green(at: Int) = px[at] shr 8 and 255
  private fun blue(at: Int) = px[at] and 255
  private fun light(x: Int, y: Int): Int = (y * wide + x).let { (red(it) + green(it) + blue(it)) / 3 }

  /**
   * Lighter than what is on both sides of it, or darker on a light page, and as long as a handle is; what is behind it may change
   * along it. The one that stands out most.
   */
  fun handle(): Handle? {
    var best: Handle? = null
    var most = STANDS_OUT - 1
    val differs = IntArray(tall)
    for (right in listOf(true, false)) for (off in (3 * per).toInt()..(8 * per).toInt()) {
      val x = if (right) wide - 1 - off else off
      val inner = if (right) x - (4.5f * per).toInt() else x + (4.5f * per).toInt()
      val outer = if (right) min(wide - 1, x + (3.5f * per).toInt()) else max(0, x - (3.5f * per).toInt())
      for (sign in intArrayOf(1, -1)) {
        for (y in 0 until tall) light(x, y).let { differs[y] = min(sign * (it - light(inner, y)), sign * (it - light(outer, y))) }
        var y = (30 * per).toInt()
        while (y < tall - 60 * per) {
          if (differs[y] < 4) {
            y++
            continue
          }
          var end = y
          var last = y
          var count = 0
          while (end < tall && end - last <= 4 * per) {
            if (differs[end] >= 4) {
              last = end
              count++
            }
            end++
          }
          val long = last - y + 1
          if (long >= 60 * per && long <= 100 * per && count >= long * 0.88f) {
            val middle = differs.copyOfRange(y, last + 1).also { it.sort() }[long / 2]
            if (middle > most) {
              most = middle
              best = Handle((x + 0.5f) / per, (y + last + 1) / 2f / per, right)
            }
          }
          y = end + 1
        }
      }
    }
    return best
  }

  private fun isRed(x: Float, y: Float): Boolean = at(x, y).let { it >= 0 && red(it) > 185 && green(it) < 115 && blue(it) < 115 }
  private fun isWhite(x: Float, y: Float): Boolean = at(x, y).let { it >= 0 && min(red(it), min(green(it), blue(it))) > 150 }
  private fun at(x: Float, y: Float): Int {
    val column = (x * per).toInt()
    val row = (y * per).toInt()
    return if (column in 0 until wide && row in 0 until tall) row * wide + column else -1
  }

  /**
   * The middle of the recorder's sign, in dp; null where there is none. Only in the half of the screen the bar comes from, and below
   * the pill's own card, which wears the same sign.
   */
  fun sign(right: Boolean): Pair<Float, Float>? {
    val across = wide / per
    val from = if (right) across / 2 else 26f
    val to = if (right) across - 26 else across / 2
    var y = if (right) 60f else 150f
    var sumX = 0f
    var sumY = 0f
    var found = 0
    while (y < tall / per - 26) {
      var x = from
      while (x < to) {
        if (isRed(x - 17, y) && isRed(x, y - 15) && isRed(x, y + 15) && isWhite(x - 10, y) && isWhite(x + 4, y) && matches(x, y) &&
          (found == 0 || abs(x - sumX / found) < 6 && abs(y - sumY / found) < 6)
        ) {
          sumX += x
          sumY += y
          found++
        }
        x += 1
      }
      y += 1
    }
    return if (found == 0) null else sumX / found to sumY / found
  }

  /** The red round the camera, the red point in its middle, and the white of its two parts. One place may be off, by a finger's mark on it. */
  private fun matches(x: Float, y: Float): Boolean =
    REDS.count { !isRed(x + it.first, y + it.second) } <= 1 && WHITES.count { !isWhite(x + it.first, y + it.second) } <= 1

  private companion object {
    const val STANDS_OUT = 10
    val REDS = listOf(-16f to -16f, 16f to -16f, -16f to 16f, 16f to 16f, 18f to 0f, -3f to 0f, 0f to -12f, 0f to 12f)
    val WHITES = listOf(-10f to -4f, -10f to 4f, -4f to -5f, -4f to 5f, 4f to -4f, 4f to 4f, 11f to -2f, 11f to 3f)
  }
}
