package com.mysoftwares.dialer

import android.content.Intent
import android.content.res.Configuration
import android.net.Uri
import android.os.Bundle
import androidx.appcompat.app.AppCompatDelegate
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.mysoftwares.dialer.bridge.BridgeEvents
import com.mysoftwares.dialer.data.AppPrefs

class DialerActivity : ReactActivity() {

    override fun onCreate(state: Bundle?) {
        // The launcher around it is dark throughout, and Android would take this page for dark as well until its own
        // settings are read: it opened black. As chosen here, or as the phone is.
        val chosen = AppPrefs.themeMode(this)
        val phoneIsDark = applicationContext.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
        delegate.localNightMode = if (chosen == 1 || chosen != 2 && phoneIsDark) AppCompatDelegate.MODE_NIGHT_YES else AppCompatDelegate.MODE_NIGHT_NO
        super.onCreate(state)
    }

    override fun onResume() {
        super.onResume()
        com.mysoftwares.dialer.diag.StallWatch.start()
        DialerFront.show("dialer")
    }

    override fun onPause() {
        com.mysoftwares.dialer.diag.StallWatch.stop()
        DialerFront.leave("dialer")
        // Android may pause this screen after the home screen has already taken over. React Native stops the whole app
        // when that happens; the order is harmless here, so the check is skipped (the same guard as MainActivity's).
        try {
            super.onPause()
        } catch (e: AssertionError) {
            android.util.Log.w("PhoneThemes", "Paused out of order: ${e.message}")
        }
    }


    override fun getMainComponentName(): String = "Dialer"

    override fun createReactActivityDelegate(): ReactActivityDelegate =
        object : DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled) {
            override fun getLaunchOptions(): Bundle = launchBundle(intent)
        }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        BridgeEvents.emit("newIntent", launchBundle(intent).let { b ->
            org.json.JSONObject().put("dial", b.getString("dial")).put("tab", if (b.containsKey("tab")) b.getInt("tab") else -1).toString()
        })
    }

    /** tel: links / ACTION_DIAL and "open a tab" extras (e.g. from notifications) become JS props. */
    private fun launchBundle(intent: Intent?): Bundle = Bundle().apply {
        intent?.data?.takeIf { it.scheme == "tel" }?.schemeSpecificPart?.let { putString("dial", Uri.decode(it)) }
        if (intent?.hasExtra(EXTRA_TAB) == true) putInt("tab", intent.getIntExtra(EXTRA_TAB, -1))
    }

    companion object {
        const val EXTRA_TAB = "tab"
        const val TAB_FAVOURITES = 0
        const val TAB_RECENTS = 1
        const val TAB_CONTACTS = 2
        const val TAB_KEYPAD = 3
        const val TAB_SETTINGS = 4
        const val TAB_BLOCKED = 5
        /** Recents, with the missed calls alone. */
        const val TAB_MISSED = 6
    }
}
