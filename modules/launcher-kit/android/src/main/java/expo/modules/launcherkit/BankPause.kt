package expo.modules.launcherkit

import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.provider.Settings
import android.util.Log

/**
 * Bank mode by itself. Banking apps refuse to run while an accessibility switch is on, so the launcher's goes off as
 * one opens, and on again back on the home screen or as the screen goes off. Switching it on again needs
 * WRITE_SECURE_SETTINGS, which only a computer can give, once:
 *   adb shell pm grant com.phonethemes.launcher android.permission.WRITE_SECURE_SETTINGS
 * Without it nothing here does anything.
 */
object BankPause {
  private const val TAG = "PhoneThemes"
  private const val PAUSED = "bankPaused"
  private var screenOff: BroadcastReceiver? = null

  private fun prefs(context: Context) = context.getSharedPreferences("launcher_kit", Context.MODE_PRIVATE)

  fun allowed(context: Context) =
    context.checkSelfPermission("android.permission.WRITE_SECURE_SETTINGS") == PackageManager.PERMISSION_GRANTED

  private fun isBank(packageName: String): Boolean {
    val kind = ControlCenterClassifier.appKind(packageName)
    if (kind == "banking" || kind == "payments") return true
    // A power bank's app is no bank.
    val name = packageName.lowercase().replace("powerbank", "").replace("power_bank", "")
    return listOf("bank", "yono", ".upi", "imobile").any { it in name }
  }

  /** A window of [packageName] came to the front. */
  fun opened(service: LockScreenService, packageName: String) {
    if (!isBank(packageName) || !allowed(service)) return
    val app = service.applicationContext
    prefs(app).edit().putBoolean(PAUSED, true).apply()
    // With the service off nothing tells the launcher the screen went off, and the theme's lock screen needs it back.
    if (screenOff == null) {
      screenOff = object : BroadcastReceiver() {
        override fun onReceive(c: Context?, intent: Intent?) = resume(app)
      }.also { app.registerReceiver(it, IntentFilter(Intent.ACTION_SCREEN_OFF)) }
    }
    service.disableSelf()
  }

  /** The Bank mode button's second tap. False without the permission: only Android's Settings can do it then. */
  fun turnOn(context: Context): Boolean {
    if (!allowed(context)) return false
    prefs(context).edit().putBoolean(PAUSED, true).apply()
    resume(context)
    // resume() clears the mark only when the switch was really written.
    return !prefs(context).getBoolean(PAUSED, false)
  }

  /** Back on, when it was this that switched it off. */
  fun resume(context: Context) {
    // Without the permission the mark is kept, for when the setup has finished.
    if (!prefs(context).getBoolean(PAUSED, false) || !allowed(context)) return
    runCatching {
      run {
        val resolver = context.contentResolver
        val me = ComponentName(context, LockScreenService::class.java)
        val on = Settings.Secure.getString(resolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES)
          .orEmpty().split(':').filter { it.isNotBlank() && ComponentName.unflattenFromString(it) != me }
        Settings.Secure.putString(resolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES, (on + me.flattenToString()).joinToString(":"))
        Settings.Secure.putInt(resolver, Settings.Secure.ACCESSIBILITY_ENABLED, 1)
      }
      prefs(context).edit().remove(PAUSED).apply()
      screenOff?.let { context.applicationContext.unregisterReceiver(it) }
      screenOff = null
    }.onFailure { Log.w(TAG, "Bank mode: could not switch back on: ${it.javaClass.simpleName}") }
  }
}
