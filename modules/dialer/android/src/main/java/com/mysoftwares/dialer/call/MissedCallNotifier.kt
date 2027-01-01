package com.mysoftwares.dialer.call

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.app.NotificationCompat
import com.mysoftwares.dialer.DialUtils
import com.mysoftwares.dialer.DialerActivity
import com.mysoftwares.dialer.R

/** "Missed call" notification with Call back / Message actions. */
object MissedCallNotifier {
    private const val CHANNEL = "missed_calls"
    const val ACTION_CALL_BACK = "com.mysoftwares.dialer.CALL_BACK"
    const val ACTION_REMIND = "com.mysoftwares.dialer.REMIND_LATER"
    const val EXTRA_NUMBER = "number"
    const val EXTRA_NAME = "name"
    const val REMIND_MINUTES = 15L

    /** One for each caller, however the number is written. */
    fun idFor(number: String) = 1000 + ((FocusMode.keyOf(number) ?: number).hashCode() and 0x7fff)

    /** Talked to since, or called back: nothing is missed of that one any more. */
    fun done(ctx: Context, number: String) {
        if (number.isNotBlank()) runCatching { ctx.getSystemService(NotificationManager::class.java).cancel(idFor(number)) }
    }

    /** The missed calls were looked at in the Phone app. */
    fun seen(ctx: Context) = runCatching {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        nm.activeNotifications.filter { it.notification.channelId == CHANNEL }.forEach { nm.cancel(it.tag, it.id) }
    }

    fun show(ctx: Context, number: String, name: String?) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(
            NotificationChannel(CHANNEL, ctx.getString(R.string.dialer_missed_calls_channel), NotificationManager.IMPORTANCE_HIGH)
        )
        val who = name ?: DialUtils.format(number).ifBlank { ctx.getString(R.string.dialer_private_number) }
        val id = idFor(number)
        val open = PendingIntent.getActivity(
            ctx, id,
            Intent(ctx, DialerActivity::class.java).putExtra(DialerActivity.EXTRA_TAB, DialerActivity.TAB_MISSED)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val b = NotificationCompat.Builder(ctx, CHANNEL)
            .setSmallIcon(R.drawable.dialer_ic_stat_call)
            .setContentTitle(ctx.getString(R.string.dialer_missed_call))
            .setContentText(who)
            .setCategory(NotificationCompat.CATEGORY_MISSED_CALL)
            .setAutoCancel(true)
            .setContentIntent(open)
        if (number.isNotBlank()) {
            b.addAction(
                0, ctx.getString(R.string.dialer_call_back),
                PendingIntent.getBroadcast(
                    ctx, id,
                    Intent(ctx, CallActionReceiver::class.java).setAction(ACTION_CALL_BACK).putExtra(EXTRA_NUMBER, number),
                    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
                ),
            )
            b.addAction(
                0, ctx.getString(R.string.dialer_remind_15),
                PendingIntent.getBroadcast(
                    ctx, id + 1,
                    Intent(ctx, CallActionReceiver::class.java).setAction(ACTION_REMIND).putExtra(EXTRA_NUMBER, number)
                        .putExtra(EXTRA_NAME, name).putExtra(CallActionReceiver.EXTRA_NOTIFICATION, id),
                    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
                ),
            )
            b.addAction(
                0, ctx.getString(R.string.dialer_message),
                PendingIntent.getActivity(
                    ctx, id,
                    Intent(Intent.ACTION_SENDTO, Uri.fromParts("smsto", number, null)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
                ),
            )
        }
        LockScreenPrivacy.apply(ctx, b, CHANNEL, ctx.getString(R.string.dialer_missed_call))
        runCatching { nm.notify(id, b.build()) } // POST_NOTIFICATIONS may be denied
    }
}
