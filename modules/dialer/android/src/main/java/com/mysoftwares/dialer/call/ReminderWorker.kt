package com.mysoftwares.dialer.call

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.app.NotificationCompat
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import com.mysoftwares.dialer.DialUtils
import com.mysoftwares.dialer.DialerActivity
import com.mysoftwares.dialer.R
import java.util.concurrent.TimeUnit

/** "Remind me" on the incoming-call screen: a call-back notification after the chosen delay. */
class ReminderWorker(ctx: Context, params: WorkerParameters) : Worker(ctx, params) {
    override fun doWork(): Result {
        show(applicationContext, inputData.getString(KEY_NUMBER).orEmpty(), inputData.getString(KEY_NAME))
        return Result.success()
    }

    companion object {
        private const val CHANNEL = "reminders"
        private const val KEY_NUMBER = "number"
        private const val KEY_NAME = "name"

        fun schedule(ctx: Context, number: String, name: String?, minutes: Long) {
            val request = OneTimeWorkRequestBuilder<ReminderWorker>()
                .setInitialDelay(minutes, TimeUnit.MINUTES)
                .setInputData(workDataOf(KEY_NUMBER to number, KEY_NAME to name))
                .build()
            WorkManager.getInstance(ctx).enqueue(request)
        }

        private fun show(ctx: Context, number: String, name: String?) {
            if (number.isBlank()) return
            val nm = ctx.getSystemService(NotificationManager::class.java)
            nm.createNotificationChannel(NotificationChannel(CHANNEL, ctx.getString(R.string.dialer_reminders_channel), NotificationManager.IMPORTANCE_HIGH))
            val who = name ?: DialUtils.format(number)
            val id = 3000 + (number.hashCode() and 0x7fff)
            val open = PendingIntent.getActivity(
                ctx, id,
                Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", number, null)).setClass(ctx, DialerActivity::class.java)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
            )
            val callBack = PendingIntent.getBroadcast(
                ctx, id,
                Intent(ctx, CallActionReceiver::class.java).setAction(MissedCallNotifier.ACTION_CALL_BACK)
                    .putExtra(MissedCallNotifier.EXTRA_NUMBER, number).putExtra(CallActionReceiver.EXTRA_NOTIFICATION, id),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
            )
            val b = NotificationCompat.Builder(ctx, CHANNEL)
                .setSmallIcon(R.drawable.dialer_ic_stat_call)
                .setContentTitle(ctx.getString(R.string.dialer_reminder_title_fmt, who))
                .setContentText(ctx.getString(R.string.dialer_reminder_text))
                .setCategory(NotificationCompat.CATEGORY_REMINDER)
                .setAutoCancel(true)
                .setContentIntent(open)
                .addAction(0, ctx.getString(R.string.dialer_call_back), callBack)
            LockScreenPrivacy.apply(ctx, b, CHANNEL, ctx.getString(R.string.dialer_reminders_channel))
            runCatching { nm.notify(id, b.build()) }
        }
    }
}
