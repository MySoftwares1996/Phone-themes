package expo.modules.launcherkit

import android.app.Activity
import android.app.WallpaperManager
import android.app.NotificationManager
import android.app.role.RoleManager
import android.bluetooth.BluetoothManager
import android.content.IntentFilter
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.location.LocationManager
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.net.wifi.WifiManager
import android.os.BatteryManager
import android.os.Handler
import android.os.PowerManager
import android.os.Looper
import android.provider.AlarmClock
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.drawable.AdaptiveIconDrawable
import android.graphics.drawable.Drawable
import android.net.Uri
import android.provider.MediaStore
import android.util.Base64
import java.io.ByteArrayOutputStream
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.Shader
import android.os.Build
import android.view.HapticFeedbackConstants
import android.os.Bundle
import android.os.Process
import android.os.UserHandle
import android.os.UserManager
import android.content.pm.LauncherApps
import android.provider.Settings
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val REQUEST_HOME_ROLE = 4711
private const val REQUEST_DIALER_ROLE = 4712
private const val REQUEST_WALLPAPER_PHOTO = 4713
private const val REQUEST_WIDGET_BIND = 4714
private const val REQUEST_WIDGET_CONFIGURE = 4715
private const val PREFS = "launcher_kit"
private const val KEY_APPLIED_THEME = "applied_theme_id"
private const val SETTINGS_PREFIX = "setting:"
private const val KEY_EDGE_TRIGGER = "edge_trigger_enabled"
private const val ICON_SIZE = 144

class LauncherKitModule : Module() {
  private var pendingRolePromise: Promise? = null
  private var pendingPhotoPromise: Promise? = null
  private var pendingPhotoTarget = "both"
  /** A widget being added: its id and the promise that gets the id (or -1 when the user said no). */
  private var pendingWidgetId = -1
  private var pendingWidgetPromise: Promise? = null

  // Flashlight state, kept current by the system's torch callback.
  private var torchCameraId: String? = null
  private var torchOn = false
  private val torchCallback = object : CameraManager.TorchCallback() {
    override fun onTorchModeChanged(cameraId: String, enabled: Boolean) {
      if (cameraId == torchCameraId) torchOn = enabled
    }
  }

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  /** After the widget is allowed: its own settings screen when it needs one, else it is ready. */
  private fun configureOrFinish(activity: Activity, id: Int) {
    val info = try {
      WidgetHost.manager(context).getAppWidgetInfo(id)
    } catch (e: Exception) {
      null
    }
    if (info == null) {
      finishWidget(-1)
      return
    }
    if (!WidgetHost.needsConfigure(info)) {
      finishWidget(id)
      return
    }
    activity.runOnUiThread {
      try {
        WidgetHost.host(context).startAppWidgetConfigureActivityForResult(activity, id, 0, REQUEST_WIDGET_CONFIGURE, null)
      } catch (e: Exception) {
        // The app's settings screen can't be opened from here: place the widget as it is.
        finishWidget(id)
      }
    }
  }

  /** Ends an add: hands the id to the page, or gives it back to Android when it is -1. */
  private fun finishWidget(result: Int) {
    val promise = pendingWidgetPromise ?: return
    val id = pendingWidgetId
    pendingWidgetPromise = null
    pendingWidgetId = -1
    if (result < 0 && id >= 0) {
      try {
        WidgetHost.delete(context, id)
      } catch (e: Exception) {
      }
    }
    promise.resolve(result)
  }

  // ---- Change events: the app reads when something changed instead of checking every second or two ----

  private val changes = Handler(Looper.getMainLooper())
  private val sendNotes = Runnable { runCatching { sendEvent("onNotificationsChanged") } }
  private val sendStatus = Runnable { runCatching { sendEvent("onStatusChanged") } }
  private var lastBattery = -1
  private var statusWatching = false

  /** A burst of changes (an app posting several notifications) is sent as one event. */
  private val notesListener: () -> Unit = {
    changes.removeCallbacks(sendNotes)
    changes.postDelayed(sendNotes, 150)
  }

  private val statusReceiver = object : android.content.BroadcastReceiver() {
    override fun onReceive(c: Context?, intent: Intent?) {
      if (intent?.action == Intent.ACTION_BATTERY_CHANGED) {
        // Sent for every small voltage or temperature change: only a new percentage counts.
        val level = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
        if (level == lastBattery) return
        lastBattery = level
      }
      changes.removeCallbacks(sendStatus)
      changes.postDelayed(sendStatus, 200)
    }
  }

  override fun definition() = ModuleDefinition {
    Name("LauncherKit")

    Events("onHomePress", "onNotificationsChanged", "onStatusChanged")

    /** This build tells the app when notifications or the phone's switches change (no need to check so often). */
    Function("supportsChangeEvents") { true }
    Function("supportsCustomBanner") { true }

    /** This build has the theme's own lock screen. */
    Function("supportsLockScreen") { true }

    /** When the next alarm rings (ms since epoch), whichever clock app set it, or null. */
    Function("getNextAlarm") {
      try {
        context.getSystemService(android.app.AlarmManager::class.java)?.nextAlarmClock?.triggerTime
      } catch (e: Exception) {
        null
      }
    }

    /** The battery (0..100) of a connected Bluetooth headset or earbuds that report it, or -1. */
    Function("getBudsBattery") {
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
          context.checkSelfPermission(android.Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED
        ) return@Function -1
        val adapter = context.getSystemService(android.bluetooth.BluetoothManager::class.java)?.adapter ?: return@Function -1
        // Android reports a headset's battery through a method it keeps for itself; read it where it is there.
        val level = android.bluetooth.BluetoothDevice::class.java.getMethod("getBatteryLevel")
        var best = -1
        for (device in adapter.bondedDevices ?: emptySet()) {
          val connected = try {
            android.bluetooth.BluetoothDevice::class.java.getMethod("isConnected").invoke(device) as? Boolean == true
          } catch (e: Exception) {
            false
          }
          if (!connected) continue
          val v = (level.invoke(device) as? Int) ?: -1
          if (v in 0..100) best = maxOf(best, v)
        }
        best
      } catch (e: Exception) {
        -1
      }
    }

    /**
     * Whether Android still wants the PIN, face or fingerprint (`locked`), and whether any secure lock is set. A
     * recognised face or fingerprint (or a trusted place or device) clears `locked` while the lock screen is up.
     */
    Function("getLockState") {
      val km = context.getSystemService(android.app.KeyguardManager::class.java) ?: return@Function null
      mapOf("locked" to km.isDeviceLocked, "secure" to km.isKeyguardSecure)
    }

    /** Swipe up on the lock screen: Android's own unlock (fingerprint, face or PIN), then the lock screen goes. */
    Function("unlockLockScreen") {
      val lock = LockScreenActivity.current ?: return@Function false
      lock.runOnUiThread { lock.unlock() }
      true
    }

    /** A short tap felt in the hand ("light", "medium", "heavy", "select", "long"); respects the phone's own setting. */
    Function("haptic") { kind: String ->
      val view = appContext.currentActivity?.window?.decorView ?: return@Function false
      val effect = when (kind) {
        "heavy" -> HapticFeedbackConstants.LONG_PRESS
        "long" -> HapticFeedbackConstants.LONG_PRESS
        "medium" -> HapticFeedbackConstants.VIRTUAL_KEY
        "select" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) HapticFeedbackConstants.TEXT_HANDLE_MOVE else HapticFeedbackConstants.CLOCK_TICK
        else -> HapticFeedbackConstants.CONTEXT_CLICK
      }
      view.post { view.performHapticFeedback(effect) }
      true
    }

    // Home button / gesture bar pressed: the home screen goes back to its first page.
    OnNewIntent { intent ->
      if (intent.hasCategory(Intent.CATEGORY_HOME)) sendEvent("onHomePress")
    }

    OnCreate {
      appContext.reactContext?.let { CrashLog.install(it) }
      appContext.reactContext?.let { LauncherAdminReceiver.reapply(it) }
      NotificationCenterService.listeners.add(notesListener)
      try {
        val filter = IntentFilter().apply {
          addAction(android.net.wifi.WifiManager.WIFI_STATE_CHANGED_ACTION)
          addAction(android.net.wifi.WifiManager.NETWORK_STATE_CHANGED_ACTION)
          addAction(android.bluetooth.BluetoothAdapter.ACTION_STATE_CHANGED)
          addAction(Intent.ACTION_AIRPLANE_MODE_CHANGED)
          addAction(Intent.ACTION_BATTERY_CHANGED)
          addAction(Intent.ACTION_POWER_CONNECTED)
          addAction(Intent.ACTION_POWER_DISCONNECTED)
          addAction(AudioManager.RINGER_MODE_CHANGED_ACTION)
          addAction("android.media.VOLUME_CHANGED_ACTION")
          addAction(android.os.PowerManager.ACTION_POWER_SAVE_MODE_CHANGED)
          addAction(NotificationManager.ACTION_INTERRUPTION_FILTER_CHANGED)
          addAction(android.location.LocationManager.MODE_CHANGED_ACTION)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
          // Only system broadcasts are wanted: other apps may not send these to the launcher.
          context.registerReceiver(statusReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
          context.registerReceiver(statusReceiver, filter)
        }
        statusWatching = true
      } catch (e: Exception) {
        // Left unreported, the quick-settings tiles went stale with no trace.
        android.util.Log.w("PhoneThemes", "Status receiver not registered: ${e.message}")
      }
      try {
        val cm = context.getSystemService(CameraManager::class.java) ?: return@OnCreate
        torchCameraId = cm.cameraIdList.firstOrNull { id ->
          cm.getCameraCharacteristics(id).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
        }
        cm.registerTorchCallback(torchCallback, Handler(Looper.getMainLooper()))
      } catch (e: Exception) {
        torchCameraId = null
      }
    }

    OnDestroy {
      NotificationCenterService.listeners.remove(notesListener)
      changes.removeCallbacksAndMessages(null)
      if (statusWatching) {
        try {
          context.unregisterReceiver(statusReceiver)
        } catch (e: Exception) {
        }
        statusWatching = false
      }
      try {
        appContext.reactContext?.getSystemService(CameraManager::class.java)?.unregisterTorchCallback(torchCallback)
      } catch (e: Exception) {
      }
    }

    // ---- Widgets from other apps ----

    View(HostedWidgetView::class) {
      Events("onHold")
      Prop("widgetId") { view: HostedWidgetView, id: Int ->
        view.setWidgetId(id)
      }
    }

    OnActivityEntersForeground {
      appContext.reactContext?.let { WidgetHost.startListening(it) }
      // Tell the phone this window may reach under the camera cut-out. Without it some phones (ColorOS) keep their
      // own status bar, with its live capsule, on top of the panels, and leave a band of wallpaper colour above the home.
      try {
        appContext.currentActivity?.let { a ->
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val lp = a.window.attributes
            if (lp.layoutInDisplayCutoutMode != android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES) {
              lp.layoutInDisplayCutoutMode = android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
              a.window.attributes = lp
            }
          }
        }
      } catch (e: Exception) {
        android.util.Log.w("PhoneThemes", "cut-out mode: ${e.message}")
      }
    }

    /**
     * Whether Android's own status bar is on screen over this app right now (it should not be while a panel has
     * hidden it). The panels use this to hide their own row when the phone insists on its bar, so there is never a
     * double bar.
     */
    Function("isSystemStatusBarShown") {
      try {
        val decor = appContext.currentActivity?.window?.decorView ?: return@Function false
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return@Function false
        val insets = decor.rootWindowInsets ?: return@Function false
        insets.isVisible(android.view.WindowInsets.Type.statusBars())
      } catch (e: Exception) {
        false
      }
    }
    Function("supportsStatusBarProbe") { true }

    OnActivityEntersBackground {
      appContext.reactContext?.let { WidgetHost.stopListening(it) }
    }

    /** The launcher's last crash (time and what failed), or null. */
    /**
     * Why the launcher's process ended the last few times (Android 11+): killed by the system or the phone maker's
     * battery manager, low memory, not responding, a crash, or closed by the user. For the problem report.
     */
    Function("getExitReasons") { count: Int ->
      if (Build.VERSION.SDK_INT < 30) return@Function emptyList<String>()
      try {
        val am = context.getSystemService(android.app.ActivityManager::class.java)
        am.getHistoricalProcessExitReasons(context.packageName, 0, count.coerceIn(1, 20)).map { info ->
          val reason = when (info.reason) {
            android.app.ApplicationExitInfo.REASON_ANR -> "not responding (ANR)"
            android.app.ApplicationExitInfo.REASON_CRASH -> "crash"
            android.app.ApplicationExitInfo.REASON_CRASH_NATIVE -> "native crash"
            android.app.ApplicationExitInfo.REASON_DEPENDENCY_DIED -> "a service it needs died"
            android.app.ApplicationExitInfo.REASON_EXCESSIVE_RESOURCE_USAGE -> "too much battery or CPU"
            android.app.ApplicationExitInfo.REASON_EXIT_SELF -> "closed itself"
            android.app.ApplicationExitInfo.REASON_INITIALIZATION_FAILURE -> "failed to start"
            android.app.ApplicationExitInfo.REASON_LOW_MEMORY -> "low memory"
            android.app.ApplicationExitInfo.REASON_OTHER -> "killed by the system (other)"
            android.app.ApplicationExitInfo.REASON_PERMISSION_CHANGE -> "a permission changed"
            android.app.ApplicationExitInfo.REASON_SIGNALED -> "killed (signal ${info.status})"
            android.app.ApplicationExitInfo.REASON_USER_REQUESTED -> "closed by the user or the phone's cleaner"
            android.app.ApplicationExitInfo.REASON_USER_STOPPED -> "force-stopped"
            else -> "reason ${info.reason}"
          }
          val time = java.text.DateFormat.getDateTimeInstance().format(java.util.Date(info.timestamp))
          val detail = info.description?.takeIf { it.isNotBlank() }?.let { " - $it" } ?: ""
          "$time: $reason (importance ${info.importance}, ${info.pss / 1024} MB)$detail"
        }
      } catch (e: Exception) {
        emptyList<String>()
      }
    }

    /**
     * How bright the top strip of a photo is as shown full screen (cover-cropped), 0 black to 1 white; -1 when it can't
     * be read. The home screen uses it to choose dark or white text for the status row.
     */
    AsyncFunction("getImageBrightnessAsync") { uri: String ->
      try {
        val path = android.net.Uri.parse(uri).path ?: return@AsyncFunction -1.0
        val bounds = android.graphics.BitmapFactory.Options().apply { inJustDecodeBounds = true }
        android.graphics.BitmapFactory.decodeFile(path, bounds)
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return@AsyncFunction -1.0
        var sample = 1
        while (maxOf(bounds.outWidth, bounds.outHeight) / sample > 400) sample *= 2
        val bmp = android.graphics.BitmapFactory.decodeFile(path, android.graphics.BitmapFactory.Options().apply { inSampleSize = sample })
          ?: return@AsyncFunction -1.0
        val screen = context.resources.displayMetrics
        val screenAspect = screen.widthPixels.toFloat() / screen.heightPixels
        val w = bmp.width
        val h = bmp.height
        // Cover: the part of the picture that is on the screen.
        val visW: Int
        val visH: Int
        if (w.toFloat() / h > screenAspect) { visH = h; visW = (h * screenAspect).toInt().coerceAtLeast(1) } else { visW = w; visH = (w / screenAspect).toInt().coerceAtLeast(1) }
        val left = (w - visW) / 2
        val top = (h - visH) / 2
        val band = (visH * 0.06f).toInt().coerceAtLeast(2)
        var sum = 0.0
        var n = 0
        var y = top
        while (y < top + band && y < h) {
          var x = left
          while (x < left + visW && x < w) {
            val c = bmp.getPixel(x, y)
            sum += (0.299 * Color.red(c) + 0.587 * Color.green(c) + 0.114 * Color.blue(c)) / 255.0
            n++
            x += 2
          }
          y++
        }
        bmp.recycle()
        if (n == 0) -1.0 else sum / n
      } catch (e: Exception) {
        -1.0
      }
    }

    /** This app's own recent warnings and errors from Android's log, for the problem report. */
    AsyncFunction("getRecentLogAsync") { lines: Int ->
      try {
        val process = ProcessBuilder(
          "logcat", "-d", "-t", lines.coerceIn(20, 1000).toString(), "--pid=${android.os.Process.myPid()}", "*:W"
        ).redirectErrorStream(true).start()
        val out = process.inputStream.bufferedReader().use { it.readText() }
        process.waitFor()
        // The launcher's own notes (switch taps, panel take-overs) first: the phone's screen-animation noise
        // otherwise pushes them out of the last few seconds kept below.
        val own = try {
          val p = ProcessBuilder("logcat", "-d", "-t", "400", "--pid=${android.os.Process.myPid()}", "-s", "PhoneThemes:W")
            .redirectErrorStream(true).start()
          val text = p.inputStream.bufferedReader().use { it.readText() }
          p.waitFor()
          text.lines().filter { it.contains("PhoneThemes") }.takeLast(40).joinToString("\n")
        } catch (e: Exception) {
          ""
        }
        val tail = out.takeLast(if (own.isBlank()) 20_000 else 14_000)
        (if (own.isBlank()) tail else "Launcher notes:\n$own\n\nEverything recent:\n$tail").ifBlank { null }
      } catch (e: Exception) {
        null
      }
    }

    Function("getLastProblem") {
      CrashLog.read(context)
    }

    Function("clearLastProblem") {
      CrashLog.clear(context)
      true
    }

    /** Whether Android lets the launcher keep running in the background without battery limits. */
    Function("isIgnoringBatteryOptimizations") {
      context.getSystemService(PowerManager::class.java)?.isIgnoringBatteryOptimizations(context.packageName) == true
    }

    /** Asks Android (one dialog) to stop limiting the launcher in the background, so it isn't closed. */
    Function("requestIgnoreBatteryOptimizations") {
      @Suppress("BatteryLife")
      val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${context.packageName}"))
      openSettings(intent) || openSettings(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
    }

    /** Every widget the installed apps offer. */
    Function("getWidgetProviders") {
      WidgetHost.providers(context)
    }

    /** A widget's picture for the gallery, as a data URI (null when it has none). */
    AsyncFunction("getWidgetPreviewAsync") { provider: String ->
      WidgetHost.preview(context, provider)
    }

    /**
     * Puts a widget from another app on the home screen: asks Android once for permission to show that app's
     * widgets, then opens the widget's own settings screen when it has one. Resolves the widget's id, or -1 when
     * the user said no (or the widget is gone).
     */
    AsyncFunction("addHostedWidgetAsync") { provider: String, promise: Promise ->
      val activity = appContext.currentActivity
      val info = WidgetHost.providerInfo(context, provider)
      if (activity == null || info == null) {
        promise.resolve(-1)
        return@AsyncFunction
      }
      // One at a time: an earlier unfinished request gives up its id.
      if (pendingWidgetPromise != null) finishWidget(-1)
      val id = try {
        WidgetHost.host(context).allocateAppWidgetId()
      } catch (e: Exception) {
        promise.resolve(-1)
        return@AsyncFunction
      }
      pendingWidgetId = id
      pendingWidgetPromise = promise
      val bound = try {
        WidgetHost.manager(context).bindAppWidgetIdIfAllowed(id, info.profile, info.provider, null)
      } catch (e: Exception) {
        false
      }
      if (bound) {
        configureOrFinish(activity, id)
      } else {
        val intent = Intent(android.appwidget.AppWidgetManager.ACTION_APPWIDGET_BIND)
          .putExtra(android.appwidget.AppWidgetManager.EXTRA_APPWIDGET_ID, id)
          .putExtra(android.appwidget.AppWidgetManager.EXTRA_APPWIDGET_PROVIDER, info.provider)
          .putExtra(android.appwidget.AppWidgetManager.EXTRA_APPWIDGET_PROVIDER_PROFILE, info.profile)
        activity.runOnUiThread {
          try {
            activity.startActivityForResult(intent, REQUEST_WIDGET_BIND)
          } catch (e: Exception) {
            finishWidget(-1)
          }
        }
      }
    }

    /** Takes a widget off the home screen and gives its id back to Android. */
    Function("removeHostedWidget") { id: Int ->
      WidgetHost.delete(context, id)
      true
    }

    // ---- Control centre in every app ----

    /** Whether the user allowed "Display over other apps" (needed for the edge swipe zone). */
    Function("canDrawOverlays") {
      Settings.canDrawOverlays(context)
    }

    /** Opens the "Display over other apps" page for this app. */
    Function("requestOverlayPermission") {
      openSettings(
        Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + context.packageName))
      )
    }

    /** Whether the edge swipe zone is switched on (default: on). */
    Function("isEdgeTriggerEnabled") {
      prefs().getBoolean(KEY_EDGE_TRIGGER, true)
    }

    /**
     * Switches the edge swipe zone on or off and starts or stops its service.
     * Returns whether it is now running (false when the overlay permission is missing).
     */
    Function("setEdgeTriggerEnabled") { enabled: Boolean ->
      prefs().edit().putBoolean(KEY_EDGE_TRIGGER, enabled).apply()
      syncEdgeTrigger()
    }

    /** Starts the edge swipe zone if it is on and allowed; call when the launcher starts. */
    Function("syncEdgeTrigger") {
      syncEdgeTrigger()
    }

    /** Whether the handles are on screen, and why not when they aren't. */
    Function("getEdgeTriggerStatus") {
      mapOf(
        "showing" to (EdgeTriggerService.shownZones > 0 || TopEdgeAccessibilityService.isRunning()),
        "error" to EdgeTriggerService.lastError,
        "topEdge" to TopEdgeAccessibilityService.isRunning(),
        "topEdgeEnabled" to TopEdgeAccessibilityService.isEnabled(context)
      )
    }

    // ---- Phone (dialer) ----

    /** Whether this app is the default phone app (it then handles every call). */
    Function("isDefaultDialer") {
      isDefaultDialer()
    }

    /** Asks to become the default phone app (Android's own dialog). */
    Function("requestDefaultDialer") {
      val activity = appContext.currentActivity ?: return@Function false
      if (isDefaultDialer()) return@Function true
      val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        activity.getSystemService(RoleManager::class.java)?.createRequestRoleIntent(RoleManager.ROLE_DIALER)
      } else {
        Intent(android.telecom.TelecomManager.ACTION_CHANGE_DEFAULT_DIALER)
          .putExtra(android.telecom.TelecomManager.EXTRA_CHANGE_DEFAULT_DIALER_PACKAGE_NAME, context.packageName)
      }
      if (intent == null) return@Function false
      activity.runOnUiThread { activity.startActivityForResult(intent, REQUEST_DIALER_ROLE) }
      true
    }

    /** Starts a call. Needs the phone permission (granted with the default phone app role). */
    Function("placeCall") { number: String ->
      val uri = Uri.fromParts("tel", number, null)
      try {
        val telecom = context.getSystemService(android.telecom.TelecomManager::class.java)
        telecom.placeCall(uri, Bundle())
        true
      } catch (e: SecurityException) {
        openSettings(Intent(Intent.ACTION_DIAL, uri))
        false
      }
    }

    /** Starts a call on SIM 1 or 2 (null: Android's choice). */
    Function("placeCallOnSim") { number: String, slot: Int? ->
      try {
        Sims.placeCall(context, number, slot)
      } catch (e: SecurityException) {
        openSettings(Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", number, null)))
        false
      }
    }

    /** The SIMs that can call: slot and carrier name. Empty without "Phone" access. */
    Function("getSimCards") { Sims.toMaps(context) }

    /** Adds a contact to favourites or takes it off. Needs contacts write access. */
    Function("setContactStarred") { id: String, starred: Boolean -> ContactEdits.setStarred(context, id, starred) }

    /** The owner's own card: name and numbers, as far as Android knows them. */
    AsyncFunction("getMyCardAsync") { ContactEdits.myCard(context) }

    /** "Remind me" on an incoming call: a call-back notification after [minutes]. */
    Function("remindCallBack") { name: String?, number: String, minutes: Int ->
      CallReminders.schedule(context, name, number, minutes)
    }

    Function("getCallsVersion") { CallManager.version }
    Function("getCalls") { CallManager.snapshot(context) }
    Function("getCallAudio") { CallManager.audio() }
    Function("answerCall") { id: String -> CallManager.answer(id); DialerCallService.cancelIncoming(context) }
    Function("endCall") { id: String -> CallManager.hangup(id) }
    Function("holdCall") { id: String, on: Boolean -> CallManager.hold(id, on) }
    Function("sendDtmf") { id: String, digit: String -> digit.firstOrNull()?.let { CallManager.dtmf(id, it) } }
    Function("setCallMuted") { on: Boolean -> CallManager.setMuted(on) }
    Function("setCallSpeaker") { on: Boolean -> CallManager.setSpeaker(on) }
    Function("setCallAudioRoute") { route: String -> CallManager.setRoute(route) }
    Function("mergeCalls") { id: String -> CallManager.merge(id) }
    Function("splitCall") { id: String -> CallManager.split(id) }

    /** Closes the Phone screen (after a call that opened it ends). */
    Function("finishDialer") {
      (appContext.currentActivity as? DialerActivity)?.finish()
    }

    /** Shows or hides the iOS-style status row over other apps (needs the top-edge accessibility service). */
    Function("setStatusStrip") { on: Boolean ->
      StatusStrip.saveEnabled(context, on)
      TopEdgeAccessibilityService.instance?.setStatusStrip(on)
    }

    /** Locks the phone like the power button (double tap on the home screen). False when the accessibility service is off. */
    Function("lockScreen") {
      TopEdgeAccessibilityService.instance?.lockNow() ?: false
    }

    /** Whether a double tap on the status bar locks the phone. */
    Function("setDoubleTapStatus") { on: Boolean ->
      TopEdgeAccessibilityService.saveDoubleTapStatus(context, on)
    }

    /** Opens the Phone screen, e.g. from the dock. */
    Function("openDialer") {
      context.startActivity(Intent(context, DialerActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    AsyncFunction("getRecentCallsAsync") { limit: Int ->
      try {
        DialerData.recents(context, limit)
      } catch (e: SecurityException) {
        emptyList<Map<String, Any?>>()
      }
    }

    /** One person's recent calls: only those with one of these numbers (keyed as the app does). */
    AsyncFunction("getRecentCallsForAsync") { numbers: List<String>, limit: Int ->
      try {
        DialerData.recents(context, limit, numbers.toSet())
      } catch (e: SecurityException) {
        emptyList<Map<String, Any?>>()
      }
    }

    AsyncFunction("getContactsAsync") {
      try {
        DialerData.contacts(context)
      } catch (e: SecurityException) {
        emptyList<Map<String, Any?>>()
      }
    }

    /** Opens Android's accessibility settings, where the top-edge swipe is switched on. */
    Function("openAccessibilitySettings") {
      openSettings(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
    }

    /** Opens this app's page in the system settings (battery, autostart, permissions). */
    Function("openAppSettings") {
      openSettings(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + context.packageName)))
    }

    /** Closes the control centre screen (when it was opened over another app). */
    Function("finishControlCenter") {
      (appContext.currentActivity as? ControlCenterActivity)?.finish()
    }

    // ---- Notification centre ----

    /** Whether the user turned on "Notification access" for the launcher. */
    Function("hasNotificationAccess") {
      NotificationCenterService.hasAccess(context)
    }

    Function("requestNotificationAccess") {
      openSettings(Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS"))
    }

    /** Changes whenever a notification arrives or goes. */
    Function("getNotificationsVersion") {
      NotificationCenterService.version
    }

    Function("getNotifications") {
      NotificationCenterService.list(context)
    }

    /** Only the ongoing notifications, without pictures or buttons: what Live Alerts needs, read often. */
    Function("getLiveAlerts") {
      NotificationCenterService.list(context, ongoingOnly = true)
    }

    /** Every notification without pictures, avatars or buttons: for badges and the status row's app icons. */
    Function("getNotificationsLight") {
      NotificationCenterService.list(context, light = true)
    }

    Function("openNotification") { key: String ->
      NotificationCenterService.open(context, key)
    }

    /** Runs a button of a notification; with text it is an inline reply. */
    Function("performNotificationAction") { key: String, index: Int, reply: String? ->
      NotificationCenterService.act(context, key, index, reply)
    }

    /** Hides a notification for a number of minutes. */
    Function("snoozeNotification") { key: String, minutes: Int ->
      NotificationCenterService.snooze(key, minutes)
    }

    Function("dismissNotification") { key: String ->
      NotificationCenterService.dismiss(key)
    }

    Function("dismissAllNotifications") {
      NotificationCenterService.dismissAll()
    }

    // ---- Widgets ----

    /** What is playing now (needs notification access), or null. */
    Function("getNowPlaying") {
      NotificationCenterService.nowPlaying(context)
    }

    /** play, pause, next or previous. */
    Function("mediaControl") { action: String ->
      NotificationCenterService.media(context, action)
    }

    /** The next calendar event within a week (needs the calendar permission), or null. */
    AsyncFunction("getNextEventAsync") {
      HomeData.nextEvent(context)
    }

    /** Rough last known location and town name (needs the location permission), or null. */
    AsyncFunction("getLocationAsync") {
      HomeData.location(context)
    }

    // ---- Control centre ----

    /** The SIMs that are on and have service: slot, 0..4 bars and the 5G/4G tag. Empty without "Phone" access. */
    Function("getCellularStatus") {
      cellularStatus()
    }

    /** Whether a call is in progress, whatever phone app handles it. Needs "Phone" access. */
    Function("getPhoneCallStatus") {
      phoneCallStatus()
    }

    /** Current state of everything the control centre shows. */
    Function("getControlStatus") {
      controlStatus()
    }

    /** Turns the flashlight on or off. Returns false if the phone has none. */
    Function("setTorch") { on: Boolean ->
      val id = torchCameraId ?: return@Function false
      try {
        context.getSystemService(CameraManager::class.java)?.setTorchMode(id, on)
        torchOn = on
        true
      } catch (e: Exception) {
        false
      }
    }

    /**
     * "normal", "vibrate" or "silent". Silent needs Do Not Disturb access:
     * without it, opens that settings page and returns false.
     */
    Function("setRingerMode") { mode: String ->
      val am = context.getSystemService(AudioManager::class.java) ?: return@Function false
      val target = when (mode) {
        "silent" -> AudioManager.RINGER_MODE_SILENT
        "vibrate" -> AudioManager.RINGER_MODE_VIBRATE
        else -> AudioManager.RINGER_MODE_NORMAL
      }
      try {
        am.ringerMode = target
        true
      } catch (e: SecurityException) {
        openSettings(Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS))
        false
      }
    }

    /** Do Not Disturb on/off. Needs Do Not Disturb access; without it opens that page and returns false. */
    Function("setDoNotDisturb") { on: Boolean ->
      val nm = context.getSystemService(NotificationManager::class.java) ?: return@Function false
      if (!nm.isNotificationPolicyAccessGranted) {
        openSettings(Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS))
        return@Function false
      }
      nm.setInterruptionFilter(
        if (on) NotificationManager.INTERRUPTION_FILTER_PRIORITY else NotificationManager.INTERRUPTION_FILTER_ALL
      )
      true
    }

    /**
     * Screen brightness, 0..1 (switches off auto-brightness). Needs "Modify system
     * settings"; without it opens that page and returns false.
     */
    Function("setBrightness") { value: Double ->
      if (!canWriteSettings()) return@Function false
      val resolver = context.contentResolver
      Settings.System.putInt(resolver, Settings.System.SCREEN_BRIGHTNESS_MODE, Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL)
      Settings.System.putInt(resolver, Settings.System.SCREEN_BRIGHTNESS, (value.coerceIn(0.0, 1.0) * 254 + 1).toInt())
      true
    }

    /**
     * Auto-brightness on/off. Needs "Modify system settings"; without it opens that page and returns false.
     * (Moving the brightness slider switches auto-brightness off, so this is how it comes back.)
     */
    Function("setAutoBrightness") { on: Boolean ->
      if (!canWriteSettings()) return@Function false
      Settings.System.putInt(
        context.contentResolver,
        Settings.System.SCREEN_BRIGHTNESS_MODE,
        if (on) Settings.System.SCREEN_BRIGHTNESS_MODE_AUTOMATIC else Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL
      )
      true
    }

    /** Auto-rotate on/off. Needs "Modify system settings"; without it opens that page and returns false. */
    Function("setAutoRotate") { on: Boolean ->
      if (!canWriteSettings()) return@Function false
      Settings.System.putInt(context.contentResolver, Settings.System.ACCELEROMETER_ROTATION, if (on) 1 else 0)
      true
    }

    /** Media volume, 0..1. */
    Function("setMediaVolume") { value: Double ->
      val am = context.getSystemService(AudioManager::class.java) ?: return@Function false
      val max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
      am.setStreamVolume(AudioManager.STREAM_MUSIC, Math.round(value.coerceIn(0.0, 1.0) * max).toInt(), 0)
      true
    }

    /**
     * Where sound can play now: this phone and each connected output (Bluetooth earbuds, wired headphones, USB or
     * HDMI speakers), with the one media plays on marked. Android plays media on the newest external device, so a
     * connected Bluetooth device comes first, then wired, then other speakers, then the phone itself.
     */
    Function("getAudioOutputs") {
      val am = context.getSystemService(AudioManager::class.java) ?: return@Function emptyList<Map<String, Any?>>()
      val rank = mapOf("bluetooth" to 0, "wired" to 1, "speaker" to 2, "phone" to 3)
      val found = LinkedHashMap<String, Pair<String, String>>()
      for (d in am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
        val kind = when (d.type) {
          AudioDeviceInfo.TYPE_BUILTIN_SPEAKER -> "phone"
          AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_WIRED_HEADPHONES, AudioDeviceInfo.TYPE_USB_HEADSET -> "wired"
          AudioDeviceInfo.TYPE_BLUETOOTH_A2DP, AudioDeviceInfo.TYPE_HEARING_AID, AudioDeviceInfo.TYPE_BLE_HEADSET,
          AudioDeviceInfo.TYPE_BLE_SPEAKER -> "bluetooth"
          AudioDeviceInfo.TYPE_USB_DEVICE, AudioDeviceInfo.TYPE_USB_ACCESSORY, AudioDeviceInfo.TYPE_DOCK,
          AudioDeviceInfo.TYPE_LINE_ANALOG, AudioDeviceInfo.TYPE_LINE_DIGITAL, AudioDeviceInfo.TYPE_HDMI -> "speaker"
          else -> null
        } ?: continue
        val product = d.productName?.toString()?.trim().orEmpty()
        val name = when {
          kind == "phone" -> "This phone"
          product.isNotEmpty() && product != Build.MODEL -> product
          kind == "wired" -> "Headphones"
          kind == "bluetooth" -> "Bluetooth device"
          else -> "Speaker"
        }
        found.putIfAbsent("$kind|$name", kind to name)
      }
      val list = found.values.sortedBy { rank[it.first] ?: 9 }
      list.mapIndexed { i, (kind, name) -> mapOf("name" to name, "kind" to kind, "active" to (i == 0)) }
    }

    /**
     * Android's own "play sound on" switcher (Android 14+), where the user picks the device; older phones and
     * phones that don't offer it get the volume panel instead.
     */
    Function("showOutputSwitcher") {
      if (Build.VERSION.SDK_INT >= 34) {
        val shown = try {
          android.media.MediaRouter2.getInstance(context).showSystemOutputSwitcher()
        } catch (e: Exception) {
          false
        }
        if (shown) return@Function true
      }
      openSettings(Intent(if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) Settings.Panel.ACTION_VOLUME else Settings.ACTION_SOUND_SETTINGS))
    }

    /**
     * Opens a system panel or settings page for things apps can't switch directly:
     * wifi, internet, bluetooth, location, airplane, display, sound, battery, alarms, settings.
     * Android 10+ shows Wi-Fi and Internet as a pop-up panel over the launcher.
     */
    Function("openSystemPanel") { kind: String ->
      val q = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
      val intent = when (kind) {
        "wifi" -> Intent(if (q) Settings.Panel.ACTION_WIFI else Settings.ACTION_WIFI_SETTINGS)
        "internet" -> Intent(if (q) Settings.Panel.ACTION_INTERNET_CONNECTIVITY else Settings.ACTION_DATA_ROAMING_SETTINGS)
        "bluetooth" -> Intent(Settings.ACTION_BLUETOOTH_SETTINGS)
        "location" -> Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS)
        "airplane" -> Intent(Settings.ACTION_AIRPLANE_MODE_SETTINGS)
        "display" -> Intent(Settings.ACTION_DISPLAY_SETTINGS)
        "sound" -> Intent(if (q) Settings.Panel.ACTION_VOLUME else Settings.ACTION_SOUND_SETTINGS)
        "battery" -> Intent(Intent.ACTION_POWER_USAGE_SUMMARY)
        "alarms" -> Intent(AlarmClock.ACTION_SHOW_ALARMS)
        else -> Intent(Settings.ACTION_SETTINGS)
      }
      openSettings(intent)
    }

    /**
     * Flips Wi-Fi, Bluetooth, Airplane mode, Location or Battery saver by tapping the real quick-settings
     * tile (needs the top-swipe accessibility service). Resolves true when the switch changed.
     */
    AsyncFunction("toggleSystemTileAsync") { kind: String, promise: Promise ->
      val service = TopEdgeAccessibilityService.instance
      if (service == null) {
        promise.resolve(false)
      } else {
        service.toggleTile(kind) { ok -> promise.resolve(ok) }
      }
    }

    /** Pulls down the system notification shade (quick = true: the full quick settings). */
    Function("expandSystemShade") { quick: Boolean ->
      TopEdgeAccessibilityService.instance?.let { return@Function it.openSystemPanel(quick) }
      try {
        @Suppress("WrongConstant")
        val service = context.getSystemService("statusbar")
        val method = Class.forName("android.app.StatusBarManager")
          .getMethod(if (quick) "expandSettingsPanel" else "expandNotificationsPanel")
        method.invoke(service)
        true
      } catch (e: Exception) {
        false
      }
    }

    /** True when the user has allowed "Usage access" for this app (needed to see apps opened elsewhere). */
    Function("hasUsageAccess") {
      try {
        val ops = context.getSystemService(android.app.AppOpsManager::class.java)
        @Suppress("DEPRECATION")
        val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
          ops.unsafeCheckOpNoThrow(android.app.AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
        } else {
          ops.checkOpNoThrow(android.app.AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
        }
        mode == android.app.AppOpsManager.MODE_ALLOWED
      } catch (e: Exception) {
        false
      }
    }

    /** Opens Android's "Usage access" page, where the user switches this app on. */
    Function("requestUsageAccess") {
      try {
        val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
        true
      } catch (e: Exception) {
        false
      }
    }

    /**
     * The apps used most recently on the phone, newest first (up to [limit]), read from Android's usage
     * history on the phone itself. Empty without Usage access. Never includes this launcher.
     */
    Function("getRecentPackages") { limit: Int ->
      try {
        val usage = context.getSystemService(android.app.usage.UsageStatsManager::class.java)
        val now = System.currentTimeMillis()
        val events = usage.queryEvents(now - 3L * 24 * 60 * 60 * 1000, now)
        val event = android.app.usage.UsageEvents.Event()
        val lastSeen = LinkedHashMap<String, Long>()
        while (events.hasNextEvent()) {
          events.getNextEvent(event)
          val foreground = event.eventType == android.app.usage.UsageEvents.Event.ACTIVITY_RESUMED ||
            event.eventType == android.app.usage.UsageEvents.Event.MOVE_TO_FOREGROUND
          if (foreground && event.packageName != context.packageName) lastSeen[event.packageName] = event.timeStamp
        }
        lastSeen.entries.sortedByDescending { it.value }.take(limit.coerceIn(1, 30)).map { it.key }
      } catch (e: Exception) {
        emptyList<String>()
      }
    }

    /** True when this app is the phone's default home screen. */
    Function("isDefaultLauncher") {
      isDefaultLauncher()
    }

    /**
     * Asks Android to make this app the default home screen.
     * Android 10+: shows the system "Set as default home app" dialog.
     * Older versions, or if the dialog can't be shown: opens the Home app settings.
     * Resolves with whether the app is now the default.
     */
    AsyncFunction("requestDefaultLauncherAsync") { promise: Promise ->
      if (isDefaultLauncher()) {
        promise.resolve(true)
        return@AsyncFunction
      }
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("ERR_NO_ACTIVITY", "No foreground activity", null)
        return@AsyncFunction
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        val roleManager = activity.getSystemService(RoleManager::class.java)
        if (roleManager != null && roleManager.isRoleAvailable(RoleManager.ROLE_HOME)) {
          pendingRolePromise?.resolve(isDefaultLauncher())
          pendingRolePromise = promise
          val intent = roleManager.createRequestRoleIntent(RoleManager.ROLE_HOME)
          activity.runOnUiThread { activity.startActivityForResult(intent, REQUEST_HOME_ROLE) }
          return@AsyncFunction
        }
      }
      openHomeSettings(activity)
      promise.resolve(false)
    }

    /** Device owner (the phone's own status bar and panels can be switched off): see LauncherAdminReceiver. */
    Function("supportsDeviceOwner") { true }
    Function("isDeviceOwner") { appContext.reactContext?.let { LauncherAdminReceiver.isOwner(it) } ?: false }
    Function("isPhoneBarOff") {
      appContext.reactContext?.let { LauncherAdminReceiver.isOwner(it) && LauncherAdminReceiver.wantsBarOff(it) } ?: false
    }
    Function("setPhoneBarOff") { off: Boolean -> appContext.reactContext?.let { LauncherAdminReceiver.setBarOff(it, off) } ?: false }
    Function("releaseDeviceOwner") { appContext.reactContext?.let { LauncherAdminReceiver.release(it) } ?: false }

    /** Opens the system "Default home app" settings screen. */
    Function("openHomeSettings") {
      appContext.currentActivity?.let { openHomeSettings(it) }
    }

    OnActivityResult { activity, payload ->
      if (payload.requestCode == REQUEST_WIDGET_BIND || payload.requestCode == REQUEST_WIDGET_CONFIGURE) {
        val id = pendingWidgetId
        if (id < 0 || pendingWidgetPromise == null) return@OnActivityResult
        if (payload.resultCode != Activity.RESULT_OK) {
          finishWidget(-1)
        } else if (payload.requestCode == REQUEST_WIDGET_BIND) {
          configureOrFinish(activity, id)
        } else {
          finishWidget(id)
        }
        return@OnActivityResult
      }
      if (payload.requestCode == REQUEST_WALLPAPER_PHOTO) {
        handlePhotoResult(payload.resultCode, payload.data?.data)
        return@OnActivityResult
      }
      if (payload.requestCode != REQUEST_HOME_ROLE) return@OnActivityResult
      val promise = pendingRolePromise ?: return@OnActivityResult
      pendingRolePromise = null
      val isDefault = isDefaultLauncher()
      // The role dialog is suppressed after repeated denials; fall back to settings.
      if (!isDefault && payload.resultCode != Activity.RESULT_OK) {
        openHomeSettings(activity)
      }
      promise.resolve(isDefault)
    }

    /**
     * Sets the phone's home and lock screen wallpaper to a vertical gradient.
     * On Android 12+, the system derives its Material You colors (quick settings,
     * notification shade, keyboard, dynamic-color apps) from the wallpaper, so this
     * spreads the theme across the phone.
     */
    AsyncFunction("applySystemThemeAsync") { themeId: String, colors: List<String> ->
      val parsed = colors.map { android.graphics.Color.parseColor(it) }.toIntArray()
      require(parsed.size >= 2) { "Need at least two wallpaper colors" }

      val metrics = context.resources.displayMetrics
      val width = maxOf(metrics.widthPixels, 1)
      val height = maxOf(metrics.heightPixels, 1)
      val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
      val paint = Paint().apply {
        shader = LinearGradient(0f, 0f, 0f, height.toFloat(), parsed, null, Shader.TileMode.CLAMP)
      }
      Canvas(bitmap).drawRect(0f, 0f, width.toFloat(), height.toFloat(), paint)

      val wallpaperManager = WallpaperManager.getInstance(context)
      wallpaperManager.setBitmap(
        bitmap, null, true,
        WallpaperManager.FLAG_SYSTEM or WallpaperManager.FLAG_LOCK
      )
      bitmap.recycle()

      prefs().edit().putString(KEY_APPLIED_THEME, themeId).apply()
      true
    }

    /**
     * Lets the user pick a photo and sets it as the wallpaper (cropped to fill the
     * screen). target: "home", "lock" or "both". Resolves with a file:// URI of the
     * saved copy (for the launcher's own background), or null if nothing was picked.
     */
    AsyncFunction("pickWallpaperPhotoAsync") { target: String, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("ERR_NO_ACTIVITY", "No foreground activity", null)
        return@AsyncFunction
      }
      pendingPhotoPromise?.resolve(null)
      pendingPhotoPromise = promise
      pendingPhotoTarget = target
      val pick = Intent(Intent.ACTION_GET_CONTENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE)
      val chooser = Intent.createChooser(pick, "Choose a photo")
      activity.runOnUiThread { activity.startActivityForResult(chooser, REQUEST_WALLPAPER_PHOTO) }
    }

    /**
     * Sets the home screen and/or lock screen wallpaper to a vertical gradient.
     * target: "home", "lock" or "both". A non-empty key is remembered as the
     * applied wallpaper (see getAppliedThemeId).
     */
    AsyncFunction("setWallpaperAsync") { key: String, colors: List<String>, target: String ->
      val parsed = colors.map { android.graphics.Color.parseColor(it) }.toIntArray()
      require(parsed.size >= 2) { "Need at least two wallpaper colors" }

      val metrics = context.resources.displayMetrics
      val width = maxOf(metrics.widthPixels, 1)
      val height = maxOf(metrics.heightPixels, 1)
      val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
      val paint = Paint().apply {
        shader = LinearGradient(0f, 0f, 0f, height.toFloat(), parsed, null, Shader.TileMode.CLAMP)
      }
      Canvas(bitmap).drawRect(0f, 0f, width.toFloat(), height.toFloat(), paint)

      val flags = when (target) {
        "home" -> WallpaperManager.FLAG_SYSTEM
        "lock" -> WallpaperManager.FLAG_LOCK
        else -> WallpaperManager.FLAG_SYSTEM or WallpaperManager.FLAG_LOCK
      }
      WallpaperManager.getInstance(context).setBitmap(bitmap, null, true, flags)
      bitmap.recycle()

      if (key.isNotEmpty()) prefs().edit().putString(KEY_APPLIED_THEME, key).apply()
      true
    }

    /** The id of the theme last applied with applySystemThemeAsync, or null. */
    Function("getAppliedThemeId") {
      prefs().getString(KEY_APPLIED_THEME, null)
    }

    /**
     * The shortcuts an app publishes for its icon's menu ("New message", "Take a selfie"), up to five.
     * Only the home app may read them; anything else gets an empty list.
     */
    AsyncFunction("getAppShortcutsAsync") { packageName: String ->
      val none = emptyList<Map<String, Any?>>()
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N_MR1) return@AsyncFunction none
      try {
        val launcherApps = context.getSystemService(LauncherApps::class.java)
        if (!launcherApps.hasShortcutHostPermission()) return@AsyncFunction none
        val query = LauncherApps.ShortcutQuery()
          .setPackage(packageName)
          .setQueryFlags(
            LauncherApps.ShortcutQuery.FLAG_MATCH_DYNAMIC or
              LauncherApps.ShortcutQuery.FLAG_MATCH_MANIFEST or
              LauncherApps.ShortcutQuery.FLAG_MATCH_PINNED
          )
        (launcherApps.getShortcuts(query, Process.myUserHandle()) ?: emptyList())
          .filter { it.isEnabled }
          .sortedBy { it.rank }
          .take(5)
          .map { mapOf("id" to it.id, "label" to (it.shortLabel?.toString() ?: it.longLabel?.toString() ?: it.id)) }
      } catch (e: Exception) {
        none
      }
    }

    /** Starts one of an app's published shortcuts. */
    Function("startAppShortcut") { packageName: String, id: String ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N_MR1) return@Function false
      try {
        context.getSystemService(LauncherApps::class.java).startShortcut(packageName, id, null, null, Process.myUserHandle())
        true
      } catch (e: Exception) {
        false
      }
    }

    /**
     * All apps with a launcher icon, sorted by name (this app excluded),
     * including cloned apps ("Dual apps", "App cloner") and work apps: those
     * live in another profile of the phone, and their packageName is
     * "<package>@<profile serial>" so JS can tell them apart.
     */
    AsyncFunction("getInstalledAppsAsync") {
      val launcherApps = context.getSystemService(LauncherApps::class.java)
      val userManager = context.getSystemService(UserManager::class.java)
      val me = Process.myUserHandle()
      val profiles = try { launcherApps.profiles } catch (e: Exception) { listOf(me) }
      profiles.flatMap { user ->
        val other = user != me
        val serial = if (other) userManager.getSerialNumberForUser(user) else 0L
        try {
          launcherApps.getActivityList(null, user)
        } catch (e: Exception) {
          emptyList()
        }
          .filter { other || it.componentName.packageName != context.packageName }
          .map {
            val pkg = it.componentName.packageName
            mapOf(
              "packageName" to if (other) "$pkg@$serial" else pkg,
              "label" to it.label.toString(),
              "clone" to other,
              // Android's own category (games, social, maps...), -1 when the app doesn't say.
              "category" to (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) it.applicationInfo.category else -1)
            )
          }
          .distinctBy { it["packageName"] }
      }.sortedWith(compareBy({ (it["label"] as String).lowercase() }, { it["clone"] as Boolean }))
    }

    /** Opens a cloned or work app ("<package>@<profile serial>") in its own profile. */
    Function("launchProfileApp") { id: String ->
      val (pkg, user) = splitAppId(id)
      if (user == null) return@Function false
      val launcherApps = context.getSystemService(LauncherApps::class.java)
      val activity = launcherApps.getActivityList(pkg, user).firstOrNull() ?: return@Function false
      launcherApps.startMainActivity(activity.componentName, user, null, null)
      true
    }

    /**
     * Renders an app's icon as a transparent PNG data URI, in one of three styles:
     * - "colorful": the app's own colors, cut to the theme's rounded-square shape
     *   so every icon matches. Old square icons are placed on a white tile.
     * - "tinted": one color (the theme's), using the app's monochrome layer
     *   (Android 13 themed icons) when it has one.
     * - "original": the icon exactly as the app ships it.
     * cornerRatio is the shape's corner radius as a fraction of the icon size.
     */
    AsyncFunction("getAppIconAsync") { packageName: String, style: String, tintColor: String, cornerRatio: Double ->
      val (pkg, user) = splitAppId(packageName)
      val icon = try {
        if (user != null) {
          // A cloned/work app: its own icon (unbadged; the badge is drawn below).
          context.getSystemService(LauncherApps::class.java).getActivityList(pkg, user).firstOrNull()
            ?.getIcon(0)?.mutate() ?: return@AsyncFunction ""
        } else {
          context.packageManager.getApplicationIcon(pkg).mutate()
        }
      } catch (e: PackageManager.NameNotFoundException) {
        return@AsyncFunction ""
      } catch (e: SecurityException) {
        return@AsyncFunction ""
      }
      val bitmap = Bitmap.createBitmap(ICON_SIZE, ICON_SIZE, Bitmap.Config.ARGB_8888)
      val canvas = Canvas(bitmap)
      when (style) {
        "tinted" -> drawThemedIcon(canvas, icon, android.graphics.Color.parseColor(tintColor))
        "glass" -> drawGlassGlyph(canvas, icon)
        "colorful" -> drawColorfulIcon(canvas, icon, cornerRatio.toFloat())
        else -> {
          icon.setBounds(0, 0, ICON_SIZE, ICON_SIZE)
          icon.draw(canvas)
          // Android shapes adaptive icons itself; old square icons get the same rounded corners.
          if (icon !is AdaptiveIconDrawable) clearOutsideRoundRect(canvas, cornerRatio.toFloat())
        }
      }
      if (user != null) drawCloneBadge(canvas)
      val out = ByteArrayOutputStream()
      bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
      bitmap.recycle()
      "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    }

    /**
     * The app's main color as "#RRGGBB", for the Glow icon style. Worked out from the icon itself, so any
     * app, including one installed a minute ago, gets its own color. Empty when the icon can't be read.
     */
    AsyncFunction("getAppColorAsync") { packageName: String ->
      val (pkg, user) = splitAppId(packageName)
      try {
        val icon = if (user != null) {
          context.getSystemService(LauncherApps::class.java).getActivityList(pkg, user).firstOrNull()
            ?.getIcon(0)?.mutate() ?: return@AsyncFunction ""
        } else {
          context.packageManager.getApplicationIcon(pkg).mutate()
        }
        dominantColor(icon)
      } catch (e: Exception) {
        ""
      }
    }

    /**
     * Package names of the phone's default apps for the dock, or null where
     * there is none: phone, messages, browser, camera.
     */
    AsyncFunction("getDefaultAppsAsync") {
      mapOf(
        "phone" to resolvePackage(Intent(Intent.ACTION_DIAL)),
        "messages" to resolvePackage(Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:"))),
        "browser" to resolvePackage(Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com"))),
        "camera" to resolvePackage(Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA))
      )
    }

    /** Small persistent key-value store for launcher settings. */
    Function("getSetting") { key: String ->
      prefs().getString(SETTINGS_PREFIX + key, null)
    }

    Function("setSetting") { key: String, value: String ->
      prefs().edit().putString(SETTINGS_PREFIX + key, value).apply()
    }
  }

  private fun resolvePackage(intent: Intent): String? {
    @Suppress("DEPRECATION")
    val info = context.packageManager.resolveActivity(intent, PackageManager.MATCH_DEFAULT_ONLY)
    val pkg = info?.activityInfo?.packageName ?: return null
    // "android" is the system chooser: there is no single default app.
    return if (pkg == "android" || pkg == context.packageName) null else pkg
  }

  /**
   * The glyph for an iOS 26 "clear" glass icon: the app's symbol in light,
   * frosted tones on a transparent background (the JS side puts it on a glass
   * tile). Uses the monochrome layer (pure white) when the app has one,
   * otherwise the foreground layer (or whole icon) as light grays.
   */
  private fun drawGlassGlyph(canvas: Canvas, icon: Drawable) {
    val size = ICON_SIZE
    val inset = (size * 0.25f).toInt()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && icon is AdaptiveIconDrawable) {
      icon.monochrome?.mutate()?.let { mono ->
        mono.setBounds(-inset, -inset, size + inset, size + inset)
        mono.setTint(android.graphics.Color.WHITE)
        mono.draw(canvas)
        return
      }
    }
    // No simple symbol to draw (the app ships none): its own colour icon, smaller, inside the glass. (Drawing such
    // icons in grey turned many into plain grey boxes.)
    val layer = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    drawColorfulIcon(Canvas(layer), icon, 0.24f)
    val pad = size * 0.17f
    canvas.drawBitmap(layer, null, android.graphics.RectF(pad, pad, size - pad, size - pad), Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG))
    layer.recycle()
  }

  /**
   * The most vivid, most common color of an icon. Colors are grouped by hue (twelve groups) and weighted by
   * how saturated and bright they are, so a small colorful logo wins over a big grey background. An icon with
   * no real color (Settings, Calculator) gets its average grey.
   */
  private fun dominantColor(icon: Drawable): String {
    val n = 48
    val bitmap = Bitmap.createBitmap(n, n, Bitmap.Config.ARGB_8888)
    icon.setBounds(0, 0, n, n)
    icon.draw(Canvas(bitmap))
    val pixels = IntArray(n * n)
    bitmap.getPixels(pixels, 0, n, 0, 0, n, n)
    bitmap.recycle()
    val weight = FloatArray(12)
    val hue = FloatArray(12)
    val sat = FloatArray(12)
    val value = FloatArray(12)
    var count = 0
    var red = 0L
    var green = 0L
    var blue = 0L
    val hsv = FloatArray(3)
    for (p in pixels) {
      if (android.graphics.Color.alpha(p) < 200) continue
      count++
      red += android.graphics.Color.red(p)
      green += android.graphics.Color.green(p)
      blue += android.graphics.Color.blue(p)
      android.graphics.Color.colorToHSV(p, hsv)
      if (hsv[1] < 0.28f || hsv[2] < 0.25f) continue
      val w = hsv[1] * hsv[2]
      val b = (hsv[0] / 30f).toInt().coerceIn(0, 11)
      weight[b] += w
      hue[b] += hsv[0] * w
      sat[b] += hsv[1] * w
      value[b] += hsv[2] * w
    }
    if (count == 0) return ""
    var best = 0
    for (i in 1 until 12) if (weight[i] > weight[best]) best = i
    val color = if (weight[best] < count * 0.04f) {
      android.graphics.Color.rgb((red / count).toInt(), (green / count).toInt(), (blue / count).toInt())
    } else {
      val w = weight[best]
      android.graphics.Color.HSVToColor(floatArrayOf(hue[best] / w, (sat[best] / w).coerceAtMost(1f), (value[best] / w).coerceIn(0.7f, 1f)))
    }
    return String.format("#%06X", 0xFFFFFF and color)
  }

  /** "<package>@<serial>" → the package and its profile; a plain package → (package, null). */
  private fun splitAppId(id: String): Pair<String, UserHandle?> {
    val at = id.lastIndexOf('@')
    if (at < 0) return id to null
    val serial = id.substring(at + 1).toLongOrNull() ?: return id to null
    val user = context.getSystemService(UserManager::class.java).getUserForSerialNumber(serial)
    return id.substring(0, at) to user
  }

  /** A small blue "2" badge in the corner, marking a cloned app. */
  private fun drawCloneBadge(canvas: Canvas) {
    val size = ICON_SIZE.toFloat()
    val r = size * 0.17f
    val cx = size - r - size * 0.02f
    val cy = size - r - size * 0.02f
    val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    paint.color = android.graphics.Color.WHITE
    canvas.drawCircle(cx, cy, r, paint)
    paint.color = android.graphics.Color.parseColor("#0A84FF")
    canvas.drawCircle(cx, cy, r * 0.84f, paint)
    paint.color = android.graphics.Color.WHITE
    paint.textAlign = Paint.Align.CENTER
    paint.textSize = r * 1.15f
    paint.isFakeBoldText = true
    canvas.drawText("2", cx, cy - (paint.descent() + paint.ascent()) / 2, paint)
  }

  private fun isDefaultDialer(): Boolean {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      val roleManager = context.getSystemService(RoleManager::class.java)
      if (roleManager != null && roleManager.isRoleAvailable(RoleManager.ROLE_DIALER)) {
        return roleManager.isRoleHeld(RoleManager.ROLE_DIALER)
      }
    }
    return context.getSystemService(android.telecom.TelecomManager::class.java)?.defaultDialerPackage == context.packageName
  }

  private fun syncEdgeTrigger(): Boolean {
    val ctx = context
    val wanted = prefs().getBoolean(KEY_EDGE_TRIGGER, true)
    if (TopEdgeAccessibilityService.isRunning()) {
      // The top edge itself opens the centres; the handles below it aren't needed.
      EdgeTriggerService.stop(ctx)
      return true
    }
    return if (wanted && Settings.canDrawOverlays(ctx)) {
      try {
        EdgeTriggerService.start(ctx)
        true
      } catch (e: Exception) {
        // e.g. started while the app was in the background
        EdgeTriggerService.lastError = "Android didn't let it start: ${e.javaClass.simpleName}"
        false
      }
    } else {
      EdgeTriggerService.stop(ctx)
      false
    }
  }

  private fun drawColorfulIcon(canvas: Canvas, icon: Drawable, cornerRatio: Float) {
    val size = ICON_SIZE.toFloat()
    if (icon is AdaptiveIconDrawable) {
      // Layers are 108dp with the visible area in the middle 72dp.
      val inset = (ICON_SIZE * 0.25f).toInt()
      icon.background?.let {
        it.setBounds(-inset, -inset, ICON_SIZE + inset, ICON_SIZE + inset)
        it.draw(canvas)
      }
      icon.foreground?.let {
        it.setBounds(-inset, -inset, ICON_SIZE + inset, ICON_SIZE + inset)
        it.draw(canvas)
      }
    } else {
      // Legacy icon: shrink it onto a white tile so it gets the same shape.
      canvas.drawColor(android.graphics.Color.WHITE)
      val pad = (ICON_SIZE * 0.16f).toInt()
      icon.setBounds(pad, pad, ICON_SIZE - pad, ICON_SIZE - pad)
      icon.draw(canvas)
    }
    clearOutsideRoundRect(canvas, cornerRatio)
  }

  /**
   * Erases everything outside the theme's rounded square (anti-aliased edge).
   * Drawing the shape itself with DST_IN would leave the corners untouched,
   * because only pixels the shape covers are changed; so the outside is
   * painted with CLEAR instead.
   */
  private fun clearOutsideRoundRect(canvas: Canvas, cornerRatio: Float) {
    val size = ICON_SIZE.toFloat()
    val radius = size * cornerRatio.coerceIn(0f, 0.5f)
    val outside = Path().apply {
      addRoundRect(0f, 0f, size, size, radius, radius, Path.Direction.CW)
      fillType = Path.FillType.INVERSE_WINDING
    }
    val clear = Paint(Paint.ANTI_ALIAS_FLAG).apply { xfermode = PorterDuffXfermode(PorterDuff.Mode.CLEAR) }
    canvas.drawPath(outside, clear)
  }

  private fun drawThemedIcon(canvas: Canvas, icon: Drawable, tint: Int) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && icon is AdaptiveIconDrawable) {
      val mono = icon.monochrome?.mutate()
      if (mono != null) {
        // Adaptive layers are 108dp with the visible area in the middle 72dp.
        val inset = (ICON_SIZE * 0.25f).toInt()
        mono.setBounds(-inset, -inset, ICON_SIZE + inset, ICON_SIZE + inset)
        mono.setTint(tint)
        mono.draw(canvas)
        return
      }
    }
    // No monochrome layer: draw the whole icon in shades of the tint color.
    val r = android.graphics.Color.red(tint) / 255f
    val g = android.graphics.Color.green(tint) / 255f
    val b = android.graphics.Color.blue(tint) / 255f
    val gray = ColorMatrix().apply { setSaturation(0f) }
    val toTint = ColorMatrix(
      floatArrayOf(
        r, 0f, 0f, 0f, 0f,
        0f, g, 0f, 0f, 0f,
        0f, 0f, b, 0f, 0f,
        0f, 0f, 0f, 1f, 0f
      )
    )
    gray.postConcat(toTint)
    icon.setBounds(0, 0, ICON_SIZE, ICON_SIZE)
    icon.colorFilter = ColorMatrixColorFilter(gray)
    icon.draw(canvas)
    icon.colorFilter = null
  }

  private fun canWriteSettings(): Boolean {
    if (Settings.System.canWrite(context)) return true
    openSettings(
      Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS, Uri.parse("package:" + context.packageName))
    )
    return false
  }

  private fun openSettings(intent: Intent): Boolean {
    val activity = appContext.currentActivity
    return try {
      if (activity != null) {
        activity.startActivity(intent)
      } else {
        context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
      true
    } catch (e: Exception) {
      try {
        context.startActivity(Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      } catch (ignored: Exception) {
      }
      false
    }
  }

  private fun hasPhoneState(): Boolean =
    context.checkSelfPermission(android.Manifest.permission.READ_PHONE_STATE) == PackageManager.PERMISSION_GRANTED

  private fun cellularStatus(): List<Map<String, Any?>> {
    if (!hasPhoneState()) return emptyList()
    return try {
      val subs = context.getSystemService(android.telephony.SubscriptionManager::class.java)
      val base = context.getSystemService(android.telephony.TelephonyManager::class.java)
      val list = subs?.activeSubscriptionInfoList ?: return emptyList()
      list.sortedBy { it.simSlotIndex }.mapNotNull { info ->
        try {
          val tm = base.createForSubscriptionId(info.subscriptionId)
          // A SIM that is off, out of coverage or in airplane mode reports no service: leave it out.
          if (tm.serviceState?.state != android.telephony.ServiceState.STATE_IN_SERVICE) return@mapNotNull null
          val level = if (Build.VERSION.SDK_INT >= 28) tm.signalStrength?.level ?: 0 else 0
          val type = when (tm.dataNetworkType) {
            android.telephony.TelephonyManager.NETWORK_TYPE_NR -> "5G"
            android.telephony.TelephonyManager.NETWORK_TYPE_LTE -> "4G"
            android.telephony.TelephonyManager.NETWORK_TYPE_HSPAP,
            android.telephony.TelephonyManager.NETWORK_TYPE_HSPA,
            android.telephony.TelephonyManager.NETWORK_TYPE_HSDPA,
            android.telephony.TelephonyManager.NETWORK_TYPE_HSUPA,
            android.telephony.TelephonyManager.NETWORK_TYPE_UMTS -> "3G"
            android.telephony.TelephonyManager.NETWORK_TYPE_EDGE,
            android.telephony.TelephonyManager.NETWORK_TYPE_GPRS -> "2G"
            else -> ""
          }
          mapOf("slot" to info.simSlotIndex + 1, "level" to level, "type" to type)
        } catch (e: Exception) {
          null
        }
      }
    } catch (e: Exception) {
      emptyList()
    }
  }

  private var callSince: Long? = null

  private fun phoneCallStatus(): Map<String, Any?> {
    val state = if (!hasPhoneState()) {
      "idle"
    } else {
      try {
        when (context.getSystemService(android.telephony.TelephonyManager::class.java).callState) {
          android.telephony.TelephonyManager.CALL_STATE_RINGING -> "ringing"
          android.telephony.TelephonyManager.CALL_STATE_OFFHOOK -> "offhook"
          else -> "idle"
        }
      } catch (e: Exception) {
        "idle"
      }
    }
    if (state == "offhook") {
      if (callSince == null) callSince = System.currentTimeMillis()
    } else {
      callSince = null
    }
    return mapOf("state" to state, "since" to callSince)
  }

  /**
   * The name of the Wi-Fi network the phone is connected to, or "" when it can't be told: Wi-Fi off or not connected,
   * Android keeps the name from apps without the precise-location permission (or with Location off).
   */
  private fun connectedWifiName(ctx: Context): String {
    return try {
      if (ctx.checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) return ""
      val wm = ctx.applicationContext.getSystemService(WifiManager::class.java) ?: return ""
      if (!wm.isWifiEnabled) return ""
      @Suppress("DEPRECATION")
      val ssid = wm.connectionInfo?.ssid ?: return ""
      val name = ssid.trim('"')
      if (name.isEmpty() || name == WifiManager.UNKNOWN_SSID) "" else name
    } catch (e: Exception) {
      ""
    }
  }

  private fun controlStatus(): Map<String, Any?> {
    val ctx = context
    val resolver = ctx.contentResolver
    val am = ctx.getSystemService(AudioManager::class.java)
    val nm = ctx.getSystemService(NotificationManager::class.java)

    val battery = ctx.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
    val level = battery?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
    val scale = battery?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
    val plugged = (battery?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0) != 0

    val location = ctx.getSystemService(LocationManager::class.java)
    val locationOn = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      location?.isLocationEnabled == true
    } else {
      @Suppress("DEPRECATION")
      Settings.Secure.getInt(resolver, Settings.Secure.LOCATION_MODE, 0) != 0
    }

    val bluetooth = try {
      ctx.getSystemService(BluetoothManager::class.java)?.adapter?.isEnabled
    } catch (e: SecurityException) {
      null
    }

    val ringer = when (am?.ringerMode) {
      AudioManager.RINGER_MODE_SILENT -> "silent"
      AudioManager.RINGER_MODE_VIBRATE -> "vibrate"
      else -> "normal"
    }
    val filter = nm?.currentInterruptionFilter ?: NotificationManager.INTERRUPTION_FILTER_ALL
    val maxVolume = am?.getStreamMaxVolume(AudioManager.STREAM_MUSIC) ?: 1

    return mapOf(
      "wifi" to (ctx.applicationContext.getSystemService(WifiManager::class.java)?.isWifiEnabled == true),
      "wifiName" to connectedWifiName(ctx),
      "bluetooth" to bluetooth,
      "torch" to torchOn,
      "hasTorch" to (torchCameraId != null),
      "ringerMode" to ringer,
      "doNotDisturb" to (filter != NotificationManager.INTERRUPTION_FILTER_ALL &&
        filter != NotificationManager.INTERRUPTION_FILTER_UNKNOWN),
      "autoRotate" to (Settings.System.getInt(resolver, Settings.System.ACCELEROMETER_ROTATION, 0) == 1),
      "location" to locationOn,
      "airplane" to (Settings.Global.getInt(resolver, Settings.Global.AIRPLANE_MODE_ON, 0) == 1),
      "brightness" to (Settings.System.getInt(resolver, Settings.System.SCREEN_BRIGHTNESS, 128) / 255.0),
      "autoBrightness" to (Settings.System.getInt(resolver, Settings.System.SCREEN_BRIGHTNESS_MODE, 0) ==
        Settings.System.SCREEN_BRIGHTNESS_MODE_AUTOMATIC),
      "mediaVolume" to ((am?.getStreamVolume(AudioManager.STREAM_MUSIC) ?: 0).toDouble() / maxVolume.coerceAtLeast(1)),
      "batteryLevel" to (if (level >= 0) Math.round(level * 100f / scale) else null),
      "charging" to plugged,
      "powerSave" to (ctx.getSystemService(PowerManager::class.java)?.isPowerSaveMode == true),
      // How hot the phone runs: 0 none, 1 light, 2 moderate, 3 severe and up (Android 10+). The launcher eases off
      // from moderate on, as an iPhone does when it heats up.
      "thermal" to (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        try { ctx.getSystemService(PowerManager::class.java)?.currentThermalStatus ?: 0 } catch (e: Exception) { 0 }
      } else 0),
      "mobileData" to (Settings.Global.getInt(resolver, "mobile_data", 1) == 1),
      "nfc" to (android.nfc.NfcAdapter.getDefaultAdapter(ctx)?.isEnabled == true),
      "darkTheme" to ((ctx.resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK) ==
        android.content.res.Configuration.UI_MODE_NIGHT_YES),
      "canWriteSettings" to Settings.System.canWrite(ctx),
      "hasDndAccess" to (nm?.isNotificationPolicyAccessGranted == true)
    )
  }

  private fun prefs() = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun isDefaultLauncher(): Boolean {
    val ctx = appContext.reactContext ?: return false
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      val roleManager = ctx.getSystemService(RoleManager::class.java)
      if (roleManager != null && roleManager.isRoleAvailable(RoleManager.ROLE_HOME)) {
        return roleManager.isRoleHeld(RoleManager.ROLE_HOME)
      }
    }
    val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
    @Suppress("DEPRECATION")
    val info = ctx.packageManager.resolveActivity(intent, PackageManager.MATCH_DEFAULT_ONLY)
    return info?.activityInfo?.packageName == ctx.packageName
  }

  private fun handlePhotoResult(resultCode: Int, uri: Uri?) {
    val promise = pendingPhotoPromise ?: return
    val target = pendingPhotoTarget
    pendingPhotoPromise = null
    if (resultCode != Activity.RESULT_OK || uri == null) {
      promise.resolve(null)
      return
    }
    Thread {
      try {
        promise.resolve(applyPhotoWallpaper(uri, target))
      } catch (e: Exception) {
        promise.reject("ERR_PHOTO", e.message ?: "Could not use the photo", e)
      }
    }.start()
  }

  /** Crops the photo to the screen, saves a copy and sets it as the wallpaper. Returns the copy's file:// URI. */
  private fun applyPhotoWallpaper(uri: Uri, target: String): String {
    val resolver = context.contentResolver
    val metrics = context.resources.displayMetrics
    val w = maxOf(metrics.widthPixels, 1)
    val h = maxOf(metrics.heightPixels, 1)

    val bounds = android.graphics.BitmapFactory.Options().apply { inJustDecodeBounds = true }
    resolver.openInputStream(uri)?.use { android.graphics.BitmapFactory.decodeStream(it, null, bounds) }
    var sample = 1
    while (bounds.outWidth / (sample * 2) >= w && bounds.outHeight / (sample * 2) >= h) sample *= 2
    val options = android.graphics.BitmapFactory.Options().apply { inSampleSize = sample }
    val source = resolver.openInputStream(uri)?.use { android.graphics.BitmapFactory.decodeStream(it, null, options) }
      ?: throw IllegalStateException("Could not read the photo")

    val orientation = try {
      resolver.openInputStream(uri)?.use {
        android.media.ExifInterface(it).getAttributeInt(
          android.media.ExifInterface.TAG_ORIENTATION,
          android.media.ExifInterface.ORIENTATION_NORMAL,
        )
      } ?: android.media.ExifInterface.ORIENTATION_NORMAL
    } catch (e: Exception) {
      android.media.ExifInterface.ORIENTATION_NORMAL
    }
    val degrees = when (orientation) {
      android.media.ExifInterface.ORIENTATION_ROTATE_90 -> 90f
      android.media.ExifInterface.ORIENTATION_ROTATE_180 -> 180f
      android.media.ExifInterface.ORIENTATION_ROTATE_270 -> 270f
      else -> 0f
    }
    val upright = if (degrees == 0f) {
      source
    } else {
      val turn = android.graphics.Matrix().apply { postRotate(degrees) }
      Bitmap.createBitmap(source, 0, 0, source.width, source.height, turn, true)
    }

    val out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
    val scale = maxOf(w.toFloat() / upright.width, h.toFloat() / upright.height)
    val fit = android.graphics.Matrix().apply {
      postScale(scale, scale)
      postTranslate((w - upright.width * scale) / 2f, (h - upright.height * scale) / 2f)
    }
    Canvas(out).drawBitmap(upright, fit, Paint(Paint.FILTER_BITMAP_FLAG))
    if (upright !== source) source.recycle()
    upright.recycle()

    val tag = if (target == "lock") "lock" else "home"
    val dir = context.filesDir
    dir.listFiles()?.filter { it.name.startsWith("wallpaper_$tag") }?.forEach { it.delete() }
    val file = java.io.File(dir, "wallpaper_${tag}_${System.currentTimeMillis()}.jpg")
    java.io.FileOutputStream(file).use { out.compress(Bitmap.CompressFormat.JPEG, 92, it) }

    val flags = when (target) {
      "home" -> WallpaperManager.FLAG_SYSTEM
      "lock" -> WallpaperManager.FLAG_LOCK
      else -> WallpaperManager.FLAG_SYSTEM or WallpaperManager.FLAG_LOCK
    }
    WallpaperManager.getInstance(context).setBitmap(out, null, true, flags)
    out.recycle()
    return "file://" + file.absolutePath
  }

  private fun openHomeSettings(activity: Activity) {
    val intent = Intent(Settings.ACTION_HOME_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    try {
      activity.startActivity(intent)
    } catch (e: Exception) {
      activity.startActivity(Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
  }
}
