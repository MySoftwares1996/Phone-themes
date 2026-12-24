package com.mysoftwares.controlcenter.system

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationManagerCompat
import com.mysoftwares.controlcenter.R
import com.mysoftwares.controlcenter.data.Reminder
import com.mysoftwares.controlcenter.data.ReminderDao
import com.mysoftwares.controlcenter.data.Repeat
import com.mysoftwares.controlcenter.domain.SNOOZE_MS
import com.mysoftwares.controlcenter.domain.afterRinging
import dagger.hilt.android.AndroidEntryPoint
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/** Saves reminders and keeps their alarms in step with them. */
@Singleton
class Reminders @Inject constructor(
    @ApplicationContext private val context: Context,
    private val dao: ReminderDao,
) {
    private val alarms = context.getSystemService(AlarmManager::class.java)
    private val ringing = Mutex()

    fun exact(): Boolean = Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms()

    suspend fun save(reminder: Reminder) {
        val id = dao.save(reminder)
        set(reminder.copy(id = if (reminder.id == 0L) id else reminder.id))
    }

    suspend fun delete(id: Long) {
        cancel(id)
        dao.delete(id)
    }

    suspend fun complete(id: Long) {
        val r = dao.byId(id) ?: return
        cancel(id)
        dao.save(r.copy(done = true, dueAt = null))
    }

    suspend fun snooze(id: Long, now: Long = System.currentTimeMillis()) {
        val r = dao.byId(id) ?: return
        NotificationManagerCompat.from(context).cancel(Notify.REMINDER, id.toInt())
        save(r.copy(done = false, dueAt = now + SNOOZE_MS))
    }

    /** "Done" on the notification: ends a one-time reminder; a repeating one just goes on. */
    suspend fun acknowledge(id: Long) {
        val r = dao.byId(id) ?: return
        NotificationManagerCompat.from(context).cancel(Notify.REMINDER, id.toInt())
        if (r.repeat == Repeat.NONE) complete(id)
    }

    /** Rings only if it is due, so an alarm and a catch-up at the same moment ring once. */
    suspend fun ring(id: Long, now: Long = System.currentTimeMillis()) = ringing.withLock {
        val r = dao.byId(id) ?: return@withLock
        val due = r.dueAt
        if (r.done || due == null || due > now + EARLY_MS) return@withLock
        show(r)
        val next = afterRinging(r, now)
        dao.save(next)
        set(next)
    }

    /** After a restart or a clock change: ring what was missed and set the rest again. */
    suspend fun restore(now: Long = System.currentTimeMillis()) {
        dao.waiting().forEach { if ((it.dueAt ?: return@forEach) <= now) ring(it.id, now) else set(it) }
    }

    private fun show(r: Reminder) {
        fun action(name: String, code: Int) = PendingIntent.getBroadcast(
            context, r.id.toInt() * 10 + code,
            Intent(context, ReminderReceiver::class.java).setAction(name).putExtra(ID, r.id),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val notification = Notify.builder(context, Channels.reminder(r.priority), "REMINDERS", r.title, r.note)
            .addAction(0, context.getString(R.string.done), action(DONE, 1))
            .addAction(0, context.getString(R.string.snooze), action(SNOOZE, 2))
            .build()
        Notify.show(context, Notify.REMINDER, r.id.toInt(), notification)
    }

    private fun alarmIntent(id: Long): PendingIntent = PendingIntent.getBroadcast(
        context, id.toInt(),
        Intent(context, ReminderReceiver::class.java).setAction(RING).putExtra(ID, id),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    private fun set(r: Reminder) {
        val at = r.dueAt
        if (r.done || at == null) return cancel(r.id)
        runCatching {
            if (exact()) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, alarmIntent(r.id))
            // Without the permission Android may deliver this some minutes late.
            else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, alarmIntent(r.id))
        }
    }

    private fun cancel(id: Long) = alarms.cancel(alarmIntent(id))

    companion object {
        const val RING = "com.mysoftwares.controlcenter.RING"
        const val DONE = "com.mysoftwares.controlcenter.DONE"
        const val SNOOZE = "com.mysoftwares.controlcenter.SNOOZE"
        const val ID = "id"
        private const val EARLY_MS = 5_000L
    }
}

/** Runs [work] after onReceive has returned, keeping the process alive until it ends. */
private fun BroadcastReceiver.later(work: suspend () -> Unit) {
    val pending: BroadcastReceiver.PendingResult? = goAsync()
    CoroutineScope(Dispatchers.IO).launch {
        try {
            work()
        } finally {
            pending?.finish()
        }
    }
}

@AndroidEntryPoint
class ReminderReceiver : BroadcastReceiver() {
    @Inject lateinit var reminders: Reminders

    override fun onReceive(context: Context, intent: Intent) {
        val id = intent.getLongExtra(Reminders.ID, 0)
        later {
            when (intent.action) {
                Reminders.RING -> reminders.ring(id)
                Reminders.DONE -> reminders.acknowledge(id)
                Reminders.SNOOZE -> reminders.snooze(id)
            }
        }
    }
}

/** Android forgets alarms on restart and they shift when the clock or time zone changes. */
@AndroidEntryPoint
class RestoreReceiver : BroadcastReceiver() {
    @Inject lateinit var reminders: Reminders

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action in ACTIONS) later { reminders.restore() }
    }

    private companion object {
        val ACTIONS = setOf(
            Intent.ACTION_BOOT_COMPLETED,
            Intent.ACTION_MY_PACKAGE_REPLACED,
            Intent.ACTION_TIME_CHANGED,
            Intent.ACTION_TIMEZONE_CHANGED,
            "android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED",
        )
    }
}
