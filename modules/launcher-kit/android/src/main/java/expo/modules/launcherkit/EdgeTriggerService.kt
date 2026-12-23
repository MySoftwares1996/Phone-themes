package expo.modules.launcherkit

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.widget.FrameLayout
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import kotlin.math.abs

/**
 * Keeps two thin touch zones with small handles just under the status bar,
 * over every app: swiping down from the left one opens the notification
 * centre, from the right one the control centre, like iOS. (Android's status
 * bar is above all app windows, so a swipe that starts on it always opens the
 * system shade; the zones sit right below it.)
 * Runs as a foreground service (Android requires it for an always-on overlay)
 * and needs the "Display over other apps" permission.
 */
class EdgeTriggerService : Service() {
  private val zones = mutableListOf<View>()
  private val handles = mutableListOf<View>()

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    try {
      startInForeground()
    } catch (e: Exception) {
      lastError = "Android didn't let it start: ${e.javaClass.simpleName}"
      finishStart()
      stopSelf()
      return
    }
    // A stop asked for while this start was still on its way (see stop()) is carried out now, after startForeground.
    if (finishStart()) {
      stopSelf()
      return
    }
    ensureZones()
    applyHandleVisibility()
  }

  // Also called on every later start (the launcher syncs whenever it comes to
  // the front), so handles that failed to show get another try.
  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    // Every startForegroundService() must be answered with startForeground(), also when the service was already running.
    runCatching { startInForeground() }
    if (finishStart()) {
      stopSelf()
      return START_NOT_STICKY
    }
    ensureZones()
    applyHandleVisibility()
    return START_STICKY
  }

  override fun onDestroy() {
    val wm = getSystemService(WINDOW_SERVICE) as WindowManager
    zones.forEach { runCatching { wm.removeView(it) } }
    zones.clear()
    handles.clear()
    shownZones = 0
    super.onDestroy()
  }

  private fun ensureZones() {
    if (zones.isNotEmpty()) return
    if (!Settings.canDrawOverlays(this)) {
      lastError = "Display over other apps is off"
      stopSelf()
      return
    }
    try {
      addZone(Gravity.TOP or Gravity.START, PANEL_NOTIFICATIONS)
      addZone(Gravity.TOP or Gravity.END, PANEL_CONTROLS)
      lastError = null
    } catch (e: Exception) {
      lastError = "The handles couldn't be shown: ${e.javaClass.simpleName}"
    }
    shownZones = zones.size
  }

  /** The small pills are drawn only when the user switched them on in Settings (off by default); the swipe zones work either way. */
  private fun applyHandleVisibility() {
    val show = getSharedPreferences("launcher_kit", MODE_PRIVATE).getString("setting:edgeHandlesVisible", "0") == "1"
    handles.forEach { it.visibility = if (show) View.VISIBLE else View.INVISIBLE }
  }

  private fun startInForeground() {
    val nm = getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      nm.createNotificationChannel(
        NotificationChannel(CHANNEL, "Control centre", NotificationManager.IMPORTANCE_MIN).apply {
          description = "Keeps the control centre swipe zone ready in every app"
          setShowBadge(false)
        }
      )
    }
    val notification = (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(this, CHANNEL)
    else @Suppress("DEPRECATION") Notification.Builder(this))
      .setSmallIcon(android.R.drawable.ic_menu_manage)
      .setContentTitle("Control and notification centre ready")
      .setContentText("Swipe down from the handles under the status bar")
      .setOngoing(true)
      .build()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }
  }

  @SuppressLint("ClickableViewAccessibility")
  private fun addZone(gravity: Int, panel: String) {
    val wm = getSystemService(WINDOW_SERVICE) as WindowManager
    val metrics = resources.displayMetrics
    val density = metrics.density
    val statusBarId = resources.getIdentifier("status_bar_height", "dimen", "android")
    val statusBar = if (statusBarId > 0) resources.getDimensionPixelSize(statusBarId) else (24 * density).toInt()
    val trigger = 18 * density
    // Android's status bar sits above every app window and takes any swipe that
    // starts on it, so the zone is a thin strip just below it, with a small
    // handle. Thin, so it barely covers the top of the app underneath.
    val zoneHeight = (22 * density).toInt()

    val view = FrameLayout(this)
    val handle = View(this).apply {
      background = GradientDrawable().apply {
        // Light pill with a dark rim, so it shows on light and dark screens alike.
        cornerRadius = 3.5f * density
        setColor(0xE6FFFFFF.toInt())
        setStroke((1.2f * density).toInt().coerceAtLeast(1), 0x73000000)
      }
    }
    handles.add(handle)
    view.addView(
      handle,
      FrameLayout.LayoutParams((52 * density).toInt(), (7 * density).toInt()).apply {
        this.gravity = (if (gravity and Gravity.END == Gravity.END) Gravity.END else Gravity.START) or Gravity.TOP
        topMargin = (4 * density).toInt()
        marginStart = (22 * density).toInt()
        marginEnd = (22 * density).toInt()
      }
    )
    var startY = 0f
    var startX = 0f
    var fired = false
    view.setOnTouchListener { _, e ->
      when (e.actionMasked) {
        MotionEvent.ACTION_DOWN -> {
          startX = e.rawX
          startY = e.rawY
          fired = false
        }
        MotionEvent.ACTION_MOVE -> {
          val dy = e.rawY - startY
          if (!fired && dy > trigger && dy > abs(e.rawX - startX)) {
            fired = true
            openPanel(this, panel)
          }
        }
      }
      true
    }

    val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
    } else {
      @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE
    }
    val params = WindowManager.LayoutParams(
      (metrics.widthPixels * 0.3f).toInt(),
      zoneHeight,
      type,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
        WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
      PixelFormat.TRANSLUCENT
    ).apply {
      this.gravity = gravity
      y = statusBar
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
      }
    }
    wm.addView(view, params)
    zones.add(view)
  }

  companion object {
    private const val CHANNEL = "control_centre_edge"
    private const val NOTIFICATION_ID = 4712

    /** How many handles are on screen now (0 when the service isn't running). */
    @Volatile var shownZones = 0

    /** Why the handles aren't showing, when known. */
    @Volatile var lastError: String? = null

    const val PANEL_CONTROLS = "controls"
    const val PANEL_NOTIFICATIONS = "notifications"

    fun openPanel(context: Context, panel: String) {
      // Never behind the lock: Android would keep the panel waiting and show it on unlock, long after the swipe.
      if (context.getSystemService(android.app.KeyguardManager::class.java)?.isKeyguardLocked == true) return
      context.startActivity(
        Intent(context, ControlCenterActivity::class.java)
          .putExtra(ControlCenterActivity.EXTRA_PANEL, panel)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION)
      )
    }

    private val lock = Any()

    /** A startForegroundService() has been sent and the service has not yet called startForeground(). */
    private var startPending = false

    /** stop() was asked for while a start was pending: done as soon as the service is in the foreground. */
    private var stopAfterStart = false

    /** The service answered the start. True when a stop is waiting for it. */
    private fun finishStart(): Boolean = synchronized(lock) {
      startPending = false
      stopAfterStart.also { stopAfterStart = false }
    }

    fun start(context: Context) {
      val intent = Intent(context, EdgeTriggerService::class.java)
      synchronized(lock) {
        stopAfterStart = false
        startPending = true
      }
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(intent)
        else context.startService(intent)
      } catch (e: Exception) {
        synchronized(lock) { startPending = false }
        throw e
      }
    }

    /**
     * Stopping a service that was just started with startForegroundService() before it has called startForeground()
     * makes Android kill the whole app (ForegroundServiceDidNotStartInTimeException), so in that window the stop waits.
     */
    fun stop(context: Context) {
      synchronized(lock) {
        if (startPending) {
          stopAfterStart = true
          return
        }
      }
      context.stopService(Intent(context, EdgeTriggerService::class.java))
    }
  }
}
