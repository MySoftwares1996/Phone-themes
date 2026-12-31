package com.phonethemes.keys

import android.content.Context
import android.graphics.Paint
import android.graphics.Typeface

/** The keyboard's colours, by day and by night. */
class Looks(val dark: Boolean) {
  val board = if (dark) 0xFF1D1D20.toInt() else 0xFFE0E2E8.toInt()
  val rim = if (dark) 0x38FFFFFF else 0x8CFFFFFF.toInt()
  val key = if (dark) 0xFF4E4E53.toInt() else 0xFFFDFDFE.toInt()
  val other = if (dark) 0xFF37373B.toInt() else 0xFFF0F1F4.toInt()
  val pressed = if (dark) 0xFF8A8A92.toInt() else 0xFFB3B8C2.toInt()
  val lit = if (dark) 0xFFEEEEEE.toInt() else 0xFFFFFFFF.toInt()
  val ink = if (dark) 0xFFFFFFFF.toInt() else 0xFF0B0B0F.toInt()
  val dim = if (dark) 0xFF9E9EA6.toInt() else 0xFF73737B.toInt()
  val pop = if (dark) 0xFF6A6A72.toInt() else 0xFFFFFFFF.toInt()
  val line = 0x59787880
  val soft = if (dark) 0x33FFFFFF else 0x290A7CFF
  val blue = 0xFF0A7CFF.toInt()

  companion object {
    private var signs: Typeface? = null
    /** The app's own signs (Ionicons), which it carries as a font. */
    fun signs(context: Context): Typeface = signs ?: runCatching {
      val id = context.resources.getIdentifier("ionicons", "font", context.packageName)
      context.resources.getFont(id)
    }.getOrDefault(Typeface.DEFAULT).also { signs = it }

    fun words(weight: Int = 400): Typeface = if (weight >= 600) Typeface.create("sans-serif-medium", Typeface.NORMAL) else Typeface.create("sans-serif", Typeface.NORMAL)
    fun paint(face: Typeface) = Paint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG).apply { typeface = face; textAlign = Paint.Align.CENTER }

    const val SHIFT = 61769
    const val SHIFT_ON = 61765
    const val BACK = 61781
    const val RETURN = 62776
    const val SMILE = 62306
    const val MIC = 62558
    const val SEARCH = 62815
    const val GLOBE = 0xf350
    const val GEAR = 0xf56c
    const val LEFT = 0xf229
    const val RIGHT = 0xf23b
    const val KEYPAD = 62374
    const val CLOSE = 62026
    const val PICTURES = 0xf392
    const val COPIED = 62024
    const val PIN = 62650
    const val PIN_OFF = 62651
    const val DROP = 62966
    const val WORDS = 62924
    fun sign(code: Int) = String(Character.toChars(code))
  }
}
