package expo.modules.launcherkit

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorSpace
import android.graphics.Paint
import android.graphics.Path
import android.os.Build
import android.util.Half
import android.util.LruCache
import androidx.annotation.RequiresApi
import java.nio.ShortBuffer
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt

/** One piece of a sign: filled, filled by turns ("e": what lies inside twice is a hole), or a line as thick as the pen. In dp of the view. */
internal class GlassPart(val path: Path, val pen: Float)

/**
 * A figure's or a word's shape as a field: how many dp each point lies inside of it, below zero outside. The glass takes its
 * edge, its light and its bending from that. Red is exact, green a little smoothed: it gives the direction of the edge.
 */
internal class GlassField(val map: Bitmap, val wide: Float, val high: Float, val dots: Int, val deep: Float) {
  companion object {
    /** So many dp are as much as the field can say; the shader has the same number. */
    const val REACH = 64f

    private val kept = object : LruCache<String, GlassField>(6) {}

    /** "f 0.2 0.2 10 0 0|M0 0L…": how, across and down, from where, the pen's width, and the outline (M L C Q Z, each with where it goes). */
    fun part(text: String): GlassPart? {
      val cut = text.indexOf('|')
      if (cut < 0) return null
      val head = text.substring(0, cut).split(' ')
      if (head.size < 6) return null
      val n = head.drop(1).map { it.toFloatOrNull() ?: return null }
      val path = Path()
      val at = FloatArray(6)
      var i = cut + 1
      while (i < text.length) {
        val op = text[i++]
        val many = when (op) { 'M', 'L' -> 2; 'Q' -> 4; 'C' -> 6; 'Z' -> 0; else -> return null }
        for (k in 0 until many) {
          while (i < text.length && text[i] == ' ') i++
          val from = i
          while (i < text.length && (text[i] in '0'..'9' || text[i] == '.' || text[i] == '-')) i++
          val v = text.substring(from, i).toFloatOrNull() ?: return null
          at[k] = if (k % 2 == 0) v * n[0] + n[2] else v * n[1] + n[3]
        }
        when (op) {
          'M' -> path.moveTo(at[0], at[1])
          'L' -> path.lineTo(at[0], at[1])
          'Q' -> path.quadTo(at[0], at[1], at[2], at[3])
          'C' -> path.cubicTo(at[0], at[1], at[2], at[3], at[4], at[5])
          else -> path.close()
        }
      }
      if (head[0] == "e") path.fillType = Path.FillType.EVEN_ODD
      return GlassPart(path, if (head[0] == "s") n[4] else 0f)
    }

    fun paint(part: GlassPart, colour: Int) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = colour
      style = if (part.pen > 0) Paint.Style.STROKE else Paint.Style.FILL
      strokeWidth = part.pen
      strokeCap = Paint.Cap.BUTT
      strokeJoin = Paint.Join.MITER
      strokeMiter = 20f
    }

    private fun name(parts: List<String>, wide: Float, high: Float, dots: Int) = "$wide $high $dots ${parts.joinToString("/")}"

    fun ready(parts: List<String>, wide: Float, high: Float, dots: Int): GlassField? = synchronized(kept) { kept.get(name(parts, wide, high, dots)) }

    /** Takes tens of milliseconds: not on the main thread. `pen`: how thick the strokes are, by which their corners are rounded a little. */
    @RequiresApi(Build.VERSION_CODES.O)
    fun make(parts: List<String>, wide: Float, high: Float, dots: Int, pen: Float): GlassField? {
      ready(parts, wide, high, dots)?.let { return it }
      val w = (wide * dots).roundToInt()
      val h = (high * dots).roundToInt()
      if (w < 2 || h < 2 || w.toLong() * h > 4_000_000) return null
      val drawn = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
      val canvas = Canvas(drawn)
      canvas.scale(dots.toFloat(), dots.toFloat())
      for (text in parts) {
        val part = part(text) ?: continue
        canvas.drawPath(part.path, paint(part, Color.WHITE))
      }
      val pixels = IntArray(w * h)
      drawn.getPixels(pixels, 0, w, 0, 0, w, h)
      drawn.recycle()
      var ink = FloatArray(w * h) { (pixels[it] ushr 24) / 255f }
      if (pen > 0) {
        // Corners a little round: blurred, and cut off again at the half.
        val k = max(1, (pen * 0.045f * dots).roundToInt())
        ink = smooth(smooth(ink, w, h, k), w, h, k)
        val hard = 1.5f * k + 1
        for (i in ink.indices) ink[i] = ((ink[i] - 0.5f) * hard + 0.5f).coerceIn(0f, 1f)
      }
      val out = FloatArray(w * h)
      val ins = FloatArray(w * h)
      for (i in ink.indices) {
        val a = ink[i]
        out[i] = if (a >= 0.999f) 0f else if (a <= 0.001f) FAR else max(0f, 0.5f - a).let { it * it }
        ins[i] = if (a >= 0.999f) FAR else if (a <= 0.001f) 0f else max(0f, a - 0.5f).let { it * it }
      }
      distances(out, w, h)
      distances(ins, w, h)
      var deep = 0f
      for (i in out.indices) {
        val d = (sqrt(min(ins[i], 1e8f)) - sqrt(min(out[i], 1e8f))) / dots
        out[i] = d
        if (d > deep) deep = d
      }
      val soft = smooth(smooth(out, w, h, dots), w, h, dots)
      val four = ShortArray(w * h * 4)
      val one = Half.toHalf(1f)
      for (i in out.indices) {
        four[i * 4] = Half.toHalf(0.5f + (out[i] / REACH).coerceIn(-0.5f, 0.5f))
        four[i * 4 + 1] = Half.toHalf(0.5f + (soft[i] / REACH).coerceIn(-0.5f, 0.5f))
        four[i * 4 + 3] = one
      }
      val map = Bitmap.createBitmap(w, h, Bitmap.Config.RGBA_F16, true, ColorSpace.get(ColorSpace.Named.EXTENDED_SRGB))
      map.copyPixelsFromBuffer(ShortBuffer.wrap(four))
      return GlassField(map, wide, high, dots, deep).also { synchronized(kept) { kept.put(name(parts, wide, high, dots), it) } }
    }

    private const val FAR = 1e10f

    /** Squares of the distances to the nearest point that is 0, exactly (Felzenszwalb and Huttenlocher). */
    private fun distances(g: FloatArray, w: Int, h: Int) {
      val n = max(w, h)
      val f = DoubleArray(n)
      val d = DoubleArray(n)
      val v = IntArray(n)
      val z = DoubleArray(n + 1)
      for (x in 0 until w) {
        for (y in 0 until h) f[y] = g[y * w + x].toDouble()
        row(f, h, d, v, z)
        for (y in 0 until h) g[y * w + x] = d[y].toFloat()
      }
      for (y in 0 until h) {
        for (x in 0 until w) f[x] = g[y * w + x].toDouble()
        row(f, w, d, v, z)
        for (x in 0 until w) g[y * w + x] = d[x].toFloat()
      }
    }

    private fun row(f: DoubleArray, n: Int, d: DoubleArray, v: IntArray, z: DoubleArray) {
      var k = 0
      v[0] = 0
      z[0] = -1e20
      z[1] = 1e20
      for (q in 1 until n) {
        var s: Double
        do {
          val r = v[k]
          s = (f[q] + q.toDouble() * q - f[r] - r.toDouble() * r) / (2.0 * q - 2.0 * r)
        } while (s <= z[k] && --k > -1)
        k++
        v[k] = q
        z[k] = s
        z[k + 1] = 1e20
      }
      k = 0
      for (q in 0 until n) {
        while (z[k + 1] < q) k++
        val r = v[k]
        d[q] = (q - r).toDouble() * (q - r) + f[r]
      }
    }

    /** The mean of a square round each point, `r` to every side. */
    private fun smooth(a: FloatArray, w: Int, h: Int, r: Int): FloatArray {
      val t = FloatArray(a.size)
      val b = FloatArray(a.size)
      val part = 1f / (2 * r + 1)
      for (y in 0 until h) {
        val o = y * w
        var s = 0f
        for (x in -r..r) s += a[o + x.coerceIn(0, w - 1)]
        for (x in 0 until w) {
          t[o + x] = s * part
          s += a[o + min(w - 1, x + r + 1)] - a[o + max(0, x - r)]
        }
      }
      for (x in 0 until w) {
        var s = 0f
        for (y in -r..r) s += t[y.coerceIn(0, h - 1) * w + x]
        for (y in 0 until h) {
          b[y * w + x] = s * part
          s += t[min(h - 1, y + r + 1) * w + x] - t[max(0, y - r) * w + x]
        }
      }
      return b
    }
  }
}
