package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.app.NotificationManager
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.hardware.display.DisplayManager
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
import android.provider.AlarmClock
import android.provider.MediaStore
import android.provider.Settings
import com.google.android.gms.common.moduleinstall.ModuleInstall
import com.google.android.gms.common.moduleinstall.ModuleInstallRequest
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.Callable
import java.util.concurrent.Executors
import java.util.concurrent.Future
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException
import kotlin.math.roundToInt

/** So long the app waits for the phone's state at the most. */
private const val WAITS_MS = 200L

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

  private val asks = Executors.newSingleThreadExecutor { Thread(it, "pt-state") }
  /** The question that is out. A change made meanwhile needs a new one. */
  private var asked: Future<Map<String, Any?>>? = null
  @Volatile private var known: Map<String, Any?>? = null

  /**
   * The phone's state, or what it was last where the phone does not answer at once. While a call rings or connects, its sound and
   * its telephone part may take seconds for an answer, and all of the app waited with it: "Answer" did nothing meanwhile.
   */
  private fun soon(): Map<String, Any?> {
    val run = asked?.takeIf { !it.isDone } ?: asks.submit(Callable { state().also { known = it } }).also { asked = it }
    val before = known ?: return run.get()
    return try { run.get(WAITS_MS, TimeUnit.MILLISECONDS) } catch (e: TimeoutException) { known ?: before }
  }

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
      asks.shutdown()
      torchCallback?.let { runCatching { camera.unregisterTorchCallback(it) } }
    }

    Function("getState") { soon() }
    /** Whether the torch is lit: Android has told it, nothing has to be asked. */
    Function("torchLit") { torchOn }

    /** "ok", "needs_write", "needs_dnd", "dnd_elsewhere" or "failed": it says truthfully whether it happened. */
    Function("set") { name: String, value: Double -> set(name, value).also { asked = null } }

    // Android's own box with that switch may stand there already (stock Android, which opens one for Wi-Fi at a press).
    Function("openPage") { page: String -> QuickTap.asking() || open(pages(page)) }

    Function("notificationAction") { key: String, index: Int, reply: String ->
      NotificationCenterService.act(appContext.currentActivity ?: context, key, index, reply)
    }
    Function("snoozeNotification") { key: String, minutes: Int -> NotificationCenterService.snooze(key, minutes) }
    Function("getDevice") { device() }

    /** "ok", "needs_service", "needs_bluetooth", "unsupported" or "failed". */
    Function("action") { name: String, value: Double -> action(name, value.roundToInt()) }

    /** Presses that control's switch in Android's quick settings: see [QuickTap]. */
    Function("quickTap") { id: String ->
      LockScreenService.instance?.let {
        val screen = (PanelActivity.front?.get()?.takeIf { panel -> PanelActivity.visible } ?: appContext.currentActivity)?.window
        if (id == "record") PhoneRecorder.toggle(it, screen) else QuickTap.press(it, id, screen)
      } ?: "needs_service"
    }

    /** Whether Back has somewhere to go inside the panel before closing it. */
    Function("setPanelBack") { value: Boolean ->
      PanelActivity.stepsBack = value
      PanelActivity.answered()
    }

    Function("getBluetoothDevices") {
      runCatching { context.getSystemService(BluetoothManager::class.java)?.adapter?.bondedDevices?.mapNotNull { it.name }?.sorted() }.getOrNull()
    }
    Function("readClipboard") {
      val clip = context.getSystemService(android.content.ClipboardManager::class.java).primaryClip
      if (clip != null && clip.itemCount > 0) clip.getItemAt(0).coerceToText(context).toString().take(2000) else ""
    }
    Function("copyText") { text: String ->
      context.getSystemService(android.content.ClipboardManager::class.java)
        .setPrimaryClip(android.content.ClipData.newPlainText("Phone Themes", text))
    }
    /** Google's own scanner screen: no camera permission, and only the code's text comes back. */
    AsyncFunction("scanCodeAsync") { promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.resolve(null)
      } else {
        val failed = { e: Throwable ->
          PanelActivity.waiting = false
          // The reason is kept in the message: it is what the problem report shows.
          promise.reject("ERR_SCAN", "The scanner is not available on this phone (${e.javaClass.simpleName}: ${e.message})", e)
        }
        runCatching {
          val scanner = GmsBarcodeScanning.getClient(activity)
          // The scanner is a part of Google Play services that may still have to be fetched.
          ModuleInstall.getClient(activity)
            .installModules(ModuleInstallRequest.newBuilder().addApi(scanner).build())
            .continueWithTask {
              PanelActivity.waiting = true
              scanner.startScan()
            }
            .addOnSuccessListener { PanelActivity.waiting = false; promise.resolve(it.rawValue) }
            .addOnCanceledListener { PanelActivity.waiting = false; promise.resolve(null) }
            .addOnFailureListener { failed(it) }
        }.onFailure { failed(it) }
      }
    }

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
    runCatching { (appContext.currentActivity ?: context).startActivity(Intent(it).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), Launching.soft()?.toBundle()) }.isSuccess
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
      "nfc" -> listOfNotNull(if (Build.VERSION.SDK_INT >= 29) Settings.Panel.ACTION_NFC else null, Settings.ACTION_NFC_SETTINGS)
      "vpn" -> listOf(Settings.ACTION_VPN_SETTINGS)
      "cast" -> listOf(Settings.ACTION_CAST_SETTINGS)
      "dataUsage" -> listOf(Settings.ACTION_DATA_USAGE_SETTINGS)
      "nightLight" -> listOf(Settings.ACTION_NIGHT_DISPLAY_SETTINGS)
      "wallpaper" -> listOf(Intent.ACTION_SET_WALLPAPER)
      "doNotDisturb" -> listOf("android.settings.ZEN_MODE_SETTINGS")
      "notificationAccess" -> listOf(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
      // Google's Find My Device, where the phone has it.
      "findDevice" -> return listOfNotNull(
        context.packageManager.getLaunchIntentForPackage("com.google.android.apps.adm"),
        Intent(Settings.ACTION_SECURITY_SETTINGS),
      )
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

  /** The things done at a press: a change the phone makes, or the app or Android screen that does it. */
  private fun action(name: String, value: Int): String {
    fun done(ok: Boolean) = if (ok) "ok" else "failed"
    fun start(vararg intents: Intent) = done(open(intents.toList()))
    fun global(action: Int, delayMs: Long = 0): String {
      if (Build.VERSION.SDK_INT < 28) return "unsupported"
      val service = LockScreenService.instance ?: return "needs_service"
      if (delayMs == 0L) return done(service.performGlobalAction(action))
      Handler(Looper.getMainLooper()).postDelayed({ service.performGlobalAction(action) }, delayMs)
      return "ok"
    }
    fun app(category: String) = start(Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, category))
    // Phone makers leave out the word by which Android finds such an app (seen on ColorOS): by its own name then.
    fun named(part: String): String {
      val manager = context.packageManager
      val all = manager.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
      val found = all.firstOrNull { it.activityInfo.packageName.contains(part, true) } ?: all.firstOrNull { it.loadLabel(manager).contains(part, true) }
      return start(*listOfNotNull(found?.let { manager.getLaunchIntentForPackage(it.activityInfo.packageName) }).toTypedArray())
    }
    return when (name) {
      // The panel closes first, so that the picture is of the screen behind it.
      "screenshot" -> global(AccessibilityService.GLOBAL_ACTION_TAKE_SCREENSHOT, 900)
      "powerMenu" -> global(AccessibilityService.GLOBAL_ACTION_POWER_DIALOG)
      "lockNow" -> global(AccessibilityService.GLOBAL_ACTION_LOCK_SCREEN)
      "output" ->
        if (Build.VERSION.SDK_INT >= 34 && runCatching { android.media.MediaRouter2.getInstance(context).showSystemOutputSwitcher() }.getOrDefault(false)) "ok"
        else start(Intent("com.android.settings.panel.action.VOLUME"), Intent(Settings.ACTION_SOUND_SETTINGS))
      "camera" -> start(Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA))
      "calculator" -> if (app(Intent.CATEGORY_APP_CALCULATOR) == "ok") "ok" else named("calculat")
      "calendar" -> app(Intent.CATEGORY_APP_CALENDAR)
      "alarms" -> start(Intent(AlarmClock.ACTION_SHOW_ALARMS))
      "timer" -> start(
        Intent(AlarmClock.ACTION_SET_TIMER).putExtra(AlarmClock.EXTRA_LENGTH, value.coerceIn(1, 600) * 60)
          .putExtra(AlarmClock.EXTRA_SKIP_UI, true),
      )
      // Only fills in the number: the person presses call.
      "emergency" -> start(Intent(Intent.ACTION_DIAL, Uri.parse("tel:112")))
      "bluetoothOn" ->
        if (QuickTap.asking()) "ok"
        else if (Build.VERSION.SDK_INT >= 31 && context.checkSelfPermission(android.Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED) "needs_bluetooth"
        else start(Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE))
      "recordStart" ->
        if (Build.VERSION.SDK_INT < 29) "unsupported" else start(Intent(context, RecordConsentActivity::class.java))
      "recordStop" -> {
        ScreenRecordService.stop(context)
        "ok"
      }
      else -> "unsupported"
    }
  }

  /** How bright the torch can be made: 1 where the phone has one level only. */
  private fun torchLevels(): Int {
    val id = torchCamera() ?: return 1
    if (Build.VERSION.SDK_INT < 33) return 1
    return runCatching { camera.getCameraCharacteristics(id).get(CameraCharacteristics.FLASH_INFO_STRENGTH_MAXIMUM_LEVEL) }.getOrNull() ?: 1
  }

  /** Bars from 0 to 4, or null where the phone does not say. */
  private fun signal(caps: NetworkCapabilities?): Int? = runCatching {
    if (caps?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true) {
      if (Build.VERSION.SDK_INT < 29 || caps.signalStrength == Int.MIN_VALUE) null
      else ((caps.signalStrength + 100) / 12).coerceIn(0, 4)
    } else if (Build.VERSION.SDK_INT >= 28) {
      context.getSystemService(android.telephony.TelephonyManager::class.java)?.signalStrength?.level
    } else {
      null
    }
  }.getOrNull()

  private fun stream(name: String): Int? = when (name) {
    "media" -> AudioManager.STREAM_MUSIC
    "ring" -> AudioManager.STREAM_RING
    "notification" -> AudioManager.STREAM_NOTIFICATION
    "alarm" -> AudioManager.STREAM_ALARM
    "call" -> AudioManager.STREAM_VOICE_CALL
    else -> null
  }

  private fun system(name: String, fallback: Int) = Settings.System.getInt(context.contentResolver, name, fallback)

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
      "torchLevel" -> torchCamera()?.let {
        if (Build.VERSION.SDK_INT >= 33) attempt { camera.turnOnTorchWithStrengthLevel(it, number) } else "failed"
      } ?: "failed"
      "touchSounds" -> writing { put(Settings.System.SOUND_EFFECTS_ENABLED, if (value > 0) 1 else 0) }
      "touchVibration" -> writing { put(Settings.System.HAPTIC_FEEDBACK_ENABLED, if (value > 0) 1 else 0) }
      "dialTones" -> writing { put(Settings.System.DTMF_TONE_WHEN_DIALING, if (value > 0) 1 else 0) }
      "fontScale" -> writing { Settings.System.putFloat(context.contentResolver, Settings.System.FONT_SCALE, value.toFloat().coerceIn(0.85f, 1.3f)) }
      // With the automatic on, it stays on, and takes this for how bright the person likes it in this light.
      "brightness" -> writing {
        val light = LockScreenService.instance?.light?.takeIf { it.wanted }
        light?.byBar(value.toFloat())
        LockScreenService.instance?.dim?.brighter(value.toFloat())
        put(Settings.System.SCREEN_BRIGHTNESS_MODE, Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL) &&
          put(Settings.System.SCREEN_BRIGHTNESS, AutoLight.valueOf(context, value.toFloat()))
      }
      "autoBrightness" -> writing {
        val on = value > 0
        (LockScreenService.instance?.light?.switch(on) == true || put(Settings.System.SCREEN_BRIGHTNESS_MODE, if (on) 1 else 0)).also { LockScreenService.instance?.dim?.again() }
      }
      "extraDim" -> LockScreenService.instance?.dim?.let { attempt { it.switch(value > 0) } } ?: "failed"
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
        if (value <= 0) runCatching { FocusModes.off(context) }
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
    val storage = runCatching { StatFs(Environment.getDataDirectory().path) }.getOrNull()
    val device = Names.bluetooth(context)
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
      "mobileData" to runCatching {
        if (Build.VERSION.SDK_INT >= 26) context.getSystemService(android.telephony.TelephonyManager::class.java)?.isDataEnabled else null
      }.getOrNull(),
      "darkMode" to (context.resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK == android.content.res.Configuration.UI_MODE_NIGHT_YES),
      "airplane" to (Settings.Global.getInt(resolver, Settings.Global.AIRPLANE_MODE_ON, 0) == 1),
      "hotspot" to hotspotOn(context),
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
      "brightness" to AutoLight.barOf(context, system(Settings.System.SCREEN_BRIGHTNESS, 0)).toDouble(),
      "autoBrightness" to (LockScreenService.instance?.light?.wanted == true || system(Settings.System.SCREEN_BRIGHTNESS_MODE, 0) == 1),
      "extraDim" to (LockScreenService.instance?.dim?.on == true),
      "timeout" to system(Settings.System.SCREEN_OFF_TIMEOUT, 0),
      "volumes" to listOf("media", "ring", "notification", "alarm", "call").map {
        val s = stream(it)!!
        mapOf("name" to it, "level" to audio.getStreamVolume(s), "min" to if (Build.VERSION.SDK_INT >= 28) audio.getStreamMinVolume(s) else 0, "max" to audio.getStreamMaxVolume(s))
      },
      "touchSounds" to (system(Settings.System.SOUND_EFFECTS_ENABLED, 1) == 1),
      "touchVibration" to (system(Settings.System.HAPTIC_FEEDBACK_ENABLED, 1) == 1),
      "dialTones" to (system(Settings.System.DTMF_TONE_WHEN_DIALING, 1) == 1),
      "fontScale" to Settings.System.getFloat(resolver, Settings.System.FONT_SCALE, 1f).toDouble(),
      "torchLevels" to torchLevels(),
      "vpn" to (caps?.hasTransport(NetworkCapabilities.TRANSPORT_VPN) == true),
      "speedDown" to caps?.linkDownstreamBandwidthKbps?.let { it / 1000.0 },
      "signal" to signal(caps),
      "operator" to Names.operator(context),
      "mobileType" to Names.mobileType(context),
      "wifiName" to Names.wifi(context),
      "bluetoothName" to device?.name,
      "bluetoothBattery" to device?.battery,
      "service" to (LockScreenService.instance != null),
      "recording" to ScreenRecordService.recording,
      // The launcher's own or the phone's: what its button shows.
      "record" to (ScreenRecordService.recording || PhoneRecorder.going(context) != null),
      "nightLight" to nightLight(),
      "cast" to runCatching {
        context.getSystemService(DisplayManager::class.java).getDisplays(DisplayManager.DISPLAY_CATEGORY_PRESENTATION).isNotEmpty()
      }.getOrDefault(false),
      "canRecord" to (Build.VERSION.SDK_INT >= 29),
      "storageFree" to (storage?.availableBytes?.toDouble() ?: 0.0),
      "storageTotal" to (storage?.totalBytes?.toDouble() ?: 0.0),
    )
  }

  /** Android's night light, or ColorOS's eye comfort; null where the phone does not tell. */
  private fun nightLight(): Boolean? {
    val resolver = context.contentResolver
    return listOf<() -> Int>(
      { Settings.System.getInt(resolver, "oplus_customize_eye_protect_enable") },
      { Settings.System.getInt(resolver, "color_eyeprotect_enable") },
      { Settings.Secure.getInt(resolver, "night_display_activated") },
    ).mapNotNull { runCatching(it).getOrNull() }.takeIf { it.isNotEmpty() }?.any { it == 1 }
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
    Copies.opens(packageName)
    ControlCenterStore.tap(key)?.let { tap ->
      val sent = runCatching {
        if (Build.VERSION.SDK_INT >= 34) {
          tap.send(from, 0, null, null, null, null, mayOpenScreen(Launching.soft()))
        } else {
          tap.send()
        }
      }
      if (sent.isSuccess) return true
    }
    if (Copies.isOne(packageName)) return runCatching { Copies.start(from, packageName, Launching.soft()?.toBundle()) }.getOrDefault(false)
    val launch = context.packageManager.getLaunchIntentForPackage(packageName) ?: return false
    return open(listOf(launch))
  }
}
