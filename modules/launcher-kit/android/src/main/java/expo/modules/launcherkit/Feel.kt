package expo.modules.launcherkit

import android.content.Context
import android.os.Build
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.VibrationEffect.Composition
import android.os.VibratorManager
import android.view.HapticFeedbackConstants
import android.view.View
import androidx.annotation.RequiresApi

/**
 * What a touch feels like: a small tick, a different one for each thing that happens, soft or strong as chosen. Where the
 * phone's motor can play the finest ones they are put together here; anywhere else the phone plays its own for the same
 * thing. Either way the phone's own "Touch feedback" has the last word. (Android's leave to vibrate comes with the phone
 * app's module.)
 */
object Feel {
  /** One of the motor's own ticks, how strong it is in both choices, and how long after the one before it (ms). */
  private class Tick(val which: Int, val soft: Float, val strong: Float, val after: Int = 0)

  @RequiresApi(33)
  private fun ticks(kind: String) = when (kind) {
    // One step further: a list, a wheel, a notch of a bar.
    "tick" -> listOf(Tick(Composition.PRIMITIVE_LOW_TICK, 0.5f, 1f))
    "on" -> listOf(Tick(Composition.PRIMITIVE_TICK, 0.3f, 0.6f), Tick(Composition.PRIMITIVE_CLICK, 0.45f, 0.9f, 30))
    "off" -> listOf(Tick(Composition.PRIMITIVE_CLICK, 0.35f, 0.7f), Tick(Composition.PRIMITIVE_TICK, 0.2f, 0.4f, 30))
    // Held long enough: lifted, or its menu opens.
    "hold" -> listOf(Tick(Composition.PRIMITIVE_CLICK, 0.6f, 1f))
    // Pulled far enough to do what it does when it is let go, and back again.
    "past" -> listOf(Tick(Composition.PRIMITIVE_TICK, 0.7f, 1f))
    "back" -> listOf(Tick(Composition.PRIMITIVE_LOW_TICK, 0.4f, 0.8f))
    "done" -> listOf(Tick(Composition.PRIMITIVE_TICK, 0.4f, 0.8f), Tick(Composition.PRIMITIVE_CLICK, 0.6f, 1f, 60))
    "no" -> listOf(Tick(Composition.PRIMITIVE_TICK, 0.7f, 1f), Tick(Composition.PRIMITIVE_TICK, 0.7f, 1f, 70))
    // A button.
    else -> listOf(Tick(Composition.PRIMITIVE_TICK, 0.5f, 1f))
  }

  /** The phone's own for the same thing. */
  private fun own(kind: String): Int {
    val sdk = Build.VERSION.SDK_INT
    return when (kind) {
      "tick" -> if (sdk >= 34) HapticFeedbackConstants.SEGMENT_FREQUENT_TICK else HapticFeedbackConstants.CLOCK_TICK
      "on" -> if (sdk >= 34) HapticFeedbackConstants.TOGGLE_ON else HapticFeedbackConstants.CONTEXT_CLICK
      "off" -> if (sdk >= 34) HapticFeedbackConstants.TOGGLE_OFF else HapticFeedbackConstants.CLOCK_TICK
      "hold" -> HapticFeedbackConstants.LONG_PRESS
      "past" -> if (sdk >= 34) HapticFeedbackConstants.GESTURE_THRESHOLD_ACTIVATE else HapticFeedbackConstants.CLOCK_TICK
      "back" -> if (sdk >= 34) HapticFeedbackConstants.GESTURE_THRESHOLD_DEACTIVATE else HapticFeedbackConstants.CLOCK_TICK
      "done" -> if (sdk >= 30) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.CONTEXT_CLICK
      "no" -> if (sdk >= 30) HapticFeedbackConstants.REJECT else HapticFeedbackConstants.LONG_PRESS
      else -> HapticFeedbackConstants.CONTEXT_CLICK
    }
  }

  /** Whether this phone's motor has the fine ones. Asked once. */
  @Volatile private var fine: Boolean? = null

  @RequiresApi(33)
  private fun composed(context: Context, kind: String, strong: Boolean): Boolean {
    val motor = context.getSystemService(VibratorManager::class.java)?.defaultVibrator ?: return false
    val has = fine ?: motor.areAllPrimitivesSupported(Composition.PRIMITIVE_TICK, Composition.PRIMITIVE_LOW_TICK, Composition.PRIMITIVE_CLICK).also { fine = it }
    if (!has) return false
    val all = VibrationEffect.startComposition()
    ticks(kind).forEach { all.addPrimitive(it.which, if (strong) it.strong else it.soft, it.after) }
    motor.vibrate(all.compose(), VibrationAttributes.createForUsage(VibrationAttributes.USAGE_TOUCH))
    return true
  }

  /** [page]: any view on screen, for a phone that plays its own. */
  fun play(context: Context, page: View?, kind: String, strong: Boolean): Boolean {
    if (Build.VERSION.SDK_INT >= 33 && runCatching { composed(context, kind, strong) }.getOrDefault(false)) return true
    if (page == null) return false
    // Its own cannot be made stronger, but touch and hold's is the strongest of them.
    val which = if (strong && kind != "tick" && kind != "back") HapticFeedbackConstants.LONG_PRESS else own(kind)
    page.post { page.performHapticFeedback(which) }
    return true
  }
}
