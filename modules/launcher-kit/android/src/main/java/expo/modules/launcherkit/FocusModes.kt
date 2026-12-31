package expo.modules.launcherkit

import android.app.AlarmManager
import android.app.NotificationManager
import android.app.NotificationManager.Policy
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import org.json.JSONObject
import java.util.Calendar

/** Which Focus is on: chosen by hand ([auto] false) or come by its hours. [until] 0: until it is switched off. */
internal data class FocusNow(val mode: String, val until: Long, val auto: Boolean)

/** When a Focus comes by itself. [days]: Calendar's numbers, Sunday 1 to Saturday 7: the days on which it begins. */
internal data class FocusHours(val mode: String, val from: Int, val to: Int, val days: Set<Int>)

/** Nothing of Android in here. */
internal object FocusRule {
  /** The hours that `now` lies in: when they began and when they end. */
  fun window(now: Long, h: FocusHours): Pair<Long, Long>? {
    if (h.from == h.to) return null
    for (back in 0..1) {
      val start = NightRule.at(now, h.from, -back)
      val end = NightRule.at(start, h.to, if (h.to > h.from) 0 else 1)
      if (now in start until end && Calendar.getInstance().run { timeInMillis = start; get(Calendar.DAY_OF_WEEK) } in h.days) return start to end
    }
    return null
  }

  /**
   * What is on at `now`. [ended]: when one was last switched off by hand; hours that had begun before then do not bring theirs
   * again. One chosen by hand is left alone by the hours of the others.
   */
  fun at(now: Long, was: FocusNow?, ended: Long, all: List<FocusHours>): FocusNow? {
    if (was != null && !was.auto && (was.until == 0L || now < was.until)) return was
    for (h in all) {
      val (start, end) = window(now, h) ?: continue
      if (start > ended) return FocusNow(h.mode, end, true)
    }
    return null
  }

  /** The next time that something may change. */
  fun next(now: Long, on: FocusNow?, all: List<FocusHours>): Long? =
    (all.flatMap { h -> (0..1).flatMap { d -> listOf(NightRule.at(now, h.from, d), NightRule.at(now, h.to, d)) } } + listOfNotNull(on?.until)).filter { it > now }.minOrNull()
}

/**
 * Focus: Work, Driving, Sleep and Personal. While one is on only the people chosen for it get through; alarms always ring. The
 * phone is as it was before once it ends. The Night routine's Do not disturb and this one hand over to each other.
 *
 * "focus" is what was chosen in Settings, "focusNow" which one is on ({mode, until, auto, ended}); both are read by the pages too.
 */
object FocusModes {
  private const val RING = "expo.modules.launcherkit.FOCUS"
  private const val WISH = "setting:focus"
  private const val NOW = "setting:focusNow"
  /** How the phone was before, and for which mode it was changed. */
  private const val HELD = "focusHeld"
  private const val EARLY_MS = 5_000L

  private fun prefs(context: Context) = context.getSharedPreferences("launcher_kit", Context.MODE_PRIVATE)
  private fun read(context: Context, key: String) = runCatching { JSONObject(prefs(context).getString(key, null) ?: "") }.getOrNull()

  /** From any thread. */
  fun soon(context: Context) {
    val app = context.applicationContext
    if (prefs(app).getString(WISH, null) == null && prefs(app).getString(NOW, null) == null) return
    Thread { runCatching { look(app) }.onFailure { Log.w("PhoneThemes", "Focus: ${it.javaClass.simpleName}") } }.start()
  }

  fun on(context: Context) = !read(context, NOW)?.optString("mode").isNullOrEmpty()

  /** Do not disturb was switched off by hand: with it the Focus. */
  fun off(context: Context) {
    val was = read(context, NOW) ?: return
    if (was.optString("mode").isEmpty()) return
    prefs(context).edit().putString(NOW, JSONObject().put("mode", "").put("ended", System.currentTimeMillis()).toString()).apply()
    look(context)
  }

  private fun hours(wish: JSONObject?): List<FocusHours> = listOf("sleep", "driving", "work", "personal").mapNotNull { mode ->
    val o = wish?.optJSONObject(mode) ?: return@mapNotNull null
    if (!o.optBoolean("auto")) return@mapNotNull null
    val days = when (o.optString("days")) { "week" -> (2..6).toSet(); "weekend" -> setOf(1, 7); else -> (1..7).toSet() }
    FocusHours(mode, o.optInt("from"), o.optInt("to"), days)
  }

  /** Brings the phone to what is on now, and has itself called when that changes. Asked twice, it does nothing twice. */
  @Synchronized
  fun look(context: Context) {
    val wish = read(context, WISH)
    val state = read(context, NOW)
    val now = System.currentTimeMillis() + EARLY_MS
    val was = state?.optString("mode")?.takeIf { it.isNotEmpty() }?.let { FocusNow(it, state.optLong("until"), state.optBoolean("auto")) }
    val all = hours(wish)
    val on = FocusRule.at(now, was, state?.optLong("ended") ?: 0L, all)
    if (on != was) {
      val next = JSONObject().put("ended", state?.optLong("ended") ?: 0L).put("mode", on?.mode ?: "")
      if (on != null) next.put("until", on.until).put("auto", on.auto)
      prefs(context).edit().putString(NOW, next.toString()).apply()
    }
    runCatching { heard(context, on?.let { wish?.optJSONObject(it.mode) ?: JSONObject() }) }.onFailure { Log.w("PhoneThemes", "Focus: ${it.javaClass.simpleName}") }
    alarm(context, FocusRule.next(now, on, all))
  }

  private fun senders(of: String) = when (of) { "favourites" -> Policy.PRIORITY_SENDERS_STARRED; "contacts" -> Policy.PRIORITY_SENDERS_CONTACTS; else -> Policy.PRIORITY_SENDERS_ANY }

  /** Who gets through: as [mode] says, or as before for none. */
  private fun heard(context: Context, mode: JSONObject?) {
    val manager = context.getSystemService(NotificationManager::class.java)
    var held = read(context, HELD)
    if (mode == null) {
      if (held == null) return
      prefs(context).edit().remove(HELD).apply()
      if (!manager.isNotificationPolicyAccessGranted) return
      val before = held.optInt("filter", NotificationManager.INTERRUPTION_FILTER_ALL)
      // Switched off by hand since, or on in another way: that stays.
      if (manager.currentInterruptionFilter == NotificationManager.INTERRUPTION_FILTER_PRIORITY && before != NotificationManager.INTERRUPTION_FILTER_PRIORITY) manager.setInterruptionFilter(before)
      runCatching { manager.notificationPolicy = Policy(held!!.getInt("calls"), held!!.getInt("from"), held!!.getInt("texts"), held!!.getInt("unseen")) }
      if (before == NotificationManager.INTERRUPTION_FILTER_ALL) NightRoutine.again(context)
      return
    }
    // Not yet allowed: tried again at the next look.
    if (!manager.isNotificationPolicyAccessGranted) return
    if (held == null) {
      val was = manager.notificationPolicy
      held = JSONObject().put("filter", manager.currentInterruptionFilter)
        .put("calls", was.priorityCategories).put("from", was.priorityCallSenders).put("texts", was.priorityMessageSenders).put("unseen", was.suppressedVisualEffects)
    }
    val calls = mode.optString("calls", "contacts")
    val texts = mode.optString("texts", "contacts")
    val as_ = "$calls,$texts,${mode.optBoolean("twice", true)}"
    if (held.optString("as") == as_) return
    var lets = 0
    if (Build.VERSION.SDK_INT >= 28) lets = Policy.PRIORITY_CATEGORY_ALARMS or Policy.PRIORITY_CATEGORY_MEDIA
    if (calls != "nobody") lets = lets or Policy.PRIORITY_CATEGORY_CALLS
    if (texts != "nobody") lets = lets or Policy.PRIORITY_CATEGORY_MESSAGES
    if (mode.optBoolean("twice", true)) lets = lets or Policy.PRIORITY_CATEGORY_REPEAT_CALLERS
    manager.notificationPolicy = Policy(lets, senders(calls), senders(texts), held.getInt("unseen"))
    manager.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY)
    prefs(context).edit().putString(HELD, held.put("as", as_).toString()).apply()
  }

  /** The night ends while a Focus is on: the phone goes back to [before] (its policy) only when that ends too. True: it is taken care of. */
  fun takesNight(context: Context, before: JSONObject): Boolean {
    val held = read(context, HELD) ?: return false
    held.put("filter", NotificationManager.INTERRUPTION_FILTER_ALL)
    for (part in listOf("calls", "from", "texts", "unseen")) if (before.has(part)) held.put(part, before.getInt(part))
    prefs(context).edit().putString(HELD, held.toString()).apply()
    return true
  }

  private fun alarm(context: Context, at: Long?) {
    val alarms = context.getSystemService(AlarmManager::class.java)
    val intent = PendingIntent.getBroadcast(context, 0, Intent(context, ControlCenterReceiver::class.java).setAction(RING), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    if (at == null) return alarms.cancel(intent)
    runCatching {
      if (ControlCenterReminders.exact(context)) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent)
      else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent)
    }
  }
}
