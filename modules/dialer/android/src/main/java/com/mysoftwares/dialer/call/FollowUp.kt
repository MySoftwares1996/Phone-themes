package com.mysoftwares.dialer.call

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationCompat
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import android.text.format.DateUtils
import com.mysoftwares.dialer.DialUtils
import com.mysoftwares.dialer.DialerActivity
import com.mysoftwares.dialer.R
import com.mysoftwares.dialer.data.AppPrefs
import com.mysoftwares.dialer.data.Repository
import kotlinx.coroutines.runBlocking
import java.util.Calendar
import java.util.concurrent.TimeUnit

/** One entry of the call log, reduced to what the follow-up check needs. */
data class LoggedCall(val number: String, val type: Int, val date: Long)

/** A person who called, was missed, and has not been called back or answered since. */
data class Pending(val number: String, val missedCount: Int, val lastMissed: Long)

object FollowUp {
    const val TYPE_INCOMING = 1
    const val TYPE_OUTGOING = 2
    const val TYPE_MISSED = 3
    /** Answered on another device. */
    const val TYPE_ELSEWHERE = 7
    const val DIGEST_HOUR = 9
    private const val DAY_MS = 24 * 60 * 60 * 1000L

    /**
     * Numbers whose newest missed call (inside the window) is newer than any call we made to them or answered.
     * Newest first. Private numbers (no digits) are skipped, since they cannot be called back.
     */
    fun pending(calls: List<LoggedCall>, now: Long, windowMs: Long = DAY_MS): List<Pending> {
        val byKey = calls.filter { FocusMode.keyOf(it.number) != null }.groupBy { FocusMode.keyOf(it.number)!! }
        return byKey.values.mapNotNull { list ->
            val missed = list.filter { it.type == TYPE_MISSED && now - it.date <= windowMs }
            if (missed.isEmpty()) return@mapNotNull null
            val lastMissed = missed.maxOf { it.date }
            val handled = list.filter { it.type == TYPE_OUTGOING || it.type == TYPE_INCOMING || it.type == TYPE_ELSEWHERE }.maxOfOrNull { it.date }
            if (handled != null && handled >= lastMissed) null
            else Pending(missed.first().number, missed.size, lastMissed)
        }.sortedByDescending { it.lastMissed }
    }
}

/** Once a morning: one notification listing who you have not called back. */
class DigestWorker(ctx: Context, params: WorkerParameters) : Worker(ctx, params) {
    override fun doWork(): Result {
        val ctx = applicationContext
        if (!AppPrefs.missedDigest(ctx)) return Result.success()
        val roles = ctx.getSystemService(android.app.role.RoleManager::class.java)
        if (roles == null || !roles.isRoleHeld(android.app.role.RoleManager.ROLE_DIALER)) return Result.success()
        runCatching {
            val now = System.currentTimeMillis()
            val calls = runBlocking { Repository.recents(ctx, 300) }.map { LoggedCall(it.number, it.type, it.date) }
            val pending = FollowUp.pending(calls, now)
            if (pending.isNotEmpty()) show(ctx, pending)
        }
        return Result.success()
    }

    companion object {
        private const val CHANNEL = "missed_digest"
        private const val ID = 4000
        private const val WORK = "missed-digest"

        /** A call is over: who was called back, or has been talked to, goes from the list that is still there. */
        fun again(ctx: Context) {
            val nm = ctx.getSystemService(NotificationManager::class.java)
            if (runCatching { nm.activeNotifications.none { it.id == ID } }.getOrDefault(true)) return
            runCatching {
                val calls = runBlocking { Repository.recents(ctx, 300) }.map { LoggedCall(it.number, it.type, it.date) }
                val pending = FollowUp.pending(calls, System.currentTimeMillis())
                if (pending.isEmpty()) nm.cancel(ID) else show(ctx, pending)
            }
        }

        /** "yesterday, 8:12 pm": without it a call of the evening before looked like one of this morning. */
        private fun whenOf(ctx: Context, at: Long): String {
            val time = DateUtils.formatDateTime(ctx, at, DateUtils.FORMAT_SHOW_TIME)
            return if (DateUtils.isToday(at)) "today, $time" else if (DateUtils.isToday(at + DateUtils.DAY_IN_MILLIS)) "yesterday, $time"
            else DateUtils.formatDateTime(ctx, at, DateUtils.FORMAT_SHOW_DATE or DateUtils.FORMAT_SHOW_TIME or DateUtils.FORMAT_ABBREV_MONTH)
        }

        private fun show(ctx: Context, pending: List<Pending>) {
            val lines = pending.take(6).map { p ->
                val who = runBlocking { Repository.lookupName(ctx, p.number) } ?: DialUtils.format(p.number)
                who to "$who \u00b7 ${whenOf(ctx, p.lastMissed)}" + if (p.missedCount > 1) " (${p.missedCount} times)" else ""
            }
            val more = pending.size - lines.size
            val text = if (pending.size == 1) lines[0].second
            else lines.take(3).joinToString(", ") { it.first } + if (pending.size > 3) " and ${pending.size - 3} more" else ""
            val all = lines.joinToString("\n") { it.second } + if (more > 0) "\nand $more more" else ""
            val nm = ctx.getSystemService(NotificationManager::class.java)
            nm.createNotificationChannel(NotificationChannel(CHANNEL, ctx.getString(R.string.dialer_digest_channel), NotificationManager.IMPORTANCE_DEFAULT))
            val open = PendingIntent.getActivity(
                ctx, ID,
                Intent(ctx, DialerActivity::class.java).putExtra(DialerActivity.EXTRA_TAB, DialerActivity.TAB_MISSED)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
            )
            val b = NotificationCompat.Builder(ctx, CHANNEL)
                .setSmallIcon(R.drawable.dialer_ic_stat_call)
                .setContentTitle(ctx.resources.getQuantityString(R.plurals.dialer_digest_title, pending.size, pending.size))
                .setContentText(text)
                .setStyle(NotificationCompat.BigTextStyle().bigText(all))
                .setAutoCancel(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(open)
            LockScreenPrivacy.apply(ctx, b, CHANNEL, ctx.getString(R.string.dialer_digest_channel))
            runCatching { nm.notify(ID, b.build()) } // POST_NOTIFICATIONS may be denied
        }

        /** Runs every day at [FollowUp.DIGEST_HOUR]:00; scheduling again keeps the existing timetable. */
        fun schedule(ctx: Context) {
            val c = Calendar.getInstance().apply {
                set(Calendar.HOUR_OF_DAY, FollowUp.DIGEST_HOUR); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0)
                if (timeInMillis <= System.currentTimeMillis()) add(Calendar.DAY_OF_YEAR, 1)
            }
            val request = PeriodicWorkRequestBuilder<DigestWorker>(1, TimeUnit.DAYS)
                .setInitialDelay(c.timeInMillis - System.currentTimeMillis(), TimeUnit.MILLISECONDS)
                .build()
            WorkManager.getInstance(ctx).enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.KEEP, request)
        }
    }
}
