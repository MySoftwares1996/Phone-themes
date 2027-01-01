package com.mysoftwares.dialer.call

import android.content.Intent
import android.os.Bundle
import android.os.PowerManager
import android.speech.tts.TextToSpeech
import android.util.Log
import android.view.WindowManager
import com.mysoftwares.dialer.data.AppPrefs
import android.telecom.Call
import android.telecom.CallAudioState
import androidx.lifecycle.lifecycleScope
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import kotlinx.coroutines.launch

/**
 * Hosts the React Native "InCall" screen over the lock screen. All call logic stays native (CallManager);
 * this activity only adds what JavaScript can't: lock-screen flags, the proximity sensor wake lock
 * and the "Answer" notification action.
 */
class InCallActivity : ReactActivity() {

    override fun onResume() {
        super.onResume()
        com.mysoftwares.dialer.diag.StallWatch.start()
        CallNotifier.screenShowing = true
        CallNotifier.left = false
        behind = false
        updateProximity()
        com.mysoftwares.dialer.DialerFront.show("incall")
        CallNotifier.update(this) // the banner goes away: the call screen is already showing
    }

    override fun onPause() {
        com.mysoftwares.dialer.diag.StallWatch.stop()
        CallNotifier.screenShowing = false
        CallNotifier.left = CallManager.ui.value?.state == Call.STATE_RINGING
        com.mysoftwares.dialer.DialerFront.leave("incall")
        CallNotifier.update(this) // if the call is still ringing, the notification is the way back to it
        // Android may pause this screen after the home screen has already taken over. React Native stops the whole app
        // when that happens; the order is harmless here, so the check is skipped (the same guard as MainActivity's).
        try {
            super.onPause()
        } catch (e: AssertionError) {
            android.util.Log.w("PhoneThemes", "Paused out of order: ${e.message}")
        }
    }

    /** The call is in the pill, and something else is on the screen: a finger at the pill must not blank it. */
    private var behind = false

    override fun onStop() {
        super.onStop()
        // Also as the power button puts the phone to sleep: that changes nothing.
        if (getSystemService(PowerManager::class.java).isInteractive) {
            behind = true
            updateProximity()
        }
    }

    private var proximity: PowerManager.WakeLock? = null
    private var tts: TextToSpeech? = null
    private var spokenFor: String? = null

    override fun getMainComponentName(): String = "InCall"

    override fun createReactActivityDelegate(): ReactActivityDelegate =
        DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)

    override fun onCreate(savedInstanceState: Bundle?) {
        setShowWhenLocked(true)
        setTurnScreenOn(true)
        super.onCreate(null) // never restore React state: the call screen always renders live state
        open = java.lang.ref.WeakReference(this)
        handleAnswer(intent)
        if (AppPrefs.keepScreenOn(this)) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        lifecycleScope.launch { CallManager.ui.collect { updateProximity(); maybeSpeak(it) } }
        lifecycleScope.launch { CallManager.audio.collect { updateProximity() } }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleAnswer(intent)
    }

    /** "Answer" on the incoming-call notification lands here so the call screen opens too. */
    private fun handleAnswer(i: Intent?) {
        if (i?.getBooleanExtra(EXTRA_ANSWER, false) == true) {
            i.removeExtra(EXTRA_ANSWER)
            CallManager.answer()
        }
    }

    /** Blank the screen against your ear (earpiece route only) so cheeks can't press buttons. */
    private fun updateProximity() {
        val ui = CallManager.ui.value
        // Only blank the screen once the route is KNOWN to be the earpiece: assuming it while the audio state
        // is still unknown turned the display off (and froze the call screen) on speaker/Bluetooth calls.
        val route = CallManager.audio.value?.route
        val want = ui != null && !behind && route == CallAudioState.ROUTE_EARPIECE &&
            (ui.state == Call.STATE_ACTIVE || ui.state == Call.STATE_DIALING || ui.state == Call.STATE_CONNECTING)
        val pm = getSystemService(PowerManager::class.java)
        if (want && proximity == null && pm.isWakeLockLevelSupported(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK)) {
            Log.d("DialerCall", "proximity lock on (earpiece)")
            proximity = pm.newWakeLock(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK, "dialer:proximity").apply {
                setReferenceCounted(false)
                acquire(2 * 60 * 60 * 1000L)
            }
        } else if (!want) releaseProximity()
    }

    /** Accessibility: read the caller's name aloud once while the phone rings. */
    private fun maybeSpeak(ui: CallUi?) {
        if (ui == null || ui.state != Call.STATE_RINGING) {
            tts?.stop()
            return
        }
        if (!AppPrefs.speakCaller(this)) return
        val who = ui.name ?: return
        if (spokenFor == who) return
        spokenFor = who
        val text = "Call from $who"
        val existing = tts
        if (existing != null) existing.speak(text, TextToSpeech.QUEUE_FLUSH, null, "caller")
        else tts = TextToSpeech(applicationContext) { status ->
            if (status == TextToSpeech.SUCCESS) tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "caller")
        }
    }

    private fun releaseProximity() {
        if (proximity != null) Log.d("DialerCall", "proximity lock off")
        proximity?.takeIf { it.isHeld }?.release(PowerManager.RELEASE_FLAG_WAIT_FOR_NO_PROXIMITY)
        proximity = null
    }

    override fun onDestroy() {
        releaseProximity()
        tts?.shutdown()
        tts = null
        if (open?.get() === this) open = null
        super.onDestroy()
    }

    companion object {
        const val EXTRA_ANSWER = "answer"
        @Volatile private var open: java.lang.ref.WeakReference<InCallActivity>? = null

        /** Close the call screen only (never whatever other activity happens to be in front), and never under a call that came meanwhile. */
        fun finishIfOpen() {
            open?.get()?.let { a -> a.runOnUiThread { if (!a.isFinishing && CallManager.ui.value == null) a.finish() } }
        }
    }
}
