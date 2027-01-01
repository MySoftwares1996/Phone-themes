package expo.modules.launcherkit

import android.app.KeyguardManager
import android.app.Activity
import android.app.role.RoleManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.LauncherApps
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.drawable.AdaptiveIconDrawable
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.Process
import android.os.UserHandle
import android.os.UserManager
import android.provider.MediaStore
import android.provider.Settings
import android.util.Base64
import android.view.HapticFeedbackConstants
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream
import java.util.concurrent.Executors
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.asCoroutineDispatcher

private const val REQUEST_HOME_ROLE = 4711
private const val REQUEST_WIDGET_BIND = 4714
private const val REQUEST_WIDGET_CONFIGURE = 4715
private const val REQUEST_LOCK_PHOTO = 4716
private const val REQUEST_PHOTOS = 4717
private const val PREFS = "launcher_kit"
private const val SETTINGS_PREFIX = "setting:"
private const val ICON_SIZE = 288

class LauncherKitModule : Module() {
  private var pendingRolePromise: Promise? = null
  /** A widget being added: its id and the promise that gets the id (or -1 when the user said no). */
  private var pendingWidgetId = -1
  private var pendingWidgetPromise: Promise? = null
  private var pendingPhotoPromise: Promise? = null
  private var pendingPhotosPromise: Promise? = null
  @Volatile private var torchOn = false
  @Volatile private var torchCameraId: String? = null
  private var torchCallback: android.hardware.camera2.CameraManager.TorchCallback? = null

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

  private fun lockPicture(uri: Uri): Bitmap? {
    if (Build.VERSION.SDK_INT >= 28) {
      // ImageDecoder turns a camera photo the right way up; BitmapFactory leaves it on its side.
      val source = android.graphics.ImageDecoder.createSource(context.contentResolver, uri)
      return android.graphics.ImageDecoder.decodeBitmap(source) { decoder, info, _ ->
        var sample = 1
        while (maxOf(info.size.width, info.size.height) / sample > 3200) sample *= 2
        decoder.setTargetSampleSize(sample)
        decoder.allocator = android.graphics.ImageDecoder.ALLOCATOR_SOFTWARE
      }
    }
    val bounds = android.graphics.BitmapFactory.Options().apply { inJustDecodeBounds = true }
    context.contentResolver.openInputStream(uri)?.use { android.graphics.BitmapFactory.decodeStream(it, null, bounds) }
    val options = android.graphics.BitmapFactory.Options().apply {
      inSampleSize = 1
      while (maxOf(bounds.outWidth, bounds.outHeight) / inSampleSize > 3200) inSampleSize *= 2
    }
    return context.contentResolver.openInputStream(uri)?.use { android.graphics.BitmapFactory.decodeStream(it, null, options) }
  }

  /** Copies the chosen picture into the app, no bigger than a screen needs; its file address, or null. */
  private fun saveLockPhoto(uri: Uri): String? = try {
    lockPicture(uri)?.let { picture ->
      // A new name each time, so the old picture is not shown from memory.
      context.filesDir.listFiles()?.filter { it.name.startsWith("lock_photo") }?.forEach { it.delete() }
      val file = java.io.File(context.filesDir, "lock_photo_${System.currentTimeMillis()}.jpg")
      file.outputStream().use { picture.compress(Bitmap.CompressFormat.JPEG, 90, it) }
      Uri.fromFile(file).toString()
    }
  } catch (e: Exception) {
    android.util.Log.w("PhoneThemes", "Lock photo not saved: ${e.javaClass.simpleName}")
    null
  }

  /** Copies the chosen pictures into the app. The page takes them over at once: those of the time before go. */
  private fun savePhotos(uris: List<Uri>): List<String> {
    val folder = java.io.File(context.cacheDir, "picked")
    folder.deleteRecursively()
    folder.mkdirs()
    return uris.mapIndexedNotNull { i, uri ->
      runCatching {
        lockPicture(uri)?.let { picture ->
          val file = java.io.File(folder, "photo_${System.currentTimeMillis()}_$i.jpg")
          file.outputStream().use { picture.compress(Bitmap.CompressFormat.JPEG, 90, it) }
          picture.recycle()
          Uri.fromFile(file).toString()
        }
      }.onFailure { android.util.Log.w("PhoneThemes", "Photo not saved: ${it.javaClass.simpleName}") }.getOrNull()
    }
  }

  // ---- Change events: the app reads when something changed instead of checking every second or two ----

  private val changes = Handler(Looper.getMainLooper())
  @Volatile
  private var notesWait = false
  private val sendNotes = Runnable {
    notesWait = false
    runCatching { sendEvent("onNotificationsChanged") }
  }
  private val sendStatus = Runnable {
    runCatching { sendEvent("onStatusChanged") }
    // A new battery level stands on the home screen: the kept picture of it is taken anew, or the old level shows for a moment.
    runCatching { RecentApps.rests(900) }
  }
  /** Light or dark while the launcher is in front (by the clock, or the switch in its own Control Center): nothing else tells its pages. */
  private val looks = object : android.content.ComponentCallbacks {
    override fun onConfigurationChanged(newConfig: android.content.res.Configuration) {
      val dark = newConfig.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK
      if (dark == darkness) return
      darkness = dark
      changes.removeCallbacks(sendStatus)
      changes.postDelayed(sendStatus, 50)
    }

    @Deprecated("Android asks for it")
    override fun onLowMemory() = Unit
  }
  private var darkness = 0
  private var lastBattery = -1
  private var statusWatching = false

  /** A burst of changes (an app posting several notifications) is sent as one event. */
  private val notesListener: () -> Unit = {
    // The first of them starts the wait. Begun anew with each one, a download that counts up quickly kept every other
    // notification from being told of until it was done.
    if (!notesWait) {
      notesWait = true
      changes.postDelayed(sendNotes, 150)
    }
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

  /** What takes long to read has a line of its own: every other order to the phone would wait behind it. */
  private val reading = CoroutineScope(SupervisorJob() + Executors.newSingleThreadExecutor().asCoroutineDispatcher())

  override fun definition() = ModuleDefinition {
    Name("LauncherKit")

    Events("onHomePress", "onShowRecents", "onOpenSettings", "onNotificationsChanged", "onStatusChanged", "onPanelBack")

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

    /** A short tap felt in the hand when something is held; follows the phone's own setting. */
    Function("haptic") {
      val view = appContext.currentActivity?.window?.decorView ?: return@Function false
      view.post { view.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS) }
      true
    }

    /** What a touch feels like ([Feel]): "tick", "tap", "on", "off", "hold", "past", "back", "done", "no". */
    Function("feel") { kind: String, strong: Boolean -> Feel.play(context, appContext.currentActivity?.window?.peekDecorView(), kind, strong) }

    /** The highest speed of this screen in pictures a second, 0 when it does not say. */
    Function("screenSpeed") { appContext.currentActivity?.let { runCatching { Launching.most(it) }.getOrNull() }?.toDouble() ?: 0.0 }
    // "fastScreen" was changed under Settings: at once, not only on the next screen.
    Function("applyScreenSpeed") {
      changes.post { OwnScreens.speed() }
      Unit
    }

    // Opens another app's screen without waiting for it to report back. A launch that waits for a result can be
    // left waiting, and every later one is then refused ("App info" doing nothing until the app restarts).
    Function("startScreen") { action: String, data: String?, category: String?, flags: Int ->
      val intent = Intent(action).addFlags(flags or Intent.FLAG_ACTIVITY_NEW_TASK)
      if (data != null) intent.data = Uri.parse(data)
      if (category != null) intent.addCategory(category)
      // Throws when nothing answers, so the caller can try something else.
      (appContext.currentActivity ?: context).startActivity(intent, Launching.soft()?.toBundle())
    }

    // ---- Lock screen ----

    Function("supportsLockScreen") { true }
    Function("supportsChargingAnimation") { true }
    Function("supportsChargeReminder") { true }
    Function("supportsBatterySize") { true }
    Function("supportsBluetoothBattery") { true }
    Function("supportsBlackBar") { true }
    Function("supportsVolumeKeys") { true }
    // "Extra dim" in the Control Center, and "Low battery" in the pill.
    Function("supportsExtraDim") { true }
    Function("supportsLowBattery") { true }
    // The free room of the status bar, "Automatic".
    Function("supportsBarRoom") { true }
    // The theme's keyboard for every app, without Android's lists and questions: an accessibility service may do that for a
    // keyboard of its own app. False where it can't, and the person has to.
    Function("putKeyboard") { id: String ->
      val keys = LockScreenService.instance?.softKeyboardController
      keys != null && runCatching {
        if (Build.VERSION.SDK_INT >= 33) keys.setInputMethodEnabled(id, true)
        Build.VERSION.SDK_INT >= 30 && keys.switchToInputMethod(id)
      }.onFailure { android.util.Log.w("PhoneThemes", "Keyboard: ${it.javaClass.simpleName}") }.getOrDefault(false)
    }
    Function("keyboardInUse") { Settings.Secure.getString(context.contentResolver, Settings.Secure.DEFAULT_INPUT_METHOD) ?: "" }
    // The Night routine was changed in Settings.
    Function("nightChanged") { NightRoutine.soon(context) }
    // Another Focus, or what is chosen for one.
    Function("focusChanged") { FocusModes.soon(context) }
    // The charging clock, the taps on the back or a limit was changed in Settings.
    Function("extrasChanged") {
      changes.post { LockScreenService.instance?.extras() }
      Unit
    }
    // The time in each app on the last days, today last. Empty without "Usage access".
    AsyncFunction("getScreenTimeAsync") { days: Int -> ScreenTime.read(context, days.coerceIn(1, 7)) }.runOnQueue(reading)
    // A page of this app's own Settings, from a centre.
    Function("openOwnPage") { page: String ->
      runCatching {
        (appContext.currentActivity ?: context).startActivity(
          Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).setPackage(context.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            .putExtra(RecentApps.QUIET, true).putExtra(RecentApps.PAGE, page),
        )
      }.isSuccess
    }
    // How tall the status bar is, in dp. Pages keep this much room when the launcher draws it and Android's is away.
    Function("statusBarHeight") { StatusStrip.heightOf(context) / context.resources.displayMetrics.density.toDouble() }
    Function("isLockServiceOn") { LockScreenService.isOn(context) }
    // A centre in its own window, the same one a swipe from the top edge opens. False where it can't be shown.
    Function("openPanelWindow") { panel: String ->
      val locked = context.getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true
      if (!locked) PanelActivity.open(context, panel)
      !locked
    }
    Function("openLockServiceSettings") {
      context.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
    // Banking apps refuse to run while any accessibility service is on: the owner can have it switched off from here.
    // Only Android's Settings can switch it on again.
    Function("turnOffLockService") { LockScreenService.instance?.disableSelf() != null }
    Function("callIslandShowing") { CallIsland.showing }
    // The launcher's own calls stand in the black pill of its status bar: no other pill, and no room for one.
    Function("callInBar") { OwnScreens.strip?.takesCalls == true }

    /** Whether that pill, and the one over other screens, also shows a call that still rings. */
    Function("ringsInPill") { true }
    // The dark tint of a centre goes to this strength in this many milliseconds: the status bar over it goes along.
    Function("panelTint") { part: Double, time: Double ->
      changes.post { OwnScreens.strip?.tint(part.toFloat(), time.toLong()) }
      Unit
    }
    // What is behind a centre is blurred this much (a part of its full strength) in this many milliseconds: with the page.
    Function("panelBlur") { part: Double, time: Double ->
      changes.post { PanelActivity.front?.get()?.blur(part.toFloat(), time.toLong(), true) }
      Unit
    }
    // The centre with this number (its launch prop "page") has gone up and away.
    Function("panelGone") { page: Int ->
      changes.post { PanelActivity.front?.get()?.gone(page) }
      Unit
    }
    Function("unlockLockScreen") {
      val lock = LockScreenActivity.current ?: return@Function false
      lock.runOnUiThread { lock.unlock() }
      true
    }
    Function("toggleTorch") {
      try {
        val cameras = context.getSystemService(android.hardware.camera2.CameraManager::class.java) ?: return@Function false
        val id = cameras.cameraIdList.firstOrNull {
          cameras.getCameraCharacteristics(it).get(android.hardware.camera2.CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
        } ?: return@Function false
        cameras.setTorchMode(id, !torchOn)
        torchOn = !torchOn
        torchOn
      } catch (e: Exception) {
        false
      }
    }
    Function("openCamera") {
      val locked = context.getSystemService(android.app.KeyguardManager::class.java)?.isKeyguardLocked == true
      val action = if (locked) MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA_SECURE else MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA
      runCatching { context.startActivity(Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), Launching.soft()?.toBundle()) }.isSuccess
    }
    AsyncFunction("cutOutLockPhotoAsync") { promise: Promise ->
      val context = appContext.reactContext
      if (context == null) promise.resolve(null) else Thread { SubjectCutOut.run(context, promise) }.start()
    }

    AsyncFunction("pickLockPhotoAsync") { promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.resolve(null)
      } else {
        pendingPhotoPromise?.resolve(null)
        pendingPhotoPromise = promise
        try {
          activity.startActivityForResult(
            Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*"),
            REQUEST_LOCK_PHOTO
          )
        } catch (e: Exception) {
          pendingPhotoPromise = null
          promise.resolve(null)
        }
      }
    }

    /** The gallery apps that can be asked for photos. */
    AsyncFunction("getPhotoAppsAsync") { PhotoApps.list(context) }

    /** One photo or several out of the gallery `app`, or of Android's file page (""): the addresses of the launcher's own copies. */
    AsyncFunction("pickPhotosAsync") { app: String, many: Boolean, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.resolve(emptyList<String>())
      } else {
        pendingPhotosPromise?.resolve(emptyList<String>())
        pendingPhotosPromise = promise
        if (!PhotoApps.open(activity, app, many, REQUEST_PHOTOS)) {
          pendingPhotosPromise = null
          promise.reject("ERR_PHOTOS", "No app opened to choose photos", null)
        }
      }
    }

    /** The size of one of those copies, and where the faces in it are. */
    AsyncFunction("lookAtPhotoAsync") { from: String -> PhotoFrame.look(Uri.parse(from)) }

    /** A part of one (left, top, width, height as shares of it) as a file of its own, `most` pixels long at the most. */
    AsyncFunction("cutPhotoAsync") { from: String, box: List<Double>, blur: Boolean, most: Int -> PhotoFrame.cut(context, Uri.parse(from), box, blur, most) }

    // Home button / gesture bar pressed: the home screen goes back to its first page.
    OnNewIntent { intent ->
      val page = intent.getStringExtra(RecentApps.PAGE)
      if (intent.getBooleanExtra(RecentsOverride.EXTRA, false)) sendEvent("onShowRecents")
      else if (page != null) sendEvent("onOpenSettings", mapOf("page" to page))
      else if (intent.hasCategory(Intent.CATEGORY_HOME) && !intent.getBooleanExtra(RecentApps.QUIET, false)) {
        if (!intent.getBooleanExtra(RecentApps.UNSEEN, false)) runCatching { RecentApps.homePressed() }
        sendEvent("onHomePress")
      }
    }

    OnCreate {
      appContext.reactContext?.let { CrashLog.install(it) }
      PanelActivity.onBack = { part -> runCatching { sendEvent("onPanelBack", mapOf("part" to part.toDouble())) } }
      // Which of the launcher's own screens is in front, for its status bar.
      val here = appContext.currentActivity
      Handler(Looper.getMainLooper()).post { runCatching { OwnScreens.install(context, here) } }
      runCatching {
        val cameras = context.getSystemService(android.hardware.camera2.CameraManager::class.java) ?: return@runCatching
        torchCameraId = cameras.cameraIdList.firstOrNull {
          cameras.getCameraCharacteristics(it).get(android.hardware.camera2.CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
        }
        val callback = object : android.hardware.camera2.CameraManager.TorchCallback() {
          override fun onTorchModeChanged(cameraId: String, enabled: Boolean) {
            if (cameraId == torchCameraId) torchOn = enabled
          }
        }
        torchCallback = callback
        cameras.registerTorchCallback(callback, Handler(Looper.getMainLooper()))
      }
      NotificationCenterService.listeners.add(notesListener)
      darkness = context.resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK
      context.applicationContext.registerComponentCallbacks(looks)
      try {
        val filter = IntentFilter().apply {
          addAction(Intent.ACTION_BATTERY_CHANGED)
          addAction(Intent.ACTION_POWER_CONNECTED)
          addAction(Intent.ACTION_POWER_DISCONNECTED)
          addAction(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED)
          addAction(HOTSPOT_CHANGED)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
          // Only system broadcasts are wanted: other apps may not send these to the launcher.
          context.registerReceiver(statusReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
          context.registerReceiver(statusReceiver, filter)
        }
        statusWatching = true
      } catch (e: Exception) {
        // Left unreported, the battery widget went stale with no trace.
        android.util.Log.w("PhoneThemes", "Status receiver not registered: ${e.message}")
      }
    }

    OnDestroy {
      PanelActivity.onBack = null
      NotificationCenterService.listeners.remove(notesListener)
      runCatching { context.applicationContext.unregisterComponentCallbacks(looks) }
      torchCallback?.let { callback ->
        runCatching { context.getSystemService(android.hardware.camera2.CameraManager::class.java)?.unregisterTorchCallback(callback) }
      }
      torchCallback = null
      changes.removeCallbacksAndMessages(null)
      notesWait = false
      if (statusWatching) {
        try {
          context.unregisterReceiver(statusReceiver)
        } catch (e: Exception) {
        }
        statusWatching = false
      }
    }

    // ---- Widgets from other apps ----

    View(HostedWidgetView::class) {
      Events("onHold")
      Prop("clear") { view: HostedWidgetView, clear: Boolean ->
        view.setClear(clear)
      }
      Prop("lightWords") { view: HostedWidgetView, light: Boolean ->
        view.setLightWords(light)
      }
      Prop("widgetId") { view: HostedWidgetView, id: Int ->
        view.setWidgetId(id)
      }
    }

    // ---- Liquid Glass ----

    /** Whether this phone can draw it: from Android 13 on. */
    Function("liquidGlass") { Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU }

    View(LiquidGlassView::class) {
      Name("LiquidGlassView")
      Prop("behind") { view: LiquidGlassView, id: String -> view.behind = id }
      Prop("parts") { view: LiquidGlassView, parts: List<String> -> view.parts = parts }
      Prop("words") { view: LiquidGlassView, words: String -> view.words = words }
      Prop("pen") { view: LiquidGlassView, pen: Float -> view.pen = pen }
      Prop("clarity") { view: LiquidGlassView, clarity: Float -> view.clarity = clarity }
      Prop("colours") { view: LiquidGlassView, colours: List<String> -> view.colours = colours.map { android.graphics.Color.parseColor(it) }.toIntArray() }
      Prop("ends") { view: LiquidGlassView, ends: List<Float> -> view.ends = ends.toFloatArray() }
      Prop("plain") { view: LiquidGlassView, plain: Boolean -> view.plain = plain }
      Prop("round") { view: LiquidGlassView, round: Float -> view.round = round }
      Prop("shade") { view: LiquidGlassView, shade: Float -> view.shade = shade }
      Prop("top") { view: LiquidGlassView, top: Float -> view.top = top }
      Prop("tall") { view: LiquidGlassView, tall: Float -> view.tall = tall }
      Prop("still") { view: LiquidGlassView, still: Boolean -> view.still = still }
      OnViewDidUpdateProps { view: LiquidGlassView -> view.ready() }
    }

    OnActivityEntersForeground {
      appContext.reactContext?.let { WidgetHost.startListening(it) }
      appContext.reactContext?.let { at -> android.os.Handler(android.os.Looper.getMainLooper()).post { HomeWallpaper.atHome(at, true) } }
      // Tell the phone this window may reach under the camera cut-out. Without it some phones (ColorOS) keep their
      // own status bar on top of the app, and leave a band of wallpaper colour above the home.
      // On Android's main thread: a window may only be changed there.
      appContext.currentActivity?.let { a ->
        a.runOnUiThread {
          try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
              val lp = a.window.attributes
              if (lp.layoutInDisplayCutoutMode != android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES) {
                lp.layoutInDisplayCutoutMode = android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
                a.window.attributes = lp
              }
            }
          } catch (e: Exception) {
            android.util.Log.w("PhoneThemes", "cut-out mode: ${e.message}")
          }
        }
      }
    }

    OnActivityEntersBackground {
      appContext.reactContext?.let { WidgetHost.stopListening(it) }
      appContext.reactContext?.let { at -> android.os.Handler(android.os.Looper.getMainLooper()).post { HomeWallpaper.atHome(at, false) } }
    }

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

    /** This app's own recent warnings and errors from Android's log, for the problem report. */
    AsyncFunction("getRecentLogAsync") { lines: Int ->
      try {
        val process = ProcessBuilder(
          "logcat", "-d", "-t", lines.coerceIn(20, 1000).toString(), "--pid=${android.os.Process.myPid()}", "*:W"
        ).redirectErrorStream(true).start()
        val out = process.inputStream.bufferedReader().use { it.readText() }
        process.waitFor()
        // The launcher's own notes first: the phone's screen-animation noise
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
        val recents = LockScreenService.instance?.let { runCatching { "Recent apps: ${HomeEdge.says(it)}\n\n" }.getOrNull() }.orEmpty()
        (recents + if (own.isBlank()) tail else "Launcher notes:\n$own\n\nEverything recent:\n$tail").ifBlank { null }
      } catch (e: Exception) {
        null
      }
    }.runOnQueue(reading)

    /** The launcher's last crash (time and what failed), or null. */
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

    /** Every widget the installed apps offer. */
    Function("getWidgetProviders") {
      WidgetHost.providers(context)
    }

    /** A widget's picture for the gallery, as a data URI (null when it has none). */
    AsyncFunction("getWidgetPreviewAsync") { provider: String ->
      WidgetHost.preview(context, provider)
    }.runOnQueue(reading)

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

    // ---- Calls and contacts (Favourites and Recent calls widgets) ----

    /** Starts a call; without the phone permission it opens the phone's dial pad with the number filled in. */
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

    AsyncFunction("getRecentCallsAsync") { limit: Int ->
      try {
        PhoneData.recents(context, limit)
      } catch (e: SecurityException) {
        emptyList<Map<String, Any?>>()
      }
    }

    AsyncFunction("getContactsAsync") {
      try {
        PhoneData.contacts(context)
      } catch (e: SecurityException) {
        emptyList<Map<String, Any?>>()
      }
    }

    // ---- Notifications (App and Music widgets) ----

    /** Whether the user turned on "Notification access" for the launcher. */
    Function("setRecentsOverride") { on: Boolean ->
      RecentsOverride.set(context, on)
    }

    Function("setRecentsColors") { colors: List<String> ->
      RecentsOverride.setColors(context, colors)
    }

    Function("setRecentsPicture") { layers: List<String>, dark: Double ->
      RecentsOverride.setPicture(context, layers, dark)
    }

    Function("setPhoneWallpaper") { key: String, layers: List<String>, dark: Double ->
      HomeWallpaper.want(context, key, layers, dark)
    }

    /** How the wallpaper hangs on the lock screen: it hides the phone's own lock screen until the launcher's is there. */
    Function("setLockPicture") { layers: List<String>, dark: Double ->
      LockCover.setPicture(context, layers, dark)
    }

    Function("recentsShown") {
      RecentsOverride.uncover()
    }

    /** The launcher's own recent apps, over everything. False where they can't be shown: the page draws them then. */
    Function("openRecents") {
      RecentApps.ask()
    }

    Function("hasUsageAccess") {
      RecentsOverride.hasUsageAccess(context)
    }

    Function("requestUsageAccess") {
      openSettings(Intent(android.provider.Settings.ACTION_USAGE_ACCESS_SETTINGS))
    }

    Function("getUsedApps") {
      RecentsOverride.usedApps(context)
    }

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

    Function("supportsNotificationActions") { true }
    Function("dismissNotification") { key: String -> NotificationCenterService.dismiss(key) }
    /** From the lock screen, Android's unlock comes first. */
    Function("openNotification") { key: String ->
      val open = NotificationCenterService.opener(context, key)
      val lock = LockScreenActivity.current?.takeIf { LockScreenActivity.locked(context) }
      if (open != null) {
        if (lock != null) lock.runOnUiThread { lock.unlock { open(lock) } } else open(context)
      }
      open != null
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

    // ---- The phone ----

    /** Battery level, charging, Battery saver, heat level and Dark theme. */
    Function("getPhoneStatus") {
      phoneStatus()
    }

    /** Steps taken today from the phone's step counter, or -1 when it has none or "Physical activity" is not allowed. */
    Function("getStepsToday") {
      Steps.today(context)
    }

    /** Pulls down the system notification shade (quick = true: the full quick settings). */
    Function("expandSystemShade") { quick: Boolean ->
      TopSwipe.allowSystem()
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

    /** Opens the system "Default home app" settings screen. */
    Function("openHomeSettings") {
      appContext.currentActivity?.let { openHomeSettings(it) }
    }

    OnActivityResult { activity, payload ->
      if (payload.requestCode == REQUEST_LOCK_PHOTO) {
        val promise = pendingPhotoPromise ?: return@OnActivityResult
        pendingPhotoPromise = null
        val uri = if (payload.resultCode == Activity.RESULT_OK) payload.data?.data else null
        if (uri == null) promise.resolve(null) else Thread { promise.resolve(saveLockPhoto(uri)) }.start()
        return@OnActivityResult
      }
      if (payload.requestCode == REQUEST_PHOTOS) {
        val promise = pendingPhotosPromise ?: return@OnActivityResult
        pendingPhotosPromise = null
        val uris = if (payload.resultCode == Activity.RESULT_OK) PhotoApps.chosen(payload.data) else emptyList()
        if (uris.isEmpty()) {
          promise.resolve(emptyList<String>())
          return@OnActivityResult
        }
        // They take a moment each.
        if (uris.size > 2) android.widget.Toast.makeText(activity, "Adding ${uris.size} photos…", android.widget.Toast.LENGTH_SHORT).show()
        Thread {
          val saved = savePhotos(uris)
          if (saved.isEmpty()) promise.reject("ERR_PHOTOS", "None of the photos could be read", null) else promise.resolve(saved)
        }.start()
        return@OnActivityResult
      }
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
     * All apps with a launcher icon, sorted by name (this app excluded),
     * including cloned apps ("Dual apps", "App cloner") and work apps: those
     * live in another profile of the phone, and their packageName is
     * "<package>@<profile serial>" so JS can tell them apart.
     */
    AsyncFunction("getInstalledAppsAsync") {
      val own = runCatching { context.getSystemService(LauncherApps::class.java).getActivityList(null, Process.myUserHandle()) }.getOrNull().orEmpty()
        .filter { it.componentName.packageName != context.packageName }.map { it.componentName.packageName to it }.distinctBy { it.first }
      (own + Copies.all(context)).map { (id, page) ->
        mapOf("packageName" to id, "label" to page.label.toString())
      }.sortedWith(compareBy({ (it["label"] as String).lowercase() }, { "@" in (it["packageName"] as String) }))
    }.runOnQueue(reading)

    /** Opens a cloned or work app ("<package>@<profile serial>") in its own profile. */
    Function("launchProfileApp") { id: String ->
      Copies.start(context, id, null)
    }

    /** Android's own page about a cloned or work app. */
    Function("openAppDetails") { id: String ->
      runCatching { Copies.details(appContext.currentActivity ?: context, id, null) }.getOrDefault(false)
    }

    /**
     * Opens an app, a cloned or a work one too, out of the icon that was touched. [place]: its left, top, width and height
     * in dp on the screen in front; left empty, the finger's place is taken. [way]: "icon", it grows out of it, or "reveal", it is
     * uncovered from there. False when there is no such app.
     */
    Function("openAppFrom") { id: String, place: List<Double>, way: String ->
      val (name, user) = splitAppId(id)
      if (user == null && '@' in id) false else Launching.open(context, appContext.currentActivity, name, user, place, way)
    }

    /**
     * Starts one of an app's own shortcuts (those shown on a long press of its icon), found by a word in its name,
     * such as a payment app's "Scan". False when this is not the home app or the app offers no such shortcut.
     */
    Function("openShortcut") { pkg: String, word: String ->
      if (Build.VERSION.SDK_INT < 25) return@Function false
      runCatching {
        val launcherApps = context.getSystemService(LauncherApps::class.java)
        if (!launcherApps.hasShortcutHostPermission()) return@runCatching false
        val query = LauncherApps.ShortcutQuery().setPackage(pkg).setQueryFlags(
          LauncherApps.ShortcutQuery.FLAG_MATCH_MANIFEST or LauncherApps.ShortcutQuery.FLAG_MATCH_DYNAMIC or
            LauncherApps.ShortcutQuery.FLAG_MATCH_PINNED,
        )
        val shortcuts = launcherApps.getShortcuts(query, Process.myUserHandle()).orEmpty().filter { it.isEnabled }
        val names = shortcuts.map { "${it.id} ${it.shortLabel} ${it.longLabel ?: ""}".lowercase() }
        val at = names.indexOfFirst { word in it }
        if (at < 0) {
          android.util.Log.w("PhoneThemes", "No '$word' shortcut in $pkg among: ${names.joinToString(" | ")}")
          false
        } else {
          launcherApps.startShortcut(shortcuts[at], null, Launching.soft()?.toBundle())
          true
        }
      }.getOrDefault(false)
    }

    /**
     * An app's own icon as a transparent PNG data URI, '' when it can't be read. Old square icons get rounded
     * corners: cornerRatio is their radius as a fraction of the icon size.
     */
    AsyncFunction("getAppIconAsync") { packageName: String, cornerRatio: Double ->
      val (pkg, user) = splitAppId(packageName)
      val icon = try {
        if (user != null) {
          // A cloned/work app: its own icon (unbadged; the badge is drawn below).
          context.getSystemService(LauncherApps::class.java).getActivityList(pkg, user).firstOrNull()
            ?.getIcon(0)?.mutate() ?: return@AsyncFunction ""
        } else {
          if (OwnApps.isOne(pkg)) {
            context.packageManager.getActivityIcon(OwnApps.page(context, pkg)!!).mutate()
          } else {
            context.packageManager.getApplicationIcon(pkg).mutate()
          }
        }
      } catch (e: PackageManager.NameNotFoundException) {
        return@AsyncFunction ""
      } catch (e: SecurityException) {
        return@AsyncFunction ""
      }
      val bitmap = Bitmap.createBitmap(ICON_SIZE, ICON_SIZE, Bitmap.Config.ARGB_8888)
      val canvas = Canvas(bitmap)
      icon.setBounds(0, 0, ICON_SIZE, ICON_SIZE)
      icon.draw(canvas)
      // Android shapes adaptive icons itself; old square icons get the same rounded corners.
      if (icon !is AdaptiveIconDrawable) clearOutsideRoundRect(canvas, cornerRatio.toFloat())
      if (user != null) Copies.badge(canvas, ICON_SIZE.toFloat())
      val out = ByteArrayOutputStream()
      bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
      bitmap.recycle()
      "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    }.runOnQueue(reading)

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

    /** The App Library or Search lies over the home screen, or has gone (see `RecentApps.covered`). */
    Function("setHomeCovered") { covered: Boolean ->
      Handler(Looper.getMainLooper()).post { runCatching { RecentApps.covered(covered) } }
    }

    /** Back on the call screen: it goes into the pill at the top. False where that can't be, and Android does it its own way. */
    Function("callLeaves") { runCatching { CallFlight.leave() }.getOrDefault(false) }

    /** Back on the first page of the phone app or Messages: it goes into its icon. False where Android is to do it. */
    Function("backHome") { runCatching { RecentApps.backs() }.getOrDefault(false) }

    /** A finger goes up on the call screen: the page follows it from now on (CallFlight). */
    Function("callPulled") { Handler(Looper.getMainLooper()).post { runCatching { CallFlight.pulled() } } }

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

  /** "<package>@<serial>" → the package and its profile; a plain package → (package, null). */
  private fun splitAppId(id: String): Pair<String, UserHandle?> {
    val at = id.lastIndexOf('@')
    if (at < 0) return id to null
    val serial = id.substring(at + 1).toLongOrNull() ?: return id to null
    val user = context.getSystemService(UserManager::class.java).getUserForSerialNumber(serial)
    return id.substring(0, at) to user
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

  private fun phoneStatus(): Map<String, Any?> {
    val ctx = context
    val power = ctx.getSystemService(PowerManager::class.java)
    val battery = ctx.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
    val level = battery?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
    val scale = battery?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
    return mapOf(
      "batteryLevel" to (if (level >= 0) Math.round(level * 100f / scale) else null),
      "charging" to ((battery?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0) != 0),
      "powerSave" to (power?.isPowerSaveMode == true),
      // How hot the phone runs: 0 none, 1 light, 2 moderate, 3 severe and up (Android 10+). The launcher eases off
      // from moderate on, as an iPhone does when it heats up.
      "thermal" to (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        try { power?.currentThermalStatus ?: 0 } catch (e: Exception) { 0 }
      } else 0),
      "darkTheme" to ((ctx.resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK) ==
        android.content.res.Configuration.UI_MODE_NIGHT_YES)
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

  private fun openHomeSettings(activity: Activity) {
    val intent = Intent(Settings.ACTION_HOME_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    try {
      activity.startActivity(intent)
    } catch (e: Exception) {
      activity.startActivity(Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
  }
}
