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
import android.os.PowerManager
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

/**
 * The theme's own lock screen (JS component "lockscreen"): clock, widgets, Live Alerts, notifications (app and
 * count only, never their text) and Torch and Camera. Android lets no app replace its secure lock, so this shows
 * on top of it when the phone is woken; swiping up asks Android to unlock (fingerprint, face or PIN as usual) and
 * the screen goes once the phone is unlocked, however that happened.
 */
class LockScreenActivity : ReactActivity() {
  private val unlocked = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
      leaveUnlocked()
    }
  }
  private var watching = false
  /** This screen is visible (not covered by the camera or another app opened from it). */
  private var inFront = false
  private var left = false
  /** This screen is the one in front, with the focus (between onResume and onPause). */
  private var resumed = false
  private val handler = android.os.Handler(android.os.Looper.getMainLooper())

  /**
   * The phone was unlocked from this screen: go straight to the home screen (not the app that was open before the
   * phone was locked, nor anything else), unless the owner chose "last app" or a call is on.
   */
  private fun leaveUnlocked() {
    if (left) return
    left = true
    val toHome = inFront && unlockToHome(this) && !inCall(getSystemService(AudioManager::class.java)?.mode)
    if (toHome) {
      try {
        startActivity(
          Intent(Intent.ACTION_MAIN)
            .addCategory(Intent.CATEGORY_HOME)
            .setPackage(packageName)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION)
        )
      } catch (e: Exception) {
        android.util.Log.w("PhoneThemes", "Home after unlock failed: ${e.javaClass.simpleName}")
      }
    }
    finish()
  }

  /** A call rings or starts: step aside, so the call screen (this app's or another phone app's) is on top. */
  private val callWatcher: Any? =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) AudioManager.OnModeChangedListener { mode -> if (inCall(mode)) finish() } else null

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
    overridePendingTransition(0, 0)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) setShowWhenLocked(true)
    current = this
    try {
      registerReceiver(unlocked, IntentFilter(Intent.ACTION_USER_PRESENT))
      watching = true
    } catch (e: Exception) {
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      runCatching {
        getSystemService(AudioManager::class.java)
          ?.addOnModeChangedListener(mainExecutor, callWatcher as AudioManager.OnModeChangedListener)
      }
    }
  }

  override fun onResume() {
    super.onResume()
    resumed = true
    // Unlocked while this screen was hidden (the phone unlocked by face before it came up): leave at once. Not
    // while the screen is off: Android may lock a moment after the screen goes dark.
    val awake = getSystemService(PowerManager::class.java)?.isInteractive == true
    if (awake && getSystemService(KeyguardManager::class.java)?.isKeyguardLocked != true) leaveUnlocked()
    else if (inCall(getSystemService(AudioManager::class.java)?.mode)) finish()
  }

  override fun getMainComponentName(): String = "lockscreen"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
    object : DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled) {}

  /** See ControlCenterActivity: the shared engine's strict pause-order check is skipped, not crashed on. */
  // Seen (Android's PIN pad over it still counts); the camera or another app opened from it doesn't.
  override fun onStart() {
    super.onStart()
    inFront = true
  }

  override fun onStop() {
    inFront = false
    super.onStop()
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

  /** Asks Android to unlock: its fingerprint, face or PIN prompt, or straight through on a phone without a lock. */
  fun unlock() {
    val km = getSystemService(KeyguardManager::class.java)
    if (km == null || !km.isKeyguardLocked) {
      leaveUnlocked()
      return
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      km.requestDismissKeyguard(this, object : KeyguardManager.KeyguardDismissCallback() {
        override fun onDismissSucceeded() {
          leaveUnlocked()
        }
      })
    } else {
      leaveUnlocked()
    }
  }

  /**
   * An app's full-screen alert arrived (an alarm, a timer, a reminder, a call) while this screen is up. Android puts
   * it up itself when the screen is off; with this screen in front it shows only a banner. So after a moment, if
   * this screen is still the one in front, open the alert's own screen as Android would over its lock. This screen
   * stays underneath: closing the alert comes back here.
   */
  fun fullScreenAlert(key: String, intent: PendingIntent?) {
    if (intent == null) return
    handler.postDelayed({
      if (!resumed || left || isFinishing) return@postDelayed
      // Gone already (answered, dismissed or snoozed from the banner): nothing to open.
      val still = runCatching { NotificationCenterService.instance?.activeNotifications?.any { it.key == key } }.getOrNull()
      if (still == false) return@postDelayed
      try {
        if (Build.VERSION.SDK_INT >= 34) {
          val options = ActivityOptions.makeBasic()
            .setPendingIntentBackgroundActivityStartMode(ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED)
          intent.send(this, 0, null, null, null, null, options.toBundle())
        } else {
          intent.send()
        }
        android.util.Log.i("PhoneThemes", "Full-screen alert opened over the theme's lock screen")
      } catch (e: Exception) {
        android.util.Log.w("PhoneThemes", "Full-screen alert couldn't open: ${e.javaClass.simpleName}")
      }
    }, FULL_SCREEN_WAIT_MS)
  }

  override fun onDestroy() {
    handler.removeCallbacksAndMessages(null)
    if (watching) runCatching { unregisterReceiver(unlocked) }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      runCatching {
        getSystemService(AudioManager::class.java)
          ?.removeOnModeChangedListener(callWatcher as AudioManager.OnModeChangedListener)
      }
    }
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

    private const val PREFS = "launcher_kit"
    /** How long Android gets to open a full-screen alert itself before this screen does. */
    private const val FULL_SCREEN_WAIT_MS = 1200L

    fun inCall(mode: Int?): Boolean =
      mode == AudioManager.MODE_RINGTONE || mode == AudioManager.MODE_IN_CALL || mode == AudioManager.MODE_IN_COMMUNICATION

    /** After unlocking: the home screen (default) or, when the owner chose it, the app that was open before. */
    fun unlockToHome(context: Context): Boolean =
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("setting:unlockTo", null) != "last"

    /** On unless switched off in the launcher's settings. */
    fun enabled(context: Context): Boolean =
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("setting:lockScreen", null) != "off"

    /**
     * Puts the lock screen up (when the screen goes off, so it is there the moment the phone is woken). Never
     * during a call: the screen also goes off when the phone is held to the ear.
     */
    fun show(context: Context) {
      if (!enabled(context) || current != null) return
      if (inCall(context.getSystemService(AudioManager::class.java)?.mode)) return
      try {
        context.startActivity(
          Intent(context, LockScreenActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION or Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS)
        )
      } catch (e: Exception) {
        android.util.Log.w("PhoneThemes", "Lock screen couldn't open: ${e.javaClass.simpleName}")
      }
    }
  }
}
