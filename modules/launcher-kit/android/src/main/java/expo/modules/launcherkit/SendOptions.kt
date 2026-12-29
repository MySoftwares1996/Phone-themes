package expo.modules.launcherkit

import android.app.ActivityOptions
import android.os.Build
import android.os.Bundle
import androidx.annotation.RequiresApi

/**
 * For sending a notification's own tap or action after the person pressed it: the other app may open its screen.
 * Android 16 replaced the one "allowed" setting with narrower ones; "always" keeps what "allowed" did.
 */
@RequiresApi(34)
fun mayOpenScreen(how: ActivityOptions? = null): Bundle {
  val mode =
    if (Build.VERSION.SDK_INT >= 36) ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOW_ALWAYS
    else @Suppress("DEPRECATION") ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED
  return (how ?: ActivityOptions.makeBasic()).setPendingIntentBackgroundActivityStartMode(mode).toBundle()
}
