package expo.modules.launcherkit

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.net.Uri
import com.google.android.gms.common.moduleinstall.ModuleInstall
import com.google.android.gms.common.moduleinstall.ModuleInstallRequest
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.segmentation.subject.SubjectSegmentation
import com.google.mlkit.vision.segmentation.subject.SubjectSegmenterOptions
import expo.modules.kotlin.Promise
import java.io.File

/** Cutting the person or thing out of the lock screen photo, so that it can sit in front of the clock. */
object SubjectCutOut {
  /**
   * Resolves the cut-out's file address; "" when nothing in the photo stands out enough (or it would hide the clock);
   * null when it could not be done now (the model is still downloading, or the phone has no Google Play services).
   * The photo is worked on on the phone itself and goes nowhere.
   */
  fun run(context: Context, promise: Promise) {
    try {
      val photo = context.filesDir.listFiles()?.firstOrNull { it.name.startsWith("lock_photo_") && it.name.endsWith(".jpg") }
      val picture = photo?.let { BitmapFactory.decodeFile(it.path) } ?: return promise.resolve(null)
      val segmenter = SubjectSegmentation.getClient(SubjectSegmenterOptions.Builder().enableForegroundBitmap().build())
      val work = {
        segmenter.process(InputImage.fromBitmap(picture, 0))
          .addOnSuccessListener { result ->
            val front = result.foregroundBitmap
            Thread {
              promise.resolve(runCatching { if (front == null || !fits(front)) "" else save(context, front) }.getOrNull())
              segmenter.close()
            }.start()
          }
          .addOnFailureListener { e ->
            android.util.Log.w("PhoneThemes", "Cut-out failed: ${e.javaClass.simpleName}")
            promise.resolve(null)
            segmenter.close()
          }
      }
      // Asks Play services for the model first; the first time it may still be on its way (null, try again).
      ModuleInstall.getClient(context)
        .installModules(ModuleInstallRequest.newBuilder().addApi(segmenter).build())
        .addOnCompleteListener { work() }
    } catch (e: Exception) {
      android.util.Log.w("PhoneThemes", "Cut-out not possible: ${e.javaClass.simpleName}")
      promise.resolve(null)
    }
  }

  /** Something is there, and it leaves enough of the clock's part of the picture uncovered to read the time. */
  private fun fits(front: Bitmap): Boolean {
    fun covered(left: Float, top: Float, right: Float, bottom: Float): Float {
      var solid = 0
      for (i in 0 until STEPS) for (j in 0 until STEPS) {
        val x = ((left + (right - left) * i / STEPS) * front.width).toInt()
        val y = ((top + (bottom - top) * j / STEPS) * front.height).toInt()
        if (Color.alpha(front.getPixel(x, y)) > 127) solid++
      }
      return solid.toFloat() / (STEPS * STEPS)
    }
    return covered(0f, 0f, 1f, 1f) > 0.03f && covered(0.15f, 0.12f, 0.85f, 0.4f) < 0.5f
  }

  private fun save(context: Context, front: Bitmap): String {
    // A new name each time, so an old cut-out is not shown from memory.
    context.filesDir.listFiles()?.filter { it.name.startsWith("lock_photo_front") }?.forEach { it.delete() }
    val file = File(context.filesDir, "lock_photo_front_${System.currentTimeMillis()}.png")
    file.outputStream().use { front.compress(Bitmap.CompressFormat.PNG, 100, it) }
    return Uri.fromFile(file).toString()
  }

  private const val STEPS = 40
}
