package com.mysoftwares.dialer.call

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.telecom.Call
import androidx.core.app.NotificationCompat
import com.mysoftwares.dialer.DialUtils
import com.mysoftwares.dialer.R

object CallNotifier {
    private const val CH_INCOMING = "incoming_call"
    private const val CH_ONGOING = "ongoing_call"
    private const val ID = 1

    /** True while the call screen is on show: the ringing notification then stays quiet instead of popping a banner over it. */
    @Volatile var screenShowing = false

    /** True while the call screen is being opened, or has been on show for this call: no banner is wanted then. */
    @Volatile var fullScreen = false

    /** True when it rings on with no screen for it: the person went on with something else, or the screen could not be opened. */
    @Volatile var left = false

    const val ACTION_ANSWER = "com.mysoftwares.dialer.ANSWER"
    const val ACTION_HANGUP = "com.mysoftwares.dialer.HANGUP"
    const val ACTION_SPEAKER = "com.mysoftwares.dialer.SPEAKER"
    const val ACTION_MUTE = "com.mysoftwares.dialer.MUTE"

    fun update(ctx: Context) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        val ui = CallManager.ui.value
        if (ui == null) { fullScreen = false; left = false; nm.cancel(ID); return }

        // Telecom plays the ringtone itself, so the incoming channel must be silent.
        nm.createNotificationChannel(
            NotificationChannel(CH_INCOMING, ctx.getString(R.string.dialer_incoming_channel), NotificationManager.IMPORTANCE_HIGH).apply {
                setSound(null, null); enableVibration(false)
            }
        )
        nm.createNotificationChannel(
            NotificationChannel(CH_ONGOING, ctx.getString(R.string.dialer_ongoing_channel), NotificationManager.IMPORTANCE_LOW)
        )

        val title = ui.name ?: DialUtils.format(ui.number).ifBlank { ctx.getString(R.string.dialer_private_number) }
        val open = PendingIntent.getActivity(
            ctx, 0,
            Intent(ctx, InCallActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val ringing = ui.state == Call.STATE_RINGING
        // The banner is only the way in when the full screen could not be opened.
        val loud = ringing && !screenShowing && !fullScreen
        val b = NotificationCompat.Builder(ctx, if (loud) CH_INCOMING else CH_ONGOING)
            .setSmallIcon(R.drawable.dialer_ic_stat_call)
            .setContentTitle(title)
            .setContentText(ctx.getString(if (ringing) R.string.dialer_incoming_call else R.string.dialer_ongoing_call))
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setOngoing(true)
            .setContentIntent(open)
            .setPriority(if (loud) NotificationCompat.PRIORITY_HIGH else NotificationCompat.PRIORITY_LOW)
        // For the launcher's call pill: it stays away while the call screen is in front, or about to be.
        b.addExtras(android.os.Bundle().apply {
            putBoolean("pt.ringing", ringing)
            putBoolean("pt.left", ringing && left)
            putBoolean("pt.screenShowing", screenShowing)
        })
        if (ringing) {
            if (loud) b.setFullScreenIntent(open, true)
            b.addAction(0, ctx.getString(R.string.dialer_decline), action(ctx, ACTION_HANGUP, 1))
            b.addAction(
                0, ctx.getString(R.string.dialer_answer),
                PendingIntent.getActivity(
                    ctx, 2,
                    Intent(ctx, InCallActivity::class.java)
                        .putExtra(InCallActivity.EXTRA_ANSWER, true)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
                    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
                ),
            )
        } else {
            // Live timer once connected.
            if (ui.state == Call.STATE_ACTIVE && ui.connectTimeMs > 0) {
                b.setUsesChronometer(true).setWhen(ui.connectTimeMs).setShowWhen(true)
            }
            b.addAction(0, ctx.getString(R.string.dialer_hang_up), action(ctx, ACTION_HANGUP, 1))
            b.addAction(0, ctx.getString(R.string.dialer_speaker), action(ctx, ACTION_SPEAKER, 3))
            val muted = CallManager.audio.value?.isMuted == true
            b.addAction(0, ctx.getString(if (muted) R.string.dialer_unmute else R.string.dialer_mute), action(ctx, ACTION_MUTE, 4))
        }
        runCatching { nm.notify(ID, b.build()) } // POST_NOTIFICATIONS may be denied
    }

    private fun action(ctx: Context, action: String, req: Int) = PendingIntent.getBroadcast(
        ctx, req,
        Intent(ctx, CallActionReceiver::class.java).setAction(action),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
}
