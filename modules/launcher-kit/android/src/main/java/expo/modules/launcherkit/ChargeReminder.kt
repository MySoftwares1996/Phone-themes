package expo.modules.launcherkit

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.Build
import android.widget.Toast

/**
 * One note to unplug when the battery reaches 80% on the charger, once for each time it is plugged in. Switched on
 * in the launcher's Settings; runs from the accessibility service, so it works with the app closed.
 */
class ChargeReminder(private val context: Context) : BroadcastReceiver() {
  private var said = false

  override fun onReceive(c: Context?, intent: Intent?) {
    intent ?: return
    if (intent.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) == 0) {
      said = false
      return
    }
    val on = context.getSharedPreferences("launcher_kit", Context.MODE_PRIVATE).getString("setting:chargeReminder", null) == "on"
    val level = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
    val scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, 100)
    if (!on || said || level < 0 || scale <= 0) return
    val percent = level * 100 / scale
    // Plugged in when already well past it: the person has chosen to fill up.
    if (percent < AT) return
    said = true
    if (percent <= AT + 2) runCatching { tell(percent) }.onFailure { android.util.Log.w("PhoneThemes", "Charge reminder failed: ${it.javaClass.simpleName}") }
  }

  private fun tell(percent: Int) {
    val words = "Battery at $percent%. Unplug now to be gentle on it."
    val notes = context.getSystemService(NotificationManager::class.java)
    // Notifications turned off for the app: said on screen instead.
    if (!notes.areNotificationsEnabled()) {
      Toast.makeText(context, words, Toast.LENGTH_LONG).show()
      return
    }
    val builder = if (Build.VERSION.SDK_INT >= 26) {
      notes.createNotificationChannel(NotificationChannel(CHANNEL, "Charge reminder", NotificationManager.IMPORTANCE_HIGH))
      android.app.Notification.Builder(context, CHANNEL)
    } else {
      @Suppress("DEPRECATION")
      android.app.Notification.Builder(context)
    }
    notes.notify(ID, builder.setSmallIcon(android.R.drawable.ic_lock_idle_charging).setContentTitle("Charged to $percent%").setContentText(words).setAutoCancel(true).build())
  }

  fun register() = context.registerReceiver(this, IntentFilter(Intent.ACTION_BATTERY_CHANGED))

  private companion object {
    const val AT = 80
    const val CHANNEL = "charge_reminder"
    const val ID = 4800
  }
}
