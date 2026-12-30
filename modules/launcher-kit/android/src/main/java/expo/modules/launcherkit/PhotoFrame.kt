package expo.modules.launcherkit

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.PointF
import android.media.FaceDetector
import android.net.Uri
import java.io.File
import java.util.concurrent.atomic.AtomicInteger
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Photos of one's own, of which only a part is to be seen: a wallpaper is as narrow as the phone, a photo is not. They are the
 * launcher's own copies (`savePhotos`), upright already. All places in a photo are shares of its width and height.
 */
internal object PhotoFrame {
  /** Faces are looked for in a small copy: enough for those that matter, and quick. */
  private const val LOOK = 900
  private const val SURE = 0.45f
  /** How wide the blurred picture is worked out: more is not to be seen in it. */
  private const val SOFT = 540
  private val count = AtomicInteger()

  private fun sizeOf(path: String) = BitmapFactory.Options().also {
    it.inJustDecodeBounds = true
    BitmapFactory.decodeFile(path, it)
  }

  /** The photo's size, and the middle of the faces in it ("faces": how many); its own middle when there are none. */
  fun look(uri: Uri): Map<String, Any>? {
    val path = uri.path ?: return null
    val size = sizeOf(path)
    if (size.outWidth <= 0 || size.outHeight <= 0) return null
    val middle = runCatching { faces(path, max(size.outWidth, size.outHeight)) }.getOrNull()
    return mapOf(
      "width" to size.outWidth, "height" to size.outHeight,
      "x" to (middle?.x ?: 0.5f).toDouble(), "y" to (middle?.y ?: 0.5f).toDouble(), "faces" to (middle?.count ?: 0),
    )
  }

  private class Middle(val x: Float, val y: Float, val count: Int)

  /** Android's own face finder: on the phone itself, without Google's services. It reads one kind of picture only, of an even width. */
  private fun faces(path: String, longest: Int): Middle? {
    val options = BitmapFactory.Options().apply {
      inPreferredConfig = Bitmap.Config.RGB_565
      inSampleSize = 1
      while (longest / inSampleSize > LOOK) inSampleSize *= 2
    }
    val read = BitmapFactory.decodeFile(path, options) ?: return null
    val plain = if (read.config == Bitmap.Config.RGB_565) read else read.copy(Bitmap.Config.RGB_565, false)
    val small = Bitmap.createBitmap(plain, 0, 0, plain.width and 1.inv(), plain.height)
    val found = arrayOfNulls<FaceDetector.Face>(10)
    val many = FaceDetector(small.width, small.height, found.size).findFaces(small, found)
    val sure = found.take(many).filterNotNull().filter { it.confidence() >= SURE }
    if (sure.isEmpty()) return null
    var left = Float.MAX_VALUE
    var top = Float.MAX_VALUE
    var right = 0f
    var bottom = 0f
    val eyes = PointF()
    for (face in sure) {
      face.getMidPoint(eyes)
      val far = face.eyesDistance()
      left = min(left, eyes.x - far * 1.5f)
      right = max(right, eyes.x + far * 1.5f)
      top = min(top, eyes.y - far * 1.6f)
      bottom = max(bottom, eyes.y + far * 2.2f)
    }
    return Middle(((left + right) / 2 / small.width).coerceIn(0f, 1f), ((top + bottom) / 2 / small.height).coerceIn(0f, 1f), sure.size)
  }

  /** The part [box] (left, top, width, height) of a photo as a file of its own, its longest side [most] pixels at the most. */
  fun cut(context: Context, uri: Uri, box: List<Double>, blur: Boolean, most: Int): String? {
    val path = uri.path ?: return null
    val size = sizeOf(path)
    if (size.outWidth <= 0 || size.outHeight <= 0 || box.size != 4) return null
    val (left, top, width, height) = box
    val longest = max(size.outWidth * width, size.outHeight * height)
    val options = BitmapFactory.Options().apply {
      inSampleSize = 1
      while (longest / (inSampleSize * 2) >= most) inSampleSize *= 2
    }
    val whole = BitmapFactory.decodeFile(path, options) ?: return null
    val x = (left * whole.width).roundToInt().coerceIn(0, whole.width - 1)
    val y = (top * whole.height).roundToInt().coerceIn(0, whole.height - 1)
    val part = Bitmap.createBitmap(
      whole, x, y,
      (width * whole.width).roundToInt().coerceIn(1, whole.width - x), (height * whole.height).roundToInt().coerceIn(1, whole.height - y),
    )
    val picture = if (blur) soft(part) else fit(part, most)
    val folder = File(context.cacheDir, "picked").apply { mkdirs() }
    val file = File(folder, "part_${System.currentTimeMillis()}_${count.incrementAndGet()}.jpg")
    file.outputStream().use { picture.compress(Bitmap.CompressFormat.JPEG, if (blur) 95 else 90, it) }
    return Uri.fromFile(file).toString()
  }

  private fun fit(picture: Bitmap, most: Int): Bitmap {
    val by = most.toFloat() / max(picture.width, picture.height)
    return if (by >= 1) picture else scaled(picture, (picture.width * by).roundToInt())
  }

  private fun scaled(picture: Bitmap, width: Int) =
    Bitmap.createScaledBitmap(picture, max(1, width), max(1, (picture.height.toFloat() * width / picture.width).roundToInt()), true)

  /** Softly blurred: every point the mean of those round it, three times over, which is as good as the real thing. */
  private fun soft(picture: Bitmap): Bitmap {
    val small = scaled(picture, SOFT).copy(Bitmap.Config.ARGB_8888, true)
    val (w, h) = small.width to small.height
    var from = IntArray(w * h)
    var to = IntArray(w * h)
    small.getPixels(from, 0, w, 0, 0, w, h)
    val far = SOFT / 34
    repeat(3) {
      mean(from, to, w, h, far)
      mean(to, from, h, w, far)
    }
    small.setPixels(from, 0, w, 0, 0, w, h)
    return small
  }

  /** The mean along each row of [from], written into [to] on its side: once more, and the picture lies as it did. */
  private fun mean(from: IntArray, to: IntArray, w: Int, h: Int, far: Int) {
    val many = far * 2 + 1
    for (y in 0 until h) {
      val row = y * w
      var r = 0
      var g = 0
      var b = 0
      for (i in -far..far) {
        val c = from[row + i.coerceIn(0, w - 1)]
        r += c shr 16 and 255
        g += c shr 8 and 255
        b += c and 255
      }
      for (x in 0 until w) {
        to[x * h + y] = (255 shl 24) or (r / many shl 16) or (g / many shl 8) or (b / many)
        val old = from[row + (x - far).coerceAtLeast(0)]
        val new = from[row + (x + far + 1).coerceAtMost(w - 1)]
        r += (new shr 16 and 255) - (old shr 16 and 255)
        g += (new shr 8 and 255) - (old shr 8 and 255)
        b += (new and 255) - (old and 255)
      }
    }
  }
}
