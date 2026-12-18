package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Handler
import android.os.Looper
import android.text.TextUtils
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView

/**
 * The launcher's own banner for a new notification (Settings > Notifications > Frosted notification banner): a
 * rounded card under the status row with the app's icon, its name, the title and two lines of text, a grab bar.
 * Drag it up to put it away, tap it to open the notification; it goes by itself after a few seconds.
 * Drawn as an accessibility overlay (the same kind of window as the status row), so no extra permission.
 * Android draws its own banner too, until "Floating notifications" is off for the apps.
 */
class NotificationBanner(private val service: AccessibilityService) {
  class Data(val key: String, val packageName: String, val title: String, val text: String)

  private val main = Handler(Looper.getMainLooper())
  private var view: View? = null
  private val autoHide = Runnable { dismiss() }

  private fun dp(v: Float) = v * service.resources.displayMetrics.density

  fun show(d: Data) {
    main.post {
      try {
        render(d)
      } catch (e: Exception) {
        android.util.Log.w("NotificationBanner", "Could not show the banner", e)
      }
    }
  }

  fun hide() {
    main.removeCallbacks(autoHide)
    main.post { removeNow() }
  }

  private fun removeNow() {
    view?.let { v -> runCatching { (service.getSystemService(Context.WINDOW_SERVICE) as WindowManager).removeView(v) } }
    view = null
  }

  private fun dismiss() {
    val v = view ?: return
    main.removeCallbacks(autoHide)
    v.animate().translationY(-(v.height + dp(60f))).alpha(0f).setDuration(220).withEndAction { if (view === v) removeNow() }.start()
  }

  private fun render(d: Data) {
    removeNow()
    val wm = service.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    val dark = service.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
    val ink = if (dark) Color.WHITE else Color.rgb(27, 27, 31)
    val sub = if (dark) Color.argb(200, 255, 255, 255) else Color.rgb(90, 93, 104)
    val pm = service.packageManager
    val label = try { pm.getApplicationLabel(pm.getApplicationInfo(d.packageName, 0)).toString() } catch (e: Exception) { d.packageName }

    val card = LinearLayout(service).apply {
      orientation = LinearLayout.VERTICAL
      // A milky glass: a flat translucent fill (a window cannot blur what is behind a rounded card).
      background = GradientDrawable().apply {
        cornerRadius = dp(26f)
        setColor(if (dark) Color.argb(235, 40, 40, 48) else Color.argb(235, 255, 255, 255))
      }
      elevation = dp(10f)
      setPadding(dp(14f).toInt(), dp(12f).toInt(), dp(14f).toInt(), dp(6f).toInt())
    }
    val row = LinearLayout(service).apply { orientation = LinearLayout.HORIZONTAL }
    val icon = ImageView(service).apply {
      runCatching { setImageDrawable(pm.getApplicationIcon(d.packageName)) }
      scaleType = ImageView.ScaleType.FIT_CENTER
    }
    row.addView(icon, LinearLayout.LayoutParams(dp(38f).toInt(), dp(38f).toInt()).apply { marginEnd = dp(11f).toInt() })
    val col = LinearLayout(service).apply { orientation = LinearLayout.VERTICAL }
    val head = LinearLayout(service).apply { orientation = LinearLayout.HORIZONTAL }
    head.addView(TextView(service).apply {
      text = label
      textSize = 11.5f
      setTextColor(sub)
      typeface = Typeface.DEFAULT_BOLD
      maxLines = 1
      ellipsize = TextUtils.TruncateAt.END
    }, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
    head.addView(TextView(service).apply {
      text = "now"
      textSize = 11.5f
      setTextColor(sub)
    })
    col.addView(head)
    if (d.title.isNotEmpty()) col.addView(TextView(service).apply {
      text = d.title
      textSize = 13.5f
      setTextColor(ink)
      typeface = Typeface.DEFAULT_BOLD
      maxLines = 1
      ellipsize = TextUtils.TruncateAt.END
    })
    if (d.text.isNotEmpty()) col.addView(TextView(service).apply {
      text = d.text
      textSize = 12.5f
      setTextColor(ink)
      maxLines = 2
      ellipsize = TextUtils.TruncateAt.END
    })
    row.addView(col, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
    card.addView(row)
    // The grab bar.
    val bar = View(service).apply {
      background = GradientDrawable().apply { cornerRadius = dp(2f); setColor(Color.argb(77, 128, 128, 128)) }
    }
    card.addView(bar, LinearLayout.LayoutParams(dp(36f).toInt(), dp(4f).toInt()).apply {
      gravity = Gravity.CENTER_HORIZONTAL
      topMargin = dp(7f).toInt()
    })

    val frame = FrameLayout(service)
    frame.addView(card, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT))
    var downY = 0f
    var moved = false
    frame.setOnTouchListener { v, e ->
      when (e.actionMasked) {
        MotionEvent.ACTION_DOWN -> {
          downY = e.rawY
          moved = false
          main.removeCallbacks(autoHide)
        }
        MotionEvent.ACTION_MOVE -> {
          val dy = (e.rawY - downY).coerceAtMost(0f)
          if (dy < -dp(6f)) moved = true
          v.translationY = dy
        }
        MotionEvent.ACTION_UP -> {
          val dy = e.rawY - downY
          if (dy < -dp(36f)) {
            dismiss()
          } else if (!moved) {
            NotificationCenterService.open(service, d.key)
            dismiss()
          } else {
            v.animate().translationY(0f).setDuration(120).start()
            main.postDelayed(autoHide, 3000)
          }
        }
        MotionEvent.ACTION_CANCEL -> main.postDelayed(autoHide, 3000)
      }
      true
    }

    val top = run {
      val id = service.resources.getIdentifier("status_bar_height", "dimen", "android")
      (if (id > 0) service.resources.getDimensionPixelSize(id) else dp(24f).toInt()) + dp(6f).toInt()
    }
    val params = WindowManager.LayoutParams(
      service.resources.displayMetrics.widthPixels - dp(20f).toInt(),
      WindowManager.LayoutParams.WRAP_CONTENT,
      WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
        WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
      PixelFormat.TRANSLUCENT
    ).apply {
      gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
      y = top
    }
    frame.alpha = 0f
    wm.addView(frame, params)
    view = frame
    frame.post {
      frame.translationY = -(frame.height + dp(60f))
      frame.alpha = 1f
      frame.animate().translationY(0f).setDuration(260).start()
    }
    main.postDelayed(autoHide, 6000)
  }
}
