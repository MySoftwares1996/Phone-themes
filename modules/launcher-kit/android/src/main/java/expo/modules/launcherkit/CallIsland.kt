package expo.modules.launcherkit

import android.app.KeyguardManager
import android.app.Notification
import android.app.PendingIntent
import android.content.Context
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.service.notification.StatusBarNotification
import android.util.Log
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Chronometer
import android.widget.LinearLayout
import android.widget.TextView

/**
 * The black pill over every screen while a call of the theme's phone app is going on, where the launcher's status bar is
 * switched off (that has the call in its own pill, [Island]): tap to return to the call, touch and hold for End, Speaker
 * and Mute. It is drawn from the phone app's own ongoing-call notification, so it appears, keeps time and goes with that.
 * Needs the accessibility switch, like the swipe strips.
 */
object CallIsland {
  private const val TAG = "PhoneThemes"
  private val main = Handler(Looper.getMainLooper())
  private var view: View? = null
  private var open = false
  private var last: Notification? = null
  private const val TUCK_MS = 6000L
  private var tuckedUntil = 0L
  private val back = Runnable { last?.let { show(it) } }

  /** A banner comes down where the pill sits: the pill steps aside and comes back when the banner has gone. */
  fun tuck() {
    main.post {
      if (view == null && SystemClock.elapsedRealtime() >= tuckedUntil) return@post
      tuckedUntil = SystemClock.elapsedRealtime() + TUCK_MS
      hide()
      main.removeCallbacks(back)
      main.postDelayed(back, TUCK_MS)
    }
  }

  @Volatile var showing = false
    private set

  private fun isCall(context: Context, sbn: StatusBarNotification) =
    sbn.packageName == context.packageName && sbn.notification.category == Notification.CATEGORY_CALL

  fun posted(context: Context, sbn: StatusBarNotification) {
    if (!isCall(context, sbn)) return
    main.post {
      // The status bar's own pill shows it.
      if (OwnScreens.strip?.takesCalls == true) {
        last = null
        return@post hide()
      }
      // Not while the call screen itself is in front, or about to be: ringing on, once that was left.
      val extras = sbn.notification.extras
      // The kept one goes too, or a pill that had stepped aside came back over the ringing or call screen.
      if ((extras.getBoolean("pt.ringing") && !extras.getBoolean("pt.left")) || extras.getBoolean("pt.screenShowing")) {
        last = null
        hide()
      } else show(sbn.notification)
    }
  }

  fun removed(context: Context, sbn: StatusBarNotification) {
    if (isCall(context, sbn)) main.post { last = null; open = false; tuckedUntil = 0L; hide() }
  }

  private fun show(call: Notification) {
    val service = LockScreenService.instance ?: return
    hide()
    last = call
    if (SystemClock.elapsedRealtime() < tuckedUntil) return
    // The theme's lock screen has its own way back to a call.
    if (service.getSystemService(KeyguardManager::class.java).isKeyguardLocked) return
    runCatching {
      val density = service.resources.displayMetrics.density
      fun dp(v: Int) = (v * density).toInt()
      fun round(color: Int, radius: Int) = GradientDrawable().apply { setColor(color); cornerRadius = dp(radius).toFloat() }
      fun words(text: CharSequence, color: Int, size: Float) = TextView(service).apply {
        this.text = text
        setTextColor(color)
        textSize = size
        maxLines = 1
      }
      val green = Color.rgb(48, 209, 88)
      val rings = call.extras.getBoolean("pt.ringing")
      val timer = Chronometer(service).apply {
        setTextColor(green)
        textSize = 13f
        if (call.extras.getBoolean(Notification.EXTRA_SHOW_CHRONOMETER)) {
          base = SystemClock.elapsedRealtime() - (System.currentTimeMillis() - call.`when`)
          start()
        } else if (rings) text = "Ringing"
      }
      val pill = LinearLayout(service).apply {
        orientation = LinearLayout.VERTICAL
        gravity = Gravity.CENTER_HORIZONTAL
        background = round(Color.BLACK, if (open) 32 else 18)
        setPadding(dp(18), dp(8), dp(18), dp(8))
        contentDescription = "${if (rings) "Incoming" else "Ongoing"} call. Tap to return, touch and hold for buttons"
        val top = LinearLayout(service).apply {
          gravity = Gravity.CENTER_VERTICAL
          addView(words("✆  ", green, 14f))
          if (open) addView(words(call.extras.getCharSequence(Notification.EXTRA_TITLE) ?: "Call", Color.WHITE, 14f).apply { setPadding(0, 0, dp(12), 0) })
          addView(timer)
        }
        addView(top)
        if (open) {
          val row = LinearLayout(service)
          for (action in call.actions.orEmpty()) {
            row.addView(words(action.title, Color.WHITE, 13f).apply {
              background = round(if (action == call.actions[0]) Color.rgb(255, 69, 58) else if (rings) green else Color.argb(48, 255, 255, 255), 18)
              setPadding(dp(16), dp(10), dp(16), dp(10))
              setOnClickListener { send(action.actionIntent) }
            }, LinearLayout.LayoutParams(-2, -2).apply { setMargins(dp(4), dp(10), dp(4), dp(2)) })
          }
          addView(row)
        }
        setOnClickListener { send(call.contentIntent) }
        setOnLongClickListener {
          open = !open
          last?.let { show(it) }
          true
        }
      }
      val params = WindowManager.LayoutParams(
        WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT,
        WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
        PixelFormat.TRANSLUCENT,
      )
      params.gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
      // Just under the status bar, whose own touches Android keeps.
      val bar = service.resources.getIdentifier("status_bar_height", "dimen", "android")
      params.y = (if (bar > 0) service.resources.getDimensionPixelSize(bar) else dp(32)) + dp(2)
      service.getSystemService(WindowManager::class.java).addView(pill, params)
      ExtraDim.over()
      view = pill
      showing = true
    }.onFailure { Log.w(TAG, "Call pill not shown: ${it.javaClass.simpleName}") }
  }

  private fun send(intent: PendingIntent?) {
    runCatching { intent?.send() }.onFailure { Log.w(TAG, "Call pill: the press failed: ${it.javaClass.simpleName}") }
  }

  private fun hide() {
    val shown = view ?: return
    view = null
    showing = false
    runCatching { LockScreenService.instance?.getSystemService(WindowManager::class.java)?.removeView(shown) }
  }
}
