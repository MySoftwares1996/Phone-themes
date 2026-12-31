package expo.modules.launcherkit

import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent

/** Something the phone noted: a page of an app came (1), went (2) or ended (23), or the screen itself (16 off, 18 unlocked, 26 and 27 the phone off and on). */
internal class Seen(val at: Long, val app: String, val page: String, val kind: Int)

/** How long each app was in front, day by day. Nothing of Android in here. */
internal class ScreenRule(private val days: List<LongRange>, private val counts: (String) -> Boolean) {
  class Day(val apps: MutableMap<String, Long> = HashMap(), var unlocks: Int = 0)

  fun read(events: Sequence<Seen>, now: Long): List<Day> {
    val out = days.map { Day() }
    // Which pages of an app are open, and since when the app is in front.
    val open = HashMap<String, MutableSet<String>>()
    val since = HashMap<String, Long>()
    fun ends(app: String, at: Long) {
      val from = since.remove(app) ?: return
      if (!counts(app)) return
      days.forEachIndexed { i, day ->
        val part = minOf(at, day.last + 1) - maxOf(from, day.first)
        if (part > 0) out[i].apps.merge(app, part, Long::plus)
      }
    }
    fun all(at: Long) { for (app in since.keys.toList()) ends(app, at); open.clear() }
    var last = 0L
    for (e in events) {
      when (e.kind) {
        1 -> { open.getOrPut(e.app) { HashSet() }.add(e.page); since.putIfAbsent(e.app, e.at) }
        2, 23 -> open[e.app]?.let { if (it.remove(e.page) && it.isEmpty()) ends(e.app, e.at) }
        16 -> all(e.at)
        // Off without a word: the time in between is nobody's.
        26 -> all(e.at)
        27 -> all(last)
        18 -> days.indexOfFirst { e.at in it }.let { if (it >= 0) out[it].unlocks++ }
      }
      last = e.at
    }
    all(now)
    return out
  }
}

/** The time spent in each app, out of what Android itself notes ("Usage access"). It keeps that for about a week, on the phone. */
internal object ScreenTime {
  private const val BEFORE_MS = 6 * 3600_000L

  private fun midnight(back: Int) = NightRule.at(System.currentTimeMillis(), 0, -back)

  /** The last [days] days, today last. */
  fun read(context: Context, days: Int): List<Map<String, Any>> {
    if (!RecentsOverride.hasUsageAccess(context)) return emptyList()
    val now = System.currentTimeMillis()
    val starts = (days - 1 downTo 0).map(::midnight) + listOf(midnight(-1))
    val spans = starts.zipWithNext { a, b -> a until b }
    val real = HashMap<String, Boolean>()
    val homes = homes(context)
    // The launcher itself, and what is no app that anyone opens (Android's own windows).
    val rule = ScreenRule(spans) { app -> real.getOrPut(app) { app !in homes && app != context.packageName && context.packageManager.getLaunchIntentForPackage(app) != null } }
    val out = rule.read(events(context, spans.first().first - BEFORE_MS, now), now)
    return out.mapIndexed { i, day ->
      mapOf("start" to spans[i].first.toDouble(), "unlocks" to day.unlocks, "apps" to day.apps.entries.sortedByDescending { it.value }.map { mapOf("packageName" to it.key, "ms" to it.value.toDouble()) })
    }
  }

  /** One app, today, in milliseconds. */
  fun today(context: Context, app: String): Long {
    val now = System.currentTimeMillis()
    val start = midnight(0)
    val rule = ScreenRule(listOf(start until midnight(-1))) { it == app }
    return rule.read(events(context, start - BEFORE_MS, now).filter { it.app == app || it.kind in listOf(16, 26, 27) }, now).first().apps[app] ?: 0L
  }

  private fun homes(context: Context) = context.packageManager.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), 0).map { it.activityInfo.packageName }.toSet()

  private fun events(context: Context, from: Long, to: Long): Sequence<Seen> {
    val events = context.getSystemService(UsageStatsManager::class.java)?.queryEvents(from, to) ?: return emptySequence()
    return sequence {
      val e = UsageEvents.Event()
      while (events.getNextEvent(e)) if (e.eventType in KINDS) yield(Seen(e.timeStamp, e.packageName ?: "", e.className ?: "", e.eventType))
    }
  }
  private val KINDS = setOf(1, 2, 16, 18, 23, 26, 27)
}
