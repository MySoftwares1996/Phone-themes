package expo.modules.launcherkit

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject

/** Reminders: kept in the Control Center's store, rung by Android's alarm clock service. */
object ControlCenterReminders {
  private const val RING = "expo.modules.launcherkit.RING"
  private const val DONE = "expo.modules.launcherkit.DONE"
  private const val SNOOZE = "expo.modules.launcherkit.SNOOZE"
  private const val ID = "id"
  private const val SNOOZE_MS = 10 * 60_000L
  private const val EARLY_MS = 5_000L

  fun exact(context: Context): Boolean =
    Build.VERSION.SDK_INT < 31 || context.getSystemService(AlarmManager::class.java).canScheduleExactAlarms()

  fun notifyAllowed(context: Context): Boolean =
    Build.VERSION.SDK_INT < 24 || context.getSystemService(NotificationManager::class.java).areNotificationsEnabled()

  private fun load(context: Context): MutableList<JSONObject> {
    val saved = runCatching { JSONArray(ControlCenterStore.of(context).read("reminders") ?: "[]") }.getOrDefault(JSONArray())
    return (0 until saved.length()).mapNotNull { saved.optJSONObject(it) }.toMutableList()
  }

  private fun store(context: Context, all: List<JSONObject>) =
    ControlCenterStore.of(context).write("reminders", JSONArray(all).toString())

  private fun due(r: JSONObject): Long? = if (r.isNull("dueAt")) null else r.optLong("dueAt")

  @Synchronized
  fun all(context: Context): String = JSONArray(load(context)).toString()

  /** A new reminder has id 0 and is given the next free one. */
  @Synchronized
  fun save(context: Context, json: String) {
    val r = JSONObject(json)
    val all = load(context)
    if (r.optInt(ID) == 0) r.put(ID, (all.maxOfOrNull { it.optInt(ID) } ?: 0) + 1)
    all.removeAll { it.optInt(ID) == r.optInt(ID) }
    all.add(r)
    store(context, all)
    dismiss(context, r.optInt(ID))
    set(context, r)
  }

  /** "delete", "done", "snooze", or "acknowledge" (Done on the notification: a repeating one just goes on). */
  @Synchronized
  fun change(context: Context, action: String, id: Int) {
    val all = load(context)
    val r = all.firstOrNull { it.optInt(ID) == id } ?: return
    dismiss(context, id)
    when (action) {
      "delete" -> all.remove(r)
      "done" -> r.put("done", true).put("dueAt", JSONObject.NULL)
      "snooze" -> r.put("done", false).put("dueAt", System.currentTimeMillis() + SNOOZE_MS)
      "acknowledge" -> if (r.optString("repeat", "none") == "none") r.put("done", true).put("dueAt", JSONObject.NULL)
    }
    store(context, all)
    if (action == "delete") cancel(context, id) else set(context, r)
  }

  /** Rings only if it is due, so an alarm and a catch-up at the same moment ring once. */
  @Synchronized
  fun ring(context: Context, id: Int) {
    val now = System.currentTimeMillis()
    val all = load(context)
    val r = all.firstOrNull { it.optInt(ID) == id } ?: return
    val at = due(r)
    if (r.optBoolean("done") || at == null || at > now + EARLY_MS) return
    show(context, r)
    val next = ControlCenterSchedule.nextAfter(r.optLong("startAt"), r.optString("repeat", "none"), now + EARLY_MS)
    r.put("dueAt", next ?: JSONObject.NULL)
    store(context, all)
    set(context, r)
  }

  /** After a restart or a clock change, and when the list is opened: ring what was missed and set the rest again. */
  @Synchronized
  fun restore(context: Context) {
    val now = System.currentTimeMillis()
    for (r in load(context)) {
      val at = due(r) ?: continue
      if (r.optBoolean("done")) continue
      if (at <= now) ring(context, r.optInt(ID)) else set(context, r)
    }
  }

  private fun alarm(context: Context, id: Int): PendingIntent = PendingIntent.getBroadcast(
    context, id,
    Intent(context, ControlCenterReceiver::class.java).setAction(RING).putExtra(ID, id),
    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
  )

  private fun set(context: Context, r: JSONObject) {
    val at = due(r)
    val id = r.optInt(ID)
    if (r.optBoolean("done") || at == null) return cancel(context, id)
    val alarms = context.getSystemService(AlarmManager::class.java)
    runCatching {
      if (exact(context)) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, alarm(context, id))
      // Without the permission Android may deliver this some minutes late.
      else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, alarm(context, id))
    }
  }

  private fun cancel(context: Context, id: Int) = context.getSystemService(AlarmManager::class.java).cancel(alarm(context, id))

  private fun dismiss(context: Context, id: Int) =
    context.getSystemService(NotificationManager::class.java).cancel("reminder", id)

  private fun builder(context: Context, channel: String, name: String, importance: Int, title: String, text: String): Notification.Builder {
    val manager = context.getSystemService(NotificationManager::class.java)
    val builder = if (Build.VERSION.SDK_INT >= 26) {
      manager.createNotificationChannel(NotificationChannel(channel, name, importance))
      Notification.Builder(context, channel)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(context).setDefaults(Notification.DEFAULT_ALL)
    }
    context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
      builder.setContentIntent(PendingIntent.getActivity(context, 0, it, PendingIntent.FLAG_IMMUTABLE))
    }
    return builder
      .setSmallIcon(context.applicationInfo.icon)
      .setContentTitle(title)
      .setContentText(text)
      .setStyle(Notification.BigTextStyle().bigText(text))
      .setVisibility(Notification.VISIBILITY_PRIVATE)
      .setAutoCancel(true)
  }

  private fun show(context: Context, r: JSONObject) {
    val id = r.optInt(ID)
    val priority = r.optString("priority", "normal")
    val importance = when (priority) { "high" -> 4; "low" -> 2; else -> 3 } // NotificationManager.IMPORTANCE_*
    val name = when (priority) { "high" -> "Reminders: high"; "low" -> "Reminders: low"; else -> "Reminders" }
    fun action(label: String, action: String, code: Int): Notification.Action {
      val intent = PendingIntent.getBroadcast(
        context, id * 10 + code,
        Intent(context, ControlCenterReceiver::class.java).setAction(action).putExtra(ID, id),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
      )
      @Suppress("DEPRECATION")
      return Notification.Action.Builder(0, label, intent).build()
    }
    val notification = builder(context, "cc_reminders_$priority", name, importance, r.optString("title"), r.optString("note"))
      .addAction(action("Done", DONE, 1))
      .addAction(action("Snooze 10 min", SNOOZE, 2))
      .build()
    runCatching { context.getSystemService(NotificationManager::class.java).notify("reminder", id, notification) }
  }

  /** A rule asked to be told about this notification. */
  fun alert(context: Context, id: Int, appName: String, title: String) {
    val notification = builder(context, "cc_alerts", "Rule alerts", 4, "Important from $appName", title).build()
    runCatching { context.getSystemService(NotificationManager::class.java).notify("alert", id, notification) }
  }

  fun received(context: Context, intent: Intent) {
    val id = intent.getIntExtra(ID, 0)
    when (intent.action) {
      RING -> ring(context, id)
      DONE -> change(context, "acknowledge", id)
      SNOOZE -> change(context, "snooze", id)
      Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED, Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED,
      "android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED",
      -> restore(context)
    }
  }
}

/** Alarms, the buttons on a reminder, and the moments Android forgets or shifts alarms. */
class ControlCenterReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val pending: PendingResult? = goAsync()
    val app = context.applicationContext
    Thread {
      try {
        ControlCenterReminders.received(app, intent)
        NightRoutine.look(app)
        FocusModes.look(app)
      } catch (e: Exception) {
        android.util.Log.w("PhoneThemes", "Reminder failed: ${e.javaClass.simpleName}")
      } finally {
        pending?.finish()
      }
    }.start()
  }
}
