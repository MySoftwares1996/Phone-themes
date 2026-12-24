package expo.modules.launcherkit

import android.app.ActivityOptions
import android.app.NotificationManager
import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.res.Resources
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.location.LocationManager
import android.media.AudioManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.net.wifi.WifiManager
import android.nfc.NfcAdapter
import android.os.BatteryManager
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.StatFs
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlin.math.roundToInt
import kotlin.math.sqrt

/**
 * The Control Center inside the launcher: the changes a normal app is allowed to make, the phone's state, and the
 * history, rules and reminders. What Android keeps to itself is opened in Android's own Settings, never imitated.
 */
class ControlCenterModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  @Volatile private var torchOn = false
  private var torchCallback: CameraManager.TorchCallback? = null

  private val camera get() = context.getSystemService(CameraManager::class.java)
  private val audio get() = context.getSystemService(AudioManager::class.java)
  private val notifications get() = context.getSystemService(NotificationManager::class.java)

  /** The camera with a flash, looked up once: the state is read every second while the page is open. */
  private val torchId: String? by lazy {
    runCatching {
      camera.cameraIdList.firstOrNull { camera.getCameraCharacteristics(it).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true }
    }.getOrNull()
  }

  private fun torchCamera(): String? = torchId

  override fun definition() = ModuleDefinition {
    Name("ControlCenter")

    OnCreate {
      val id = torchCamera()
      val callback = object : CameraManager.TorchCallback() {
        override fun onTorchModeChanged(cameraId: String, enabled: Boolean) {
          if (cameraId == id) torchOn = enabled
        }
      }
      torchCallback = callback
      runCatching { camera.registerTorchCallback(callback, Handler(Looper.getMainLooper())) }
    }

    OnDestroy {
      torchCallback?.let { runCatching { camera.unregisterTorchCallback(it) } }
    }

    Function("getState") { state() }

    /** "ok", "needs_write", "needs_dnd", "dnd_elsewhere" or "failed": it says truthfully whether it happened. */
    Function("set") { name: String, value: Double -> set(name, value) }

    Function("openPage") { page: String -> open(pages(page)) }

    Function("notificationAction") { key: String, index: Int, reply: String ->
      NotificationCenterService.act(appContext.currentActivity ?: context, key, index, reply)
    }
    Function("snoozeNotification") { key: String, minutes: Int -> NotificationCenterService.snooze(key, minutes) }
    Function("getDevice") { device() }

    Function("openAccess") { access: String ->
      if (access == "write") {
        open(listOf(Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS, Uri.parse("package:${context.packageName}")), Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS)))
      } else {
        open(listOf(Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)))
      }
    }

    // ---- History and rules ----

    AsyncFunction("getHistoryAsync") { ControlCenterStore.of(context).history() }
    AsyncFunction("changeHistoryAsync") { action: String, id: Int, on: Boolean -> ControlCenterStore.of(context).change(action, id, on) }

    Function("openHistory") { id: Int -> openHistory(id) }

    Function("read") { key: String -> ControlCenterStore.of(context).read(key) }
    Function("write") { key: String, value: String -> ControlCenterStore.of(context).write(key, value) }

    // ---- Reminders ----

    AsyncFunction("getRemindersAsync") {
      ControlCenterReminders.restore(context)
      ControlCenterReminders.all(context)
    }
    AsyncFunction("saveReminderAsync") { json: String -> ControlCenterReminders.save(context, json) }
    AsyncFunction("changeReminderAsync") { action: String, id: Int -> ControlCenterReminders.change(context, action, id) }
    Function("reminderAccess") {
      mapOf("notify" to ControlCenterReminders.notifyAllowed(context), "exact" to ControlCenterReminders.exact(context))
    }
  }

  private fun open(intents: List<Intent>): Boolean = intents.any {
    runCatching { (appContext.currentActivity ?: context).startActivity(Intent(it).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess
  }

  private fun pages(page: String): List<Intent> {
    val actions = when (page) {
      "wifi" -> listOfNotNull(if (Build.VERSION.SDK_INT >= 29) Settings.Panel.ACTION_WIFI else null, Settings.ACTION_WIFI_SETTINGS)
      "bluetooth" -> listOf(Settings.ACTION_BLUETOOTH_SETTINGS)
      "mobileData" -> listOfNotNull(
        if (Build.VERSION.SDK_INT >= 29) Settings.Panel.ACTION_INTERNET_CONNECTIVITY else null,
        Settings.ACTION_DATA_ROAMING_SETTINGS,
      )
      "airplane" -> listOf(Settings.ACTION_AIRPLANE_MODE_SETTINGS)
      // Not a published action; the public wireless page stands behind it.
      "hotspot" -> listOf("android.settings.TETHER_SETTINGS", Settings.ACTION_WIRELESS_SETTINGS)
      "nfc" -> listOf(Settings.ACTION_NFC_SETTINGS)
      "location" -> listOf(Settings.ACTION_LOCATION_SOURCE_SETTINGS)
      "batterySaver" -> listOf(Settings.ACTION_BATTERY_SAVER_SETTINGS)
      "darkMode" -> listOf(Settings.ACTION_DISPLAY_SETTINGS)
      "sound" -> listOf(Settings.ACTION_SOUND_SETTINGS)
      "storage" -> listOf(Settings.ACTION_INTERNAL_STORAGE_SETTINGS)
      "about" -> listOf(Settings.ACTION_DEVICE_INFO_SETTINGS)
      "apps" -> listOf(Settings.ACTION_MANAGE_APPLICATIONS_SETTINGS)
      "permissions" -> listOf("android.settings.PRIVACY_SETTINGS")
      "accessibility" -> listOf(Settings.ACTION_ACCESSIBILITY_SETTINGS)
      "display" -> listOf(Settings.ACTION_DISPLAY_SETTINGS)
      "security" -> listOf(Settings.ACTION_SECURITY_SETTINGS)
      "battery" -> listOf(Intent.ACTION_POWER_USAGE_SUMMARY)
      "date" -> listOf(Settings.ACTION_DATE_SETTINGS)
      // This app's own info page, for permissions refused for good.
      "appInfo" -> return listOf(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}")), Intent(Settings.ACTION_SETTINGS))
      else -> emptyList()
    }
    return actions.map { Intent(it) } + Intent(Settings.ACTION_SETTINGS)
  }

  private fun stream(name: String): Int? = when (name) {
    "media" -> AudioManager.STREAM_MUSIC
    "ring" -> AudioManager.STREAM_RING
    "notification" -> AudioManager.STREAM_NOTIFICATION
    "alarm" -> AudioManager.STREAM_ALARM
    else -> null
  }

  private fun system(name: String, fallback: Int) = Settings.System.getInt(context.contentResolver, name, fallback)

  /** Some phone makers use a far larger brightness scale than 255; the system's limits are looked up by name. */
  private fun brightnessRange(): Pair<Int, Int> {
    fun limit(name: String, fallback: Int): Int = runCatching {
      val r = Resources.getSystem()
      val id = r.getIdentifier(name, "integer", "android")
      if (id == 0) fallback else r.getInteger(id)
    }.getOrDefault(fallback)
    val min = limit("config_screenBrightnessSettingMinimum", 1).coerceAtLeast(1)
    val max = maxOf(limit("config_screenBrightnessSettingMaximum", 255), system(Settings.System.SCREEN_BRIGHTNESS, 0))
    return min to max.coerceAtLeast(min + 1)
  }

  private fun dndOn(): Boolean = notifications.currentInterruptionFilter.let {
    it != NotificationManager.INTERRUPTION_FILTER_ALL && it != NotificationManager.INTERRUPTION_FILTER_UNKNOWN
  }

  private fun set(name: String, value: Double): String {
    val number = value.roundToInt()
    val allowedDnd = notifications.isNotificationPolicyAccessGranted
    fun attempt(block: () -> Unit) = runCatching { block(); "ok" }.getOrDefault("failed")
    fun writing(write: () -> Boolean): String =
      if (!Settings.System.canWrite(context)) "needs_write"
      else runCatching { if (write()) "ok" else "failed" }.getOrDefault("failed")
    fun put(key: String, v: Int) = Settings.System.putInt(context.contentResolver, key, v)
    return when (name) {
      "torch" -> torchCamera()?.let { attempt { camera.setTorchMode(it, value > 0) } } ?: "failed"
      // The slider is squared on its way to the phone, so the dim end gets most of the travel. Never to 0.
      "brightness" -> writing {
        val (min, max) = brightnessRange()
        val p = value.coerceIn(0.0, 1.0)
        put(Settings.System.SCREEN_BRIGHTNESS_MODE, Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL) &&
          put(Settings.System.SCREEN_BRIGHTNESS, (min + p * p * (max - min)).roundToInt().coerceIn(min, max))
      }
      "autoBrightness" -> writing { put(Settings.System.SCREEN_BRIGHTNESS_MODE, if (value > 0) 1 else 0) }
      "rotation" -> writing { put(Settings.System.ACCELEROMETER_ROTATION, if (value > 0) 1 else 0) }
      "timeout" -> writing { put(Settings.System.SCREEN_OFF_TIMEOUT, number) }
      // 0 ring, 1 vibrate, 2 silent. Going to or from silent changes Do Not Disturb, which needs permission.
      "ringer" -> {
        val mode = when (number) { 1 -> AudioManager.RINGER_MODE_VIBRATE; 2 -> AudioManager.RINGER_MODE_SILENT; else -> AudioManager.RINGER_MODE_NORMAL }
        val silent = mode == AudioManager.RINGER_MODE_SILENT || audio.ringerMode == AudioManager.RINGER_MODE_SILENT
        if (silent && !allowedDnd) "needs_dnd" else attempt { audio.ringerMode = mode }
      }
      "dnd" -> {
        if (!allowedDnd) return "needs_dnd"
        val done = attempt {
          notifications.setInterruptionFilter(
            if (value > 0) NotificationManager.INTERRUPTION_FILTER_PRIORITY else NotificationManager.INTERRUPTION_FILTER_ALL,
          )
        }
        // On Android 15 and later an app can only switch off what it switched on itself.
        if (done == "ok" && value <= 0 && dndOn()) "dnd_elsewhere" else done
      }
      else -> {
        val s = stream(name) ?: return "failed"
        val done = attempt { audio.setStreamVolume(s, number, 0) }
        // Turning the ring down to nothing is silent mode, which Android guards the same way.
        if (done == "failed" && (name == "ring" || name == "notification") && !allowedDnd) "needs_dnd" else done
      }
    }
  }

  private fun state(): Map<String, Any?> {
    val resolver = context.contentResolver
    val connectivity = context.getSystemService(ConnectivityManager::class.java)
    val caps = runCatching { connectivity.getNetworkCapabilities(connectivity.activeNetwork) }.getOrNull()
    val battery = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
    val level = battery?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
    val scale = battery?.getIntExtra(BatteryManager.EXTRA_SCALE, -1) ?: -1
    val status = battery?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
    val tenths = battery?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, Int.MIN_VALUE) ?: Int.MIN_VALUE
    val (min, max) = brightnessRange()
    val brightness = system(Settings.System.SCREEN_BRIGHTNESS, min)
    val storage = runCatching { StatFs(Environment.getDataDirectory().path) }.getOrNull()
    val nfc = if (context.packageManager.hasSystemFeature(PackageManager.FEATURE_NFC)) NfcAdapter.getDefaultAdapter(context) else null
    return mapOf(
      "battery" to if (level >= 0 && scale > 0) level * 100 / scale else null,
      "charging" to (status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL),
      "health" to when (battery?.getIntExtra(BatteryManager.EXTRA_HEALTH, 0)) {
        BatteryManager.BATTERY_HEALTH_GOOD -> "Good"
        BatteryManager.BATTERY_HEALTH_OVERHEAT -> "Overheating"
        BatteryManager.BATTERY_HEALTH_COLD -> "Cold"
        BatteryManager.BATTERY_HEALTH_DEAD -> "Dead"
        BatteryManager.BATTERY_HEALTH_OVER_VOLTAGE, BatteryManager.BATTERY_HEALTH_UNSPECIFIED_FAILURE -> "Fault"
        else -> null
      },
      "temperature" to if (tenths == Int.MIN_VALUE) null else tenths / 10.0,
      "network" to when {
        caps == null -> "none"
        caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "wifi"
        caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "mobile"
        else -> "other"
      },
      "internet" to (caps?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true),
      "wifi" to runCatching { context.getSystemService(WifiManager::class.java).isWifiEnabled }.getOrNull(),
      "bluetooth" to runCatching { context.getSystemService(BluetoothManager::class.java)?.adapter?.isEnabled }.getOrNull(),
      "airplane" to (Settings.Global.getInt(resolver, Settings.Global.AIRPLANE_MODE_ON, 0) == 1),
      "location" to runCatching {
        if (Build.VERSION.SDK_INT >= 28) context.getSystemService(LocationManager::class.java).isLocationEnabled else null
      }.getOrNull(),
      "nfc" to nfc?.let { runCatching { it.isEnabled }.getOrNull() },
      "batterySaver" to context.getSystemService(PowerManager::class.java).isPowerSaveMode,
      "hasTorch" to (torchCamera() != null),
      "torch" to torchOn,
      "ringer" to when (audio.ringerMode) { AudioManager.RINGER_MODE_SILENT -> 2; AudioManager.RINGER_MODE_VIBRATE -> 1; else -> 0 },
      "dnd" to dndOn(),
      "canDnd" to notifications.isNotificationPolicyAccessGranted,
      "canWrite" to Settings.System.canWrite(context),
      "rotation" to (system(Settings.System.ACCELEROMETER_ROTATION, 0) == 1),
      "brightness" to sqrt((brightness - min).coerceAtLeast(0).toDouble() / (max - min)).coerceIn(0.0, 1.0),
      "autoBrightness" to (system(Settings.System.SCREEN_BRIGHTNESS_MODE, 0) == 1),
      "timeout" to system(Settings.System.SCREEN_OFF_TIMEOUT, 0),
      "volumes" to listOf("media", "ring", "notification", "alarm").map {
        val s = stream(it)!!
        mapOf("name" to it, "level" to audio.getStreamVolume(s), "min" to if (Build.VERSION.SDK_INT >= 28) audio.getStreamMinVolume(s) else 0, "max" to audio.getStreamMaxVolume(s))
      },
      "storageFree" to (storage?.availableBytes?.toDouble() ?: 0.0),
      "storageTotal" to (storage?.totalBytes?.toDouble() ?: 0.0),
    )
  }

  /** What the phone says about itself: model, Android, memory, battery voltage and screen. */
  private fun device(): Map<String, Any?> {
    val memory = android.app.ActivityManager.MemoryInfo()
    runCatching { context.getSystemService(android.app.ActivityManager::class.java).getMemoryInfo(memory) }
    val battery = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
    val millivolts = battery?.getIntExtra(BatteryManager.EXTRA_VOLTAGE, 0) ?: 0
    val metrics = context.resources.displayMetrics
    return mapOf(
      "model" to listOf(Build.MANUFACTURER, Build.MODEL).joinToString(" "),
      "android" to Build.VERSION.RELEASE,
      "patch" to Build.VERSION.SECURITY_PATCH,
      "processor" to if (Build.VERSION.SDK_INT >= 31) "${Build.SOC_MANUFACTURER} ${Build.SOC_MODEL}" else Build.HARDWARE,
      "ramFree" to memory.availMem.toDouble(),
      "ramTotal" to memory.totalMem.toDouble(),
      "voltage" to if (millivolts > 0) millivolts / 1000.0 else null,
      "screen" to "${metrics.widthPixels} × ${metrics.heightPixels}",
    )
  }

  /** What the notification pointed to, or at least its app. */
  private fun openHistory(id: Int): Boolean {
    val (key, packageName) = ControlCenterStore.of(context).source(id) ?: return false
    ControlCenterStore.of(context).change("read", id, true)
    val from = appContext.currentActivity ?: context
    ControlCenterStore.tap(key)?.let { tap ->
      val sent = runCatching {
        if (Build.VERSION.SDK_INT >= 34) {
          val options = ActivityOptions.makeBasic()
            .setPendingIntentBackgroundActivityStartMode(ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED)
          tap.send(from, 0, null, null, null, null, options.toBundle())
        } else {
          tap.send()
        }
      }
      if (sent.isSuccess) return true
    }
    val launch = context.packageManager.getLaunchIntentForPackage(packageName) ?: return false
    return open(listOf(launch))
  }
}
