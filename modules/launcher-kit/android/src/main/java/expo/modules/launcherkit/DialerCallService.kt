package expo.modules.launcherkit

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Person
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.os.Build
import android.telecom.Call
import android.telecom.CallAudioState
import android.telecom.InCallService

/**
 * Android binds this while Phone Themes is the default phone app, and hands
 * it every call. It shows the glass call screen (DialerActivity); an
 * incoming call also gets a full-screen notification with Answer and Decline,
 * so it shows over the lock screen and other apps. Android plays the ringtone.
 */
class DialerCallService : InCallService() {
  override fun onCreate() {
    super.onCreate()
    CallManager.service = this
  }

  override fun onDestroy() {
    if (CallManager.service === this) CallManager.service = null
    super.onDestroy()
  }

  override fun onCallAdded(call: Call) {
    super.onCallAdded(call)
    CallManager.add(call)
    call.registerCallback(ringingWatcher)
    if (CallManager.hasRinging()) {
      showIncoming(call)
      // Also open the call screen straight away (Telecom binds this service, so Android allows the start). A
      // full-screen notification alone is not enough: Android shows it only as a banner while an app (the theme's
      // lock screen) fills the screen, and drops it silently when notifications are off for this app.
      openCallScreen(this)
    } else openCallScreen(this)
  }

  override fun onCallRemoved(call: Call) {
    super.onCallRemoved(call)
    call.unregisterCallback(ringingWatcher)
    CallManager.remove(call)
    if (!CallManager.hasRinging()) cancelIncoming(this)
  }

  @Deprecated("Deprecated in Java")
  override fun onCallAudioStateChanged(audioState: CallAudioState?) {
    CallManager.changed()
  }

  /** Answered elsewhere (headset, notification): drop the ringing notification. */
  private val ringingWatcher = object : Call.Callback() {
    override fun onStateChanged(call: Call, state: Int) {
      if (state != Call.STATE_RINGING && !CallManager.hasRinging()) cancelIncoming(this@DialerCallService)
    }
  }

  private fun showIncoming(call: Call) {
    val nm = getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      nm.createNotificationChannel(
        NotificationChannel(CHANNEL, "Incoming calls", NotificationManager.IMPORTANCE_HIGH).apply {
          // Android's Telecom plays the ringtone; the notification itself stays silent.
          setSound(null, null as AudioAttributes?)
        }
      )
    }
    val name = CallManager.nameOf(this, call) ?: CallManager.numberOf(call).ifBlank { "Unknown" }
    val screen = PendingIntent.getActivity(
      this, 1, callScreenIntent(this), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    val answer = PendingIntent.getActivity(
      this, 2, callScreenIntent(this).putExtra(DialerActivity.EXTRA_ANSWER, true),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    val decline = PendingIntent.getBroadcast(
      this, 3, Intent(this, CallActionReceiver::class.java).setAction(CallActionReceiver.ACTION_DECLINE),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    val builder = (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(this, CHANNEL)
    else @Suppress("DEPRECATION") Notification.Builder(this))
      .setSmallIcon(android.R.drawable.sym_call_incoming)
      .setColor(0xFF1FA83F.toInt())
      .setContentTitle(name)
      .setContentText("Incoming call")
      .setCategory(Notification.CATEGORY_CALL)
      .setOngoing(true)
      .setContentIntent(screen)
      .setFullScreenIntent(screen, true)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      builder.setStyle(Notification.CallStyle.forIncomingCall(Person.Builder().setName(name).build(), decline, answer))
    } else {
      builder.addAction(Notification.Action.Builder(null, "Decline", decline).build())
      builder.addAction(Notification.Action.Builder(null, "Answer", answer).build())
    }
    try {
      if (!nm.areNotificationsEnabled()) openCallScreen(this)
      nm.notify(NOTIFICATION_ID, builder.build())
    } catch (e: SecurityException) {
      // Notifications not allowed: open the call screen directly.
      openCallScreen(this)
    }
  }

  companion object {
    private const val CHANNEL = "incoming_calls"
    private const val NOTIFICATION_ID = 4801

    fun callScreenIntent(context: Context): Intent =
      Intent(context, DialerActivity::class.java)
        .putExtra(DialerActivity.EXTRA_CALL, true)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)

    fun openCallScreen(context: Context) {
      try {
        context.startActivity(callScreenIntent(context))
      } catch (e: Exception) {
        // Android refused a start from the background; the notification covers it.
      }
    }

    fun cancelIncoming(context: Context) {
      context.getSystemService(NotificationManager::class.java).cancel(NOTIFICATION_ID)
    }
  }
}
