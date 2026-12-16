package expo.modules.launcherkit

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Bundle
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import java.lang.ref.WeakReference

/**
 * The Phone app: keypad, recents, contacts, favourites, and the call screen
 * (JS component "dialer"). Opens for "tel:" links and the dial action, so
 * Android can make it the default phone app, and for every call.
 */
class DialerActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
    CallManager.activity = WeakReference(this)
    CallManager.showOverLockScreen(this, CallManager.hasCalls())
    handleAnswer(intent)
  }

  override fun onDestroy() {
    if (CallManager.activity?.get() === this) CallManager.activity = null
    super.onDestroy()
  }

  override fun getMainComponentName(): String = "dialer"

  /**
   * The launcher's screens share one React Native engine. Android can show Home before this screen has
   * finished pausing (Home -> Phone app -> Home), and React Native then stops the app on its strict
   * "pausing an activity that is not the current one" check. That order is harmless: the screen is
   * paused either way, so the check is skipped here instead of crashing the launcher.
   */
  override fun onPause() {
    try {
      super.onPause()
    } catch (e: AssertionError) {
      android.util.Log.w("PhoneThemes", "Paused out of order: ${e.message}")
    }
  }

  override fun createReactActivityDelegate(): ReactActivityDelegate =
    object : DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled) {
      override fun getLaunchOptions(): Bundle = launchOptions(this@DialerActivity.intent)
    }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    CallManager.showOverLockScreen(this, CallManager.hasCalls())
    handleAnswer(intent)
    // A new number to dial: start over with it on the keypad.
    val number = numberFrom(intent)
    if (number != null && number != numberFrom(this.intent)) {
      setIntent(intent)
      recreate()
    }
  }

  private fun handleAnswer(intent: Intent?) {
    if (intent?.getBooleanExtra(EXTRA_ANSWER, false) == true) {
      CallManager.answerRinging()
      DialerCallService.cancelIncoming(this)
      intent.removeExtra(EXTRA_ANSWER)
    }
  }

  companion object {
    const val EXTRA_CALL = "call"
    const val EXTRA_ANSWER = "answer"

    fun numberFrom(intent: Intent?): String? {
      val data = intent?.data ?: return null
      if (data.scheme != "tel") return null
      return data.schemeSpecificPart?.takeIf { it.isNotBlank() }
    }

    fun launchOptions(intent: Intent?): Bundle = Bundle().apply {
      numberFrom(intent)?.let { putString("number", it) }
      putBoolean("call", intent?.getBooleanExtra(EXTRA_CALL, false) == true)
    }
  }
}

/** "Decline" on the incoming call notification. */
class CallActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      ACTION_DECLINE -> {
        CallManager.declineRinging()
        DialerCallService.cancelIncoming(context)
      }
      CallReminders.ACTION_REMIND ->
        intent.getStringExtra("number")?.let { CallReminders.show(context, intent.getStringExtra("name"), it) }
      CallReminders.ACTION_CALL_BACK ->
        intent.getStringExtra("number")?.let { CallReminders.callBack(context, it) }
    }
  }

  companion object {
    const val ACTION_DECLINE = "expo.modules.launcherkit.DECLINE_CALL"
  }
}
