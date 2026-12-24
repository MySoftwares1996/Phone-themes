package expo.modules.launcherkit

import android.app.ActivityOptions
import android.app.KeyguardManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

/**
 * The launcher's lock screen (JS component "lockscreen"). Android lets no app replace its secure lock, so this shows
 * on top of it when the phone is woken; swiping up asks Android to unlock (fingerprint, face or PIN as usual) and
 * the screen goes once the phone is unlocked, however that happened.
 */
class LockScreenActivity : ReactActivity() {
  private val handler = Handler(Looper.getMainLooper())
  private var resumed = false
  private var left = false
  private var watching = false
  private val unlocked = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) = leave()
  }

  private fun leave() {
    if (left) return
    left = true
    finish()
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
    overridePendingTransition(0, 0)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) setShowWhenLocked(true)
    current = this
    watching = runCatching { registerReceiver(unlocked, IntentFilter(Intent.ACTION_USER_PRESENT)) }.isSuccess
  }

  override fun getMainComponentName(): String = "lockscreen"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
    object : DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled) {}

  /**
   * Hides Android's navigation bar while this screen is up: its Home gesture would leave for the phone's own lock
   * screen, a second one. A swipe from the edge only brings the bar back for a moment.
   */
  private fun hideNavigationBar() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      window.insetsController?.let {
        it.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        it.hide(WindowInsets.Type.navigationBars())
      }
    } else {
      @Suppress("DEPRECATION")
      window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or
        View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
    }
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus) hideNavigationBar()
  }

  override fun onResume() {
    super.onResume()
    resumed = true
    hideNavigationBar()
    // Unlocked while this screen was hidden: leave at once. Not while the screen is off: Android may lock a moment
    // after the screen goes dark. Never in the way of a call.
    val awake = getSystemService(PowerManager::class.java)?.isInteractive == true
    val locked = getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true
    if ((awake && !locked) || inCall(this)) leave()
  }

  override fun onPause() {
    resumed = false
    try {
      super.onPause()
    } catch (e: AssertionError) {
      android.util.Log.w("PhoneThemes", "Paused out of order: ${e.message}")
    }
  }

  /** Back does nothing on a lock screen. */
  @Deprecated("Back is handled here on purpose")
  override fun onBackPressed() {}

  /** Android's own unlock: its fingerprint, face or PIN prompt, or straight through on a phone without a lock. */
  fun unlock(then: () -> Unit = {}) {
    val km = getSystemService(KeyguardManager::class.java)
    if (km == null || !km.isKeyguardLocked || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      then()
      leave()
      return
    }
    km.requestDismissKeyguard(this, object : KeyguardManager.KeyguardDismissCallback() {
      override fun onDismissSucceeded() {
        then()
        leave()
      }
    })
  }

  /**
   * An alarm, timer or call arrived while this screen is up. Android would only show a banner over it, so after a
   * moment open the alert's own screen; closing it comes back here.
   */
  fun fullScreenAlert(intent: PendingIntent) {
    handler.postDelayed({
      if (!resumed || left || isFinishing) return@postDelayed
      runCatching {
        if (Build.VERSION.SDK_INT >= 34) {
          val options = ActivityOptions.makeBasic()
            .setPendingIntentBackgroundActivityStartMode(ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED)
          intent.send(this, 0, null, null, null, null, options.toBundle())
        } else {
          intent.send()
        }
      }
    }, 1200L)
  }

  override fun onDestroy() {
    handler.removeCallbacksAndMessages(null)
    if (watching) runCatching { unregisterReceiver(unlocked) }
    watching = false
    if (current === this) current = null
    super.onDestroy()
  }

  override fun finish() {
    super.finish()
    overridePendingTransition(0, 0)
  }

  companion object {
    @Volatile
    var current: LockScreenActivity? = null
      private set

    fun inCall(context: Context): Boolean {
      val mode = context.getSystemService(AudioManager::class.java)?.mode
      return mode == AudioManager.MODE_RINGTONE || mode == AudioManager.MODE_IN_CALL || mode == AudioManager.MODE_IN_COMMUNICATION
    }

    /** Switched on in the launcher's Settings. */
    private fun enabled(context: Context): Boolean =
      context.getSharedPreferences("launcher_kit", Context.MODE_PRIVATE).getString("setting:lockScreenOn", null) == "on"

    /**
     * Puts the lock screen up as the screen goes off, so it is there the moment the phone is woken. Never during a
     * call: the screen also goes off when the phone is held to the ear.
     */
    fun show(context: Context) {
      // Not `current != null`: one left behind by Home must come back, and singleInstance never makes a second.
      if (!enabled(context) || current?.resumed == true || inCall(context)) return
      runCatching {
        context.startActivity(
          Intent(context, LockScreenActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION or Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS)
        )
      }.onFailure { android.util.Log.w("PhoneThemes", "Lock screen couldn't open: ${it.javaClass.simpleName}") }
    }
  }
}
