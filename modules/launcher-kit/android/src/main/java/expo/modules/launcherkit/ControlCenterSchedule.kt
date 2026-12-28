package expo.modules.launcherkit

import java.util.Calendar
import java.util.TimeZone

/** When a repeating reminder rings next. */
object ControlCenterSchedule {
  /**
   * The first time of the series after [now], counted from the start, so that a monthly reminder on the 31st comes
   * back to the 31st and clock changes keep the same time of day. Null for one that does not repeat.
   */
  fun nextAfter(startAt: Long, repeat: String, now: Long, zone: TimeZone = TimeZone.getDefault()): Long? {
    val field = when (repeat) {
      "daily" -> Calendar.DAY_OF_MONTH to 1
      "weekly" -> Calendar.DAY_OF_MONTH to 7
      "monthly" -> Calendar.MONTH to 1
      else -> return null
    }
    if (startAt > now) return startAt
    fun at(n: Int) = Calendar.getInstance(zone).run {
      timeInMillis = startAt
      add(field.first, field.second * n)
      timeInMillis
    }
    val period = when (repeat) { "daily" -> 1L; "weekly" -> 7L; else -> 31L } * 86_400_000L
    var n = ((now - startAt) / period).toInt().coerceAtLeast(0)
    while (at(n) <= now) n++
    return at(n)
  }
}
