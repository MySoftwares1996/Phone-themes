package expo.modules.launcherkit

import android.app.admin.DeviceAdminReceiver
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.util.Log

/**
 * Lets the launcher be made the phone's "device owner" (one adb command, see Settings). A device owner may switch off
 * the phone's own status bar and its pull-down panels, which is the only way to stop ColorOS opening its own control
 * centre and notification shade under the theme's. Nothing here runs until the owner is set; the person can release it
 * again from Settings.
 */
class LauncherAdminReceiver : DeviceAdminReceiver() {
  companion object {
    private const val PREFS = "device_owner"
    private const val KEY_BAR_OFF = "bar_off"

    fun component(context: Context) = ComponentName(context, LauncherAdminReceiver::class.java)

    private fun dpm(context: Context) = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager

    /** The launcher is the phone's device owner. */
    fun isOwner(context: Context): Boolean = try {
      dpm(context)?.isDeviceOwnerApp(context.packageName) == true
    } catch (e: Exception) {
      false
    }

    /** What the person chose: the phone's own bar and panels off. Re-applied whenever the app starts. */
    fun wantsBarOff(context: Context): Boolean =
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY_BAR_OFF, false)

    /** Turns the phone's own status bar (and with it its pull-down panels) off or on. False when not the owner. */
    fun setBarOff(context: Context, off: Boolean): Boolean {
      if (!isOwner(context)) return false
      return try {
        val ok = dpm(context)?.setStatusBarDisabled(component(context), off) == true
        if (ok) context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY_BAR_OFF, off).apply()
        Log.i("PhoneThemes", "Device owner: phone's own bar ${if (off) "off" else "on"}: $ok")
        ok
      } catch (e: Exception) {
        Log.w("PhoneThemes", "Device owner: bar change failed: ${e.javaClass.simpleName}: ${e.message}")
        false
      }
    }

    /** Applies what was chosen (the phone can forget it after a restart on some builds). Cheap and harmless. */
    fun reapply(context: Context) {
      if (isOwner(context) && wantsBarOff(context)) setBarOff(context, true)
    }

    /** Gives the owner role back: the bar is switched on again first, so the phone is left as it was. */
    fun release(context: Context): Boolean {
      if (!isOwner(context)) return false
      return try {
        runCatching { dpm(context)?.setStatusBarDisabled(component(context), false) }
        dpm(context)?.clearDeviceOwnerApp(context.packageName)
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY_BAR_OFF, false).apply()
        Log.i("PhoneThemes", "Device owner: released")
        true
      } catch (e: Exception) {
        Log.w("PhoneThemes", "Device owner: release failed: ${e.javaClass.simpleName}: ${e.message}")
        false
      }
    }
  }
}
