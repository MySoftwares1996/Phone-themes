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
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import kotlin.math.abs

/**
 * Keeps a thin, invisible touch zone at the top-right corner of the screen,
 * over every app. Swiping down from it opens the control centre, like iOS.
 * Runs as a foreground service (Android requires it for an always-on overlay)
 * and needs the "Display over other apps" permission.
 */
class EdgeTriggerService : Service() {
  private var zone: View? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    startInForeground()
    if (Settings.canDrawOverlays(this)) addZone() else stopSelf()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int = START_STICKY

  override fun onDestroy() {
    zone?.let { (getSystemService(WINDOW_SERVICE) as WindowManager).removeView(it) }
    zone = null
    super.onDestroy()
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
      .setContentTitle("Control centre ready")
      .setContentText("Swipe down from the top-right corner")
      .setOngoing(true)
      .build()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }
  }

  @SuppressLint("ClickableViewAccessibility")
  private fun addZone() {
    val wm = getSystemService(WINDOW_SERVICE) as WindowManager
    val metrics = resources.displayMetrics
    val density = metrics.density
    val statusBarId = resources.getIdentifier("status_bar_height", "dimen", "android")
    val statusBar = if (statusBarId > 0) resources.getDimensionPixelSize(statusBarId) else (24 * density).toInt()
    val trigger = 18 * density

    val view = View(this)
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
            openControlCenter(this)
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
      (metrics.widthPixels * 0.32f).toInt(),
      statusBar,
      type,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
        WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
      PixelFormat.TRANSLUCENT
    ).apply {
      gravity = Gravity.TOP or Gravity.END
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
      }
    }
    wm.addView(view, params)
    zone = view
  }

  companion object {
    private const val CHANNEL = "control_centre_edge"
    private const val NOTIFICATION_ID = 4712

    fun openControlCenter(context: Context) {
      context.startActivity(
        Intent(context, ControlCenterActivity::class.java)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION)
      )
    }

    fun start(context: Context) {
      val intent = Intent(context, EdgeTriggerService::class.java)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(intent)
      else context.startService(intent)
    }

    fun stop(context: Context) {
      context.stopService(Intent(context, EdgeTriggerService::class.java))
    }
  }
}
