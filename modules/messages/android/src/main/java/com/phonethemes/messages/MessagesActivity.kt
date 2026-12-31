package com.phonethemes.messages

import android.content.Intent
import android.content.res.Configuration
import android.net.Uri
import android.os.Bundle
import androidx.appcompat.app.AppCompatDelegate
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import org.json.JSONObject

/** Whether the Messages app is in front, and which chat is open in it. */
object MessagesFront {
  @Volatile var shown = false
    private set
  /** 0: the list. */
  @Volatile var openChat = 0L
  @Volatile internal var tell: ((String, String?) -> Unit)? = null

  internal fun front(now: Boolean) {
    shown = now
    tell?.invoke("front", if (now) "messages" else null)
  }
  internal fun open(what: String) { tell?.invoke("open", what) }
  /** Something in the store is not as it was. */
  fun changed() { tell?.invoke("changed", null) }
}

/** The Messages app's screen: an app of its own to the person, though it is part of the launcher's package. */
class MessagesActivity : ReactActivity() {
  override fun onCreate(state: Bundle?) {
    // As the launcher's own dark theme would otherwise open it black (the same as in DialerActivity).
    val look = Saved.of(this).getString("look", null)
    val phoneIsDark = applicationContext.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
    delegate.localNightMode = if (look == "\"dark\"" || look != "\"light\"" && phoneIsDark) AppCompatDelegate.MODE_NIGHT_YES else AppCompatDelegate.MODE_NIGHT_NO
    super.onCreate(state)
  }

  override fun onResume() {
    super.onResume()
    MessagesFront.front(true)
  }

  override fun onPause() {
    MessagesFront.front(false)
    // See DialerActivity: React Native closes the whole app over this order, which is harmless here.
    try {
      super.onPause()
    } catch (e: AssertionError) {
      android.util.Log.w("PhoneThemes", "Paused out of order: ${e.message}")
    }
  }

  override fun getMainComponentName(): String = "Messages"

  override fun createReactActivityDelegate(): ReactActivityDelegate = object : DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled) {
    override fun getLaunchOptions(): Bundle = Bundle().apply { asked(intent)?.let { putString("asked", it) } }
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    asked(intent)?.let(MessagesFront::open)
  }

  companion object {
    const val THREAD = "thread"

    /** The chat of a notification, a number that was tapped in another app, or something shared to here; null for just the app. */
    fun asked(intent: Intent?): String? {
      if (intent == null) return null
      val out = JSONObject()
      if (intent.hasExtra(THREAD)) return out.put("thread", intent.getLongExtra(THREAD, 0)).toString()
      val scheme = intent.data?.scheme?.lowercase()
      if (scheme in listOf("sms", "smsto", "mms", "mmsto")) {
        val rest = intent.data!!.schemeSpecificPart.orEmpty()
        val to = Uri.decode(rest.substringBefore('?')).split(',', ';').map { it.trim() }.filter { it.isNotEmpty() }
        out.put("to", org.json.JSONArray(to))
        rest.substringAfter('?', "").split('&').firstOrNull { it.startsWith("body=") }?.let { out.put("text", Uri.decode(it.drop(5))) }
      }
      (intent.getStringExtra("sms_body") ?: intent.getStringExtra(Intent.EXTRA_TEXT))?.let { out.put("text", it) }
      @Suppress("DEPRECATION")
      if (intent.action == Intent.ACTION_SEND) (intent.getParcelableExtra<android.os.Parcelable>(Intent.EXTRA_STREAM) as? Uri)?.let {
        out.put("picture", it.toString())
        // A screenshot tapped on our keyboard: it goes into the chat that is open.
        if (intent.getBooleanExtra("phonethemes.here", false)) out.put("here", true)
      }
      return if (out.length() == 0) null else out.toString()
    }
  }
}
