package expo.modules.launcherkit

import android.app.KeyguardManager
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
      finish()
    }
  }
  private var watching = false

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
  }

  override fun onResume() {
    super.onResume()
    // Unlocked while this screen was hidden (the phone unlocked by face before it came up): leave at once. Not
    // while the screen is off: Android may lock a moment after the screen goes dark.
    val awake = getSystemService(PowerManager::class.java)?.isInteractive == true
    if (awake && getSystemService(KeyguardManager::class.java)?.isKeyguardLocked != true) finish()
  }

  override fun getMainComponentName(): String = "lockscreen"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
    object : DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled) {}

  /** See ControlCenterActivity: the shared engine's strict pause-order check is skipped, not crashed on. */
  override fun onPause() {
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
      finish()
      return
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      km.requestDismissKeyguard(this, object : KeyguardManager.KeyguardDismissCallback() {
        override fun onDismissSucceeded() {
          finish()
        }
      })
    } else {
      finish()
    }
  }

  override fun onDestroy() {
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

    private const val PREFS = "launcher_kit"

    /** On unless switched off in the launcher's settings. */
    fun enabled(context: Context): Boolean =
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("setting:lockScreen", null) != "off"

    /**
     * Puts the lock screen up (when the screen goes off, so it is there the moment the phone is woken). Never
     * during a call: the screen also goes off when the phone is held to the ear.
     */
    fun show(context: Context) {
      if (!enabled(context) || current != null) return
      val mode = context.getSystemService(AudioManager::class.java)?.mode
      if (mode == AudioManager.MODE_IN_CALL || mode == AudioManager.MODE_IN_COMMUNICATION || mode == AudioManager.MODE_RINGTONE) return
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
