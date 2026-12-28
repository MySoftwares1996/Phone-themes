package com.mysoftwares.dialer.call

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.telecom.CallAudioState
import androidx.core.app.NotificationManagerCompat
import com.mysoftwares.dialer.call.Dialing

class CallActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            CallNotifier.ACTION_ANSWER -> CallManager.answer()
            CallNotifier.ACTION_HANGUP -> CallManager.hangUp()
            CallNotifier.ACTION_SPEAKER -> {
                val route = CallManager.audio.value?.route
                CallManager.setRoute(
                    if (route == CallAudioState.ROUTE_SPEAKER) CallAudioState.ROUTE_EARPIECE else CallAudioState.ROUTE_SPEAKER
                )
            }
            CallNotifier.ACTION_MUTE -> CallManager.setMuted(CallManager.audio.value?.isMuted != true)
            MissedCallNotifier.ACTION_REMIND -> {
                val number = intent.getStringExtra(MissedCallNotifier.EXTRA_NUMBER).orEmpty()
                NotificationManagerCompat.from(context).cancel(intent.getIntExtra(EXTRA_NOTIFICATION, MissedCallNotifier.idFor(number)))
                ReminderWorker.schedule(context, number, intent.getStringExtra(MissedCallNotifier.EXTRA_NAME), MissedCallNotifier.REMIND_MINUTES)
            }
            MissedCallNotifier.ACTION_CALL_BACK -> {
                val number = intent.getStringExtra(MissedCallNotifier.EXTRA_NUMBER).orEmpty()
                NotificationManagerCompat.from(context).cancel(intent.getIntExtra(EXTRA_NOTIFICATION, MissedCallNotifier.idFor(number)))
                Dialing.place(context, number)
            }
        }
    }

    companion object {
        const val EXTRA_NOTIFICATION = "notification_id"
    }
}
