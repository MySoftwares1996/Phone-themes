package expo.modules.launcherkit

import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetHostView
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProviderInfo
import android.content.ComponentName
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Build
import android.os.Bundle
import android.util.Base64
import android.util.SizeF
import android.view.MotionEvent
import android.view.ViewConfiguration
import android.view.ViewGroup
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import java.io.ByteArrayOutputStream

/**
 * Real widgets from other apps (a bank's balance, a music player, Google search), the way any Android home
 * screen hosts them: the launcher asks Android for a widget id, the user allows it once per app, the app's own
 * settings screen for the widget opens when it has one, and the widget is then drawn by Android inside
 * [HostedWidgetView]. The ids live as long as the widget is on the widgets page.
 */
object WidgetHost {
  /** This launcher's host id with Android (any fixed number, the same on every start). */
  private const val HOST_ID = 0x5048
  private var host: AppWidgetHost? = null
  private var listening = false

  fun host(context: Context): AppWidgetHost =
    host ?: ClearableHost(context.applicationContext, HOST_ID).also { host = it }

  fun manager(context: Context): AppWidgetManager = AppWidgetManager.getInstance(context.applicationContext)

  /** Widgets update only while the host listens: from when the home screen is in front until it leaves. */
  fun startListening(context: Context) {
    if (listening) return
    try {
      host(context).startListening()
      listening = true
    } catch (e: Exception) {
      listening = false
    }
  }

  fun stopListening(context: Context) {
    if (!listening) return
    try {
      host(context).stopListening()
    } catch (e: Exception) {
    }
    listening = false
  }

  fun providerInfo(context: Context, provider: String): AppWidgetProviderInfo? {
    val cn = ComponentName.unflattenFromString(provider) ?: return null
    return try {
      manager(context).installedProviders.firstOrNull { it.provider == cn }
    } catch (e: Exception) {
      null
    }
  }

  /** Every widget the installed apps offer, for the widget gallery. Sizes are in dp. */
  fun providers(context: Context): List<Map<String, Any?>> {
    val pm = context.packageManager
    val density = context.resources.displayMetrics.density
    val appLabels = HashMap<String, String>()
    return try {
      manager(context).installedProviders.mapNotNull { info ->
        try {
          val pkg = info.provider.packageName
          if (pkg == context.packageName) return@mapNotNull null
          val appLabel = appLabels.getOrPut(pkg) {
            try {
              pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
            } catch (e: Exception) {
              pkg
            }
          }
          mapOf(
            "provider" to info.provider.flattenToString(),
            "packageName" to pkg,
            "appLabel" to appLabel,
            "label" to (info.loadLabel(pm)?.toString() ?: appLabel),
            "minWidth" to (info.minWidth / density).toDouble(),
            "minHeight" to (info.minHeight / density).toDouble(),
            "configurable" to needsConfigure(info),
          )
        } catch (e: Exception) {
          null
        }
      }.sortedWith(compareBy({ (it["appLabel"] as String).lowercase() }, { (it["label"] as String).lowercase() }))
    } catch (e: Exception) {
      emptyList()
    }
  }

  /** The widget's picture for the gallery (its preview image, else the app's icon), as a small PNG data URI. */
  fun preview(context: Context, provider: String): String? {
    val info = providerInfo(context, provider) ?: return null
    val drawable = try {
      info.loadPreviewImage(context, 0) ?: info.loadIcon(context, 0)
    } catch (e: Exception) {
      null
    } ?: return null
    val maxSide = 360
    val w0 = drawable.intrinsicWidth.takeIf { it > 0 } ?: 192
    val h0 = drawable.intrinsicHeight.takeIf { it > 0 } ?: 192
    val scale = minOf(1f, maxSide.toFloat() / maxOf(w0, h0))
    val w = maxOf(1, (w0 * scale).toInt())
    val h = maxOf(1, (h0 * scale).toInt())
    return try {
      val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
      drawable.setBounds(0, 0, w, h)
      drawable.draw(Canvas(bmp))
      val out = ByteArrayOutputStream()
      bmp.compress(Bitmap.CompressFormat.PNG, 100, out)
      bmp.recycle()
      "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    } catch (e: Exception) {
      null
    }
  }

  /** Whether the widget's own settings screen must be shown before it is placed. */
  fun needsConfigure(info: AppWidgetProviderInfo): Boolean {
    if (info.configure == null) return false
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      val optional = info.widgetFeatures and AppWidgetProviderInfo.WIDGET_FEATURE_CONFIGURATION_OPTIONAL != 0
      val reconfigurable = info.widgetFeatures and AppWidgetProviderInfo.WIDGET_FEATURE_RECONFIGURABLE != 0
      if (optional && reconfigurable) return false
    }
    return true
  }

  fun delete(context: Context, id: Int) {
    try {
      host(context).deleteAppWidgetId(id)
    } catch (e: Exception) {
    }
  }
}

/**
 * One widget from another app, drawn by Android. Touch and hold anywhere on it sends `onHold`, so the widgets page
 * can start editing; the widget itself gets a cancel and does not also act on that touch.
 */
class HostedWidgetView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onHold by EventDispatcher()
  private var widgetId = -1
  private var hostView: AppWidgetHostView? = null
  private var clear = false
  private var lightWords = false
  private var held = false
  private var downX = 0f
  private var downY = 0f
  private val slop = ViewConfiguration.get(context).scaledTouchSlop
  private val hold = Runnable {
    held = true
    val now = android.os.SystemClock.uptimeMillis()
    val cancel = MotionEvent.obtain(now, now, MotionEvent.ACTION_CANCEL, 0f, 0f, 0)
    super.dispatchTouchEvent(cancel)
    cancel.recycle()
    onHold(mapOf())
  }

  override val shouldUseAndroidLayout: Boolean = true

  fun setWidgetId(id: Int) {
    if (id == widgetId && hostView != null) return
    widgetId = id
    build()
  }

  fun setClear(value: Boolean) {
    if (value == clear) return
    clear = value
    // Drawn afresh when the card is wanted back.
    if (value) (hostView as? ClearableHostView)?.clear = true else if (hostView != null) build()
  }

  fun setLightWords(value: Boolean) {
    lightWords = value
    (hostView as? ClearableHostView)?.lightWords = value
  }

  private fun build() {
    removeAllViews()
    hostView = null
    if (widgetId < 0) return
    try {
      WidgetHost.startListening(context)
      val info = WidgetHost.manager(context).getAppWidgetInfo(widgetId) ?: return
      // The application's plain context: the activity's inflater swaps in AppCompat views, which another app's
      // widget cannot be drawn into ("Couldn't add widget").
      val v = WidgetHost.host(context).createView(context.applicationContext, widgetId, info)
      v.setPadding(0, 0, 0, 0)
      (v as? ClearableHostView)?.clear = clear
      (v as? ClearableHostView)?.lightWords = lightWords
      addView(v, LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
      hostView = v
      reportSize(width, height)
    } catch (e: Exception) {
      hostView = null
    }
  }

  override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
    super.onSizeChanged(w, h, oldw, oldh)
    reportSize(w, h)
  }

  /** Tells the app how big its widget is, so it can pick the right layout. */
  private fun reportSize(w: Int, h: Int) {
    val v = hostView ?: return
    if (w <= 0 || h <= 0) return
    val d = resources.displayMetrics.density
    val wDp = w / d
    val hDp = h / d
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        v.updateAppWidgetSize(Bundle(), listOf(SizeF(wDp, hDp)))
      } else {
        @Suppress("DEPRECATION")
        v.updateAppWidgetSize(null, wDp.toInt(), hDp.toInt(), wDp.toInt(), hDp.toInt())
      }
    } catch (e: Exception) {
    }
  }

  override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
    when (ev.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        held = false
        downX = ev.x
        downY = ev.y
        removeCallbacks(hold)
        postDelayed(hold, ViewConfiguration.getLongPressTimeout().toLong())
      }
      MotionEvent.ACTION_MOVE ->
        if (Math.abs(ev.x - downX) > slop || Math.abs(ev.y - downY) > slop) removeCallbacks(hold)
      MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> removeCallbacks(hold)
    }
    if (held) return true
    // Keep getting the rest of the touch even where the widget has nothing to press.
    return super.dispatchTouchEvent(ev) || ev.actionMasked == MotionEvent.ACTION_DOWN
  }

  override fun onDetachedFromWindow() {
    removeCallbacks(hold)
    super.onDetachedFromWindow()
  }
}
