package expo.modules.launcherkit

import kotlin.math.abs

/**
 * Which button of a recorder's own card is meant, told by how the card looks: ColorOS draws it under the camera as "● Recording…
 * 00:27" with a row of round buttons (sound, microphone, pause, and the red stop at the end), and gives them no names. Only
 * numbers in here, so that it can be tried without a phone.
 */
internal object RecorderCard {
  /** One thing on the screen, in dp. [words]: its description, text and name in the app. [bare]: there is no word on it for a person. */
  class Thing(val left: Float, val top: Float, val right: Float, val bottom: Float, val words: String, val text: String, val bare: Boolean, val press: Boolean) {
    val wide get() = right - left
    val high get() = bottom - top
    val x get() = (left + right) / 2
    val y get() = (top + bottom) / 2
  }

  private val TIME = Regex("^(?:(\\d{1,2}):)?(\\d{1,2}):(\\d{2})$")
  /** Its card and ours are not read at the same moment, and the recorder itself may take a moment to begin. */
  private const val NEAR = 6

  /** "00:27", "1:02:03": in seconds, or -1. */
  fun seconds(text: String): Int {
    val m = TIME.find(text.trim()) ?: return -1
    val (h, min, s) = m.destructured
    return (h.toIntOrNull() ?: 0) * 3600 + min.toInt() * 60 + s.toInt()
  }

  /** It shows how long the recording has been going on ([ran], seconds; more than one where that is not sure). */
  private fun tells(t: Thing, ran: List<Int>) = seconds(t.text).let { s -> s >= 0 && ran.any { abs(it - s) <= NEAR } }

  /** The place of the button among [all], or -1. By its words where it has any; else by its place: the last one stops, the one before it pauses. */
  fun button(all: List<Thing>, ran: List<Int>, wanted: Regex, stop: Boolean): Int {
    for (time in all) {
      if (!tells(time, ran)) continue
      val row = row(all, time)
      row.firstOrNull { wanted.containsMatchIn(all[it].words) }?.let { return it }
      // Never one that says of itself that it is something else.
      if (row.size >= 3 && row.all { all[it].bare }) return row[row.size - if (stop) 1 else 2]
    }
    return -1
  }

  /** The buttons beside or under the running time: round ones of a finger's size, in one line, from left to right. */
  private fun row(all: List<Thing>, time: Thing): List<Int> {
    val near = all.indices.filter { i ->
      val t = all[i]
      t.press && t.wide in 24f..72f && t.high in 24f..72f && abs(t.wide - t.high) <= 10 && t.y >= time.top - 12 && t.y <= time.bottom + 84
    }
    val first = near.minByOrNull { all[it].top } ?: return emptyList()
    // The same button may be there twice, as a frame and what stands in it.
    val line = near.filter { abs(all[it].y - all[first].y) <= 12 }.sortedBy { all[it].x }
    return line.filterIndexed { k, i -> k == 0 || all[i].x - all[line[k - 1]].x > 14 }
  }

  /** The recorder drawn in to a small time beside the camera: pressed, it opens. Never the clock of the phone. */
  fun capsule(all: List<Thing>, ran: List<Int>): Int =
    all.indices.firstOrNull { val t = all[it]; tells(t, ran) && !t.words.contains("clock", ignoreCase = true) && t.bottom <= 60 } ?: -1
}
