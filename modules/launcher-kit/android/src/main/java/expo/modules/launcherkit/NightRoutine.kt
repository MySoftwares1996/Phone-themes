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

/** When a night lasts, by the clock on the wall. */
internal object NightRule {
  /** When the night that `now` lies in began, or null by day. `from` and `to` are minutes after midnight. */
  fun begun(now: Long, from: Int, to: Int): Long? {
    if (from == to) return null
    for (back in 0..1) {
      val start = at(now, from, -back)
      val end = at(start, to, if (to > from) 0 else 1)
      if (now in start until end) return start
    }
    return null
  }

  /** The next time that something changes. */
  fun next(now: Long, from: Int, to: Int): Long =
    listOf(at(now, from, 0), at(now, from, 1), at(now, to, 0), at(now, to, 1)).filter { it > now }.min()

  fun at(day: Long, minutes: Int, days: Int): Long = Calendar.getInstance().run {
    timeInMillis = day
    add(Calendar.DAY_OF_YEAR, days)
    set(Calendar.HOUR_OF_DAY, minutes / 60)
    set(Calendar.MINUTE, minutes % 60)
    set(Calendar.SECOND, 0)
    set(Calendar.MILLISECOND, 0)
    timeInMillis
  }
}

/**
 * The Night routine: Do not disturb, Extra dim and the dark pages come on at bedtime and go in the morning. Only what the
 * routine itself switched on is switched off again, and what the person changes at night stays so until the next one.
 */
object NightRoutine {
  private const val RING = "expo.modules.launcherkit.NIGHT"
  private const val WISH = "setting:night"
  /** Which night it is ("start"), and what was switched on for it. Gone by day. */
  private const val NOW = "nightNow"
  private const val THEME = "setting:themeMode"
  private const val DIM = "setting:extraDim"
  private const val EARLY_MS = 5_000L

  private fun prefs(context: Context) = context.getSharedPreferences("launcher_kit", Context.MODE_PRIVATE)
  private fun read(context: Context, key: String) = runCatching { JSONObject(prefs(context).getString(key, null) ?: "") }.getOrNull()

  /** From any thread. */
  fun soon(context: Context) {
    val app = context.applicationContext
    if (prefs(app).getString(WISH, null) == null && prefs(app).getString(NOW, null) == null) return
    Thread { runCatching { look(app) }.onFailure { Log.w("PhoneThemes", "Night routine: ${it.javaClass.simpleName}") } }.start()
  }

  /** A Focus has ended in the night: the night's own Do not disturb, which had not come on because of it, comes now. */
  @Synchronized
  internal fun again(context: Context) {
    val held = read(context, NOW) ?: return
    if (held.optBoolean("dnd")) return
    held.remove("dnd")
    store(context, held)
    look(context)
  }

  /** Brings the phone to what the hour asks for, and has itself called when that changes. Asked twice, it does nothing twice. */
  @Synchronized
  fun look(context: Context) {
    val wish = read(context, WISH)
    val on = wish?.optBoolean("on") == true
    val from = wish?.optInt("from", 1350) ?: 1350
    val to = wish?.optInt("to", 390) ?: 390
    // An alarm that comes a moment early counts.
    val now = System.currentTimeMillis() + EARLY_MS
    val start = if (on) NightRule.begun(now, from, to) else null
    var held = read(context, NOW)
    if (held != null && held.optLong("start") != start) {
      // Another bedtime chosen in the middle of the night is the same night.
      if (start != null) {
        held.put("start", start)
      } else {
        end(context, held)
        held = null
      }
      store(context, held)
    }
    if (start != null) {
      if (held == null) held = JSONObject().put("start", start)
      // A part that is chosen, or allowed, at night comes on then; each once a night.
      part(context, wish!!, held, "dnd", ::dndOn, ::dndOff)
      part(context, wish, held, "dim", ::dimOn, ::dimOff)
      part(context, wish, held, "dark", ::darkOn, ::darkOff)
      store(context, held)
    }
    alarm(context, if (on) NightRule.next(now, from, to) else null)
  }

  private fun store(context: Context, held: JSONObject?) =
    prefs(context).edit().apply { if (held == null) remove(NOW) else putString(NOW, held.toString()) }.apply()

  private fun part(
    context: Context, wish: JSONObject, held: JSONObject, name: String,
    begin: (Context, JSONObject) -> Boolean, stop: (Context, JSONObject) -> Unit,
  ) {
    if (wish.optBoolean(name, true)) {
      // Not yet allowed: tried again at the next look.
      if (!held.has(name) && begin(context, held)) held.put(name, held.optBoolean(name))
    } else if (held.has(name)) {
      if (held.optBoolean(name)) stop(context, held)
      held.remove(name)
    }
  }

  private fun end(context: Context, held: JSONObject) {
    if (held.optBoolean("dnd")) runCatching { dndOff(context, held) }
    if (held.optBoolean("dim")) runCatching { dimOff(context, held) }
    if (held.optBoolean("dark")) runCatching { darkOff(context, held) }
  }

  // Each says whether it is dealt with; `held` has true where it was switched on here.

  private fun dndOn(context: Context, held: JSONObject): Boolean {
    val manager = context.getSystemService(NotificationManager::class.java)
    if (!manager.isNotificationPolicyAccessGranted) return false
    // The person's own: not touched, now or in the morning.
    if (manager.currentInterruptionFilter != NotificationManager.INTERRUPTION_FILTER_ALL) return true
    val was = manager.notificationPolicy
    held.put("calls", was.priorityCategories).put("from", was.priorityCallSenders).put("texts", was.priorityMessageSenders).put("unseen", was.suppressedVisualEffects)
    // Favourites may call, whoever calls twice in a row gets through, and alarms and music are heard.
    var heard = Policy.PRIORITY_CATEGORY_CALLS or Policy.PRIORITY_CATEGORY_REPEAT_CALLERS
    if (Build.VERSION.SDK_INT >= 28) heard = heard or Policy.PRIORITY_CATEGORY_ALARMS or Policy.PRIORITY_CATEGORY_MEDIA
    runCatching { manager.notificationPolicy = Policy(heard, Policy.PRIORITY_SENDERS_STARRED, was.priorityMessageSenders, was.suppressedVisualEffects) }
    manager.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY)
    held.put("dnd", true)
    return true
  }

  private fun dndOff(context: Context, held: JSONObject) {
    // A Focus is on: it goes back to the day's own when that ends.
    if (FocusModes.takesNight(context, held)) return
    val manager = context.getSystemService(NotificationManager::class.java)
    if (!manager.isNotificationPolicyAccessGranted) return
    if (manager.currentInterruptionFilter == NotificationManager.INTERRUPTION_FILTER_PRIORITY) manager.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALL)
    // What may be heard was changed for the whole phone; from Android 15 on it is this app's own.
    if (held.has("calls")) runCatching { manager.notificationPolicy = Policy(held.getInt("calls"), held.getInt("from"), held.getInt("texts"), held.getInt("unseen")) }
  }

  private fun dimNow(context: Context) = LockScreenService.instance?.dim?.on ?: (prefs(context).getString(DIM, null) == "on")
  private fun dim(context: Context, to: Boolean) {
    LockScreenService.instance?.dim?.switch(to) ?: prefs(context).edit().putString(DIM, if (to) "on" else "off").apply()
  }

  private fun dimOn(context: Context, held: JSONObject): Boolean {
    if (!dimNow(context)) {
      dim(context, true)
      held.put("dim", true)
    }
    return true
  }

  private fun dimOff(context: Context, @Suppress("UNUSED_PARAMETER") held: JSONObject) {
    if (dimNow(context)) dim(context, false)
  }

  private fun darkOn(context: Context, held: JSONObject): Boolean {
    val was = prefs(context).getString(THEME, null) ?: "auto"
    if (was != "dark") {
      prefs(context).edit().putString(THEME, "dark").apply()
      held.put("theme", was).put("dark", true)
    }
    return true
  }

  private fun darkOff(context: Context, held: JSONObject) {
    if (prefs(context).getString(THEME, null) == "dark") prefs(context).edit().putString(THEME, held.optString("theme", "auto")).apply()
  }

  private fun alarm(context: Context, at: Long?) {
    val alarms = context.getSystemService(AlarmManager::class.java)
    val intent = PendingIntent.getBroadcast(
      context, 0, Intent(context, ControlCenterReceiver::class.java).setAction(RING), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
    if (at == null) return alarms.cancel(intent)
    runCatching {
      if (ControlCenterReminders.exact(context)) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent)
      else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent)
    }
  }
}
