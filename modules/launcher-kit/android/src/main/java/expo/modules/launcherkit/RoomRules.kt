package expo.modules.launcherkit

import android.graphics.Color
import org.json.JSONObject
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.text.SimpleDateFormat

/**
 * One useful thing for the free room of the status bar. [words]: the longest first; an empty one is the sign alone. [icon]:
 * of the app it comes from, where the bar shows that in place of the sign.
 */
internal data class Useful(
  val kind: String,
  val sign: String,
  /** 0: like the bar's own words. */
  val colour: Int,
  val words: List<String>,
  val icon: Pic? = null,
)

/** What is known just now. Everything the rules need, so that they can be tried without a phone. */
internal data class Facts(
  val hot: Boolean = false,
  /** On Wi-Fi, and nothing loads. */
  val offline: Boolean = false,
  val missed: Int = 0,
  /** When the next event begins; 0: none soon. */
  val event: Long = 0,
  /** The Bluetooth device's battery; less than 0: not known. */
  val device: Int = -2,
  /** Minutes until the battery is full; 0: not charging, or not known. */
  val charge: Int = 0,
  /** When the next alarm rings; 0: none is set. */
  val alarm: Long = 0,
  /** The icon of the app that set it; null: Android does not say which. */
  val alarmIcon: Pic? = null,
  /** Free bytes; -1: not known. */
  val free: Long = -1,
  /** Bytes of mobile data used today, while the phone is on it; else -1. */
  val used: Long = -1,
  val steps: Int = -1,
  val sky: Sky? = null,
)

/** The weather as it was last read, for this hour. */
internal data class Sky(
  val at: Long,
  val temp: Int,
  val code: Int,
  val day: Boolean,
  /** The hour of the day in which rain or snow begins, or -1; and its weather. */
  val wetHour: Int = -1,
  val wetCode: Int = 0,
)

/** What stands in the free room: the most important first, so that the bar can take the next one where that has no room. */
internal object RoomRules {
  /** In order of importance. The last four are never urgent: they take turns, a minute each. */
  val KINDS = listOf("hot", "offline", "missed", "event", "buds", "charge", "alarm", "rain", "storage", "data", "steps", "weather")
  private val TURNS = KINDS.takeLast(4).toSet()

  const val EVENT_MS = 60 * 60_000L
  /** A night's sleep. */
  const val ALARM_MS = 8 * 3600_000L
  const val SKY_MS = 2 * 3600_000L
  private const val FEW = 2_000_000_000L
  private const val MUCH = 10_000_000L
  /** As in the Steps widget (steps.tsx). */
  const val GOAL = 10_000
  private const val LOW = 20

  private val YELLOW = Color.rgb(255, 214, 10)
  private val GREEN = Color.rgb(48, 209, 88)
  private val ORANGE = Color.rgb(255, 159, 10)
  private val BLUE = Color.rgb(100, 210, 255)
  private val RED = Color.rgb(255, 69, 58)
  private val SNOW = Color.rgb(190, 232, 255)
  private val MOON = Color.rgb(199, 206, 255)

  fun list(f: Facts, off: Set<String>, now: Long, whole: Boolean): List<Useful> {
    val sky = f.sky?.takeIf { now - it.at in 0..SKY_MS }
    val all = ArrayList<Useful>()
    if (f.hot) all += Useful("hot", "hot", RED, listOf("Hot", ""))
    if (f.offline) all += Useful("offline", "offline", ORANGE, listOf("Offline", ""))
    if (f.missed > 0) all += Useful("missed", "missed", RED, listOf(if (f.missed > 99) "99+" else "${f.missed}", ""))
    if (f.event > now && f.event - now <= EVENT_MS) all += Useful("event", "event", RED, listOf(clock(f.event, whole), ""))
    if (f.device in 0 until LOW) all += Useful("buds", "buds", ORANGE, listOf("${f.device}%", ""))
    if (f.charge > 0) all += Useful("charge", "charge", GREEN, minutes(f.charge))
    if (f.alarm > now && f.alarm - now <= ALARM_MS) all += Useful("alarm", "alarm", ORANGE, listOf(clock(f.alarm, whole), ""), f.alarmIcon)
    if (sky != null && sky.wetHour >= 0) all += Useful("rain", if (snows(sky.wetCode)) "snow" else "rain", if (snows(sky.wetCode)) SNOW else BLUE, listOf(hour(sky.wetHour, whole), ""))
    if (f.free in 0 until FEW) all += Useful("storage", "storage", ORANGE, bytes(f.free) + "")
    if (f.used >= MUCH) all += Useful("data", "data", BLUE, bytes(f.used))
    if (f.steps >= GOAL) all += Useful("steps", "steps", GREEN, listOf(String.format(Locale.US, "%,d", f.steps), "${f.steps / 1000}k"))
    if (sky != null) all += sign(sky).let { (sign, colour) -> Useful("weather", sign, colour, listOf("${sky.temp}°")) }
    all.removeAll { it.kind in off }
    val first = all.filter { it.kind !in TURNS }
    val turns = all.filter { it.kind in TURNS }
    val at = if (turns.isEmpty()) 0 else Math.floorMod(now / 60_000, turns.size.toLong()).toInt()
    return first + turns.drop(at) + turns.take(at)
  }

  fun clock(at: Long, whole: Boolean): String = SimpleDateFormat(if (whole) "HH:mm" else "h:mm", Locale.US).format(Date(at))

  fun hour(of: Int, whole: Boolean) = if (whole) String.format(Locale.US, "%02d:00", of) else "${if (of % 12 == 0) 12 else of % 12} ${if (of < 12) "AM" else "PM"}"

  fun minutes(n: Int) = if (n < 60) listOf("$n min", "${n}m") else if (n % 60 == 0) listOf("${n / 60} h", "${n / 60}h") else listOf("${n / 60}h ${n % 60}m", "${n / 60}h${n % 60}")

  fun bytes(n: Long): List<String> {
    if (n < 999_500_000) return (n / 1e6).toInt().let { listOf("$it MB", "${it}M") }
    val g = n / 1e9
    val short = if (g < 9.95) String.format(Locale.US, "%.1f", g) else Math.round(g).toString()
    return listOf("$short GB", "${short}G")
  }

  // The same bounds as describeWeather in useWidgetData.ts.
  fun wet(code: Int) = code >= 51
  private fun snows(code: Int) = code in 68..77 || code in 83..86

  fun sign(sky: Sky): Pair<String, Int> = when {
    sky.code == 0 -> if (sky.day) "sunny" to YELLOW else "moon" to MOON
    sky.code <= 2 -> if (sky.day) "partly" to YELLOW else "night" to MOON
    sky.code <= 48 -> "cloud" to 0
    snows(sky.code) -> "snow" to SNOW
    sky.code <= 82 -> "rain" to BLUE
    else -> "thunder" to YELLOW
  }

  /** The reading the Weather widget keeps ("weatherCache"), looked at in this hour of the day; null where it cannot be read. */
  fun sky(text: String?, now: Long): Sky? = runCatching {
    val o = JSONObject(text ?: return null)
    val today = Calendar.getInstance().apply { timeInMillis = now }.get(Calendar.HOUR_OF_DAY)
    val list = o.optJSONArray("hours")
    val hours = if (list == null) emptyList() else (0 until list.length()).map { list.getJSONObject(it) }
    // An hour or two old: this hour is further along in it.
    val here = hours.indexOfFirst { it.getInt("hour") == today }
    val this_ = hours.getOrNull(here)
    val fresh = now - o.getLong("at") < 3600_000L || this_ == null
    val code = if (fresh) o.getInt("code") else this_!!.getInt("code")
    val wet = if (here < 0 || wet(code)) null else hours.drop(here + 1).firstOrNull { wet(it.getInt("code")) }
    Sky(
      o.getLong("at"), if (fresh) o.getInt("temp") else this_!!.getInt("temp"), code, if (fresh) o.optBoolean("day", true) else this_!!.optBoolean("day", true),
      wet?.getInt("hour") ?: -1, wet?.getInt("code") ?: 0,
    )
  }.getOrNull()

  /** One line of the call list. */
  class Called(val number: String, /** 1 taken, 2 made, 3 missed; the others: seen all the same. */ val type: Int, val at: Long, val fresh: Boolean)

  /** Missed since [since], the newest first in [calls]: not those a call went to or came from after it. */
  fun missed(calls: List<Called>, since: Long): Int {
    val spoken = HashSet<String>()
    return calls.count { c ->
      val who = c.number.filter(Char::isDigit).takeLast(10)
      if (c.type != 3) {
        if (who.isNotEmpty()) spoken += who
        false
      } else c.at > since && c.fresh && who !in spoken
    }
  }
}

/** How long until the battery is full, where the phone does not say: from how fast it filled so far. */
internal class ChargeGuess {
  private var from = -1
  private var fromAt = 0L
  private var level = -1
  private var at = 0L

  /** Each new level, [percent] at [now] (any steady clock), while it charges. */
  fun see(percent: Int, charging: Boolean, now: Long) {
    if (!charging || percent < level) {
      from = -1
      level = if (charging) percent else -1
      return
    }
    if (percent == level) return
    // The first level was reached at some time before it was seen: it counts from the next one on.
    if (level >= 0 && from < 0) {
      from = percent
      fromAt = now
    }
    level = percent
    at = now
  }

  /** In minutes; 0: not known yet. */
  fun minutes(): Int {
    if (from < 0 || level - from < 2 || level >= 100) return 0
    val each = (at - fromAt).toDouble() / (level - from)
    // The last fifth goes in half as fast.
    val left = maxOf(0, 80 - level) + 2 * (100 - maxOf(80, level))
    return Math.ceil(left * each / 60_000).toInt().coerceIn(1, 600)
  }
}
