package com.mysoftwares.dialer.call

import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.telecom.Call
import android.telecom.CallAudioState
import android.telecom.InCallService
import com.facebook.react.ReactApplication

/** Bound by Telecom while we hold the default-dialer role. */
@Suppress("DEPRECATION")
class CallService : InCallService() {

    override fun onCreate() {
        super.onCreate()
        com.mysoftwares.dialer.diag.CrashLog.install(this)
        CallManager.service = this
    }

    override fun onCallAdded(call: Call) {
        warmUpReact()
        // Before the call is noted, so that its notification goes up quietly, with no banner.
        val show = call.state == Call.STATE_DIALING || call.state == Call.STATE_CONNECTING || call.state == Call.STATE_RINGING
        if (show) {
            CallNotifier.fullScreen = true
            CallNotifier.left = false
        }
        CallManager.onCallAdded(this, call)
        // Every call opens the call screen at once: over the lock screen, and over whatever app is in use.
        // (Android shows only a small banner for a ringing call when the phone is unlocked and in use, so the
        // notification's full-screen intent alone is not enough.)
        if (show) {
            openCallScreen()
            // Refused without a word, as some phones do: then the banner and its full-screen intent are the way in.
            main.postDelayed({
                if (!CallNotifier.screenShowing && CallManager.ui.value?.state == Call.STATE_RINGING) {
                    com.mysoftwares.dialer.diag.AppLog.log("call", "the call screen did not open; showing the banner")
                    CallNotifier.fullScreen = false
                    CallNotifier.left = true
                    CallNotifier.update(this)
                    openCallScreen()
                }
            }, 1500)
        }
    }

    private val main = Handler(Looper.getMainLooper())

    private fun openCallScreen() {
        runCatching {
            startActivity(
                Intent(this, InCallActivity::class.java)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            )
        }.onFailure { com.mysoftwares.dialer.diag.AppLog.log("call", "could not open the call screen: ${it.message}") }
    }

    /**
     * Start loading the JavaScript engine the moment a call arrives, so the React Native call screen is
     * ready by the time the user opens it (instead of a black screen while JS boots from cold).
     */
    private fun warmUpReact() {
        runCatching {
            (application as ReactApplication).reactHost?.start()
        }
    }

    override fun onCallRemoved(call: Call) {
        CallManager.onCallRemoved(call)
    }

    @Deprecated("Superseded by CallEndpoint on API 34+")
    override fun onCallAudioStateChanged(audioState: CallAudioState?) {
        CallManager.updateAudio(audioState)
    }

    override fun onDestroy() {
        if (CallManager.service === this) CallManager.service = null
        super.onDestroy()
    }
}
