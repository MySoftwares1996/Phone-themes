package com.mysoftwares.dialer.call

import android.Manifest
import android.content.Context
import android.telephony.SmsManager
import android.util.Log
import android.widget.Toast
import android.os.Handler
import android.os.Looper
import android.telecom.Call
import android.telecom.CallAudioState
import android.telecom.DisconnectCause
import android.telecom.PhoneAccountHandle
import android.telecom.VideoProfile
import com.mysoftwares.dialer.DialUtils
import com.mysoftwares.dialer.R
import com.mysoftwares.dialer.data.Repository
import com.mysoftwares.dialer.data.Sims
import com.mysoftwares.dialer.data.has
import com.mysoftwares.dialer.recording.CallRecorder
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/** Immutable snapshot of the call the UI should show. */
data class CallUi(
    val state: Int,
    val number: String,
    val name: String?,
    val connectTimeMs: Long,
    val callCount: Int,
    val canMerge: Boolean,
    val isConference: Boolean,
    val canHold: Boolean,
    /** Label of another call that is on hold (second line), if any. */
    val heldLabel: String?,
    /** "SIM 2 · Jio" - only on phones with two SIMs. */
    val simLabel: String?,
    /** People in the conference (empty otherwise). */
    val participants: List<Participant>,
)

/** One person in a conference call. [key] identifies the underlying Call for split/drop. */
data class Participant(val key: Int, val label: String?, val canSplit: Boolean, val canDrop: Boolean)

/** Shown briefly after the last connected call finishes. */
data class EndedCall(
    val number: String,
    val name: String?,
    val durationSec: Long,
    val account: PhoneAccountHandle?,
)

/** Bridges Telecom's [Call] objects (main thread only) to Compose via StateFlow. */
@Suppress("DEPRECATION")
object CallManager {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val calls = mutableListOf<Call>()
    private val names = mutableMapOf<Call, String>()
    private val simLabels = mutableMapOf<Call, String>()
    private val connectedAt = mutableMapOf<Call, Long>()
    private var endedAtMs = 0L

    private val _ended = MutableStateFlow<EndedCall?>(null)
    val ended: StateFlow<EndedCall?> = _ended.asStateFlow()

    fun clearEnded() { _ended.value = null }

    private val _ui = MutableStateFlow<CallUi?>(null)
    val ui: StateFlow<CallUi?> = _ui.asStateFlow()

    private val _audio = MutableStateFlow<CallAudioState?>(null)
    val audio: StateFlow<CallAudioState?> = _audio.asStateFlow()

    var service: CallService? = null
    /** For strings: Telecom hands us a context with the first call. */
    private var appCtx: Context? = null
    private fun str(id: Int, fallback: String) = appCtx?.getString(id) ?: fallback

    private const val TAG = "DialerCall"

    private val callback = object : Call.Callback() {
        override fun onStateChanged(call: Call, state: Int) {
            Log.d(TAG, "state -> $state")
            refresh()
        }
        override fun onDetailsChanged(call: Call, details: Call.Details) = refresh()
        override fun onParentChanged(call: Call, parent: Call?) = refresh()
        override fun onChildrenChanged(call: Call, children: MutableList<Call>) = refresh()
        override fun onConferenceableCallsChanged(call: Call, conferenceableCalls: MutableList<Call>) = refresh()
    }

    fun onCallAdded(ctx: Context, call: Call) {
        Log.d(TAG, "call added, state=${call.state}")
        if (call in calls) return
        appCtx = ctx.applicationContext
        calls += call
        _ended.value = null
        call.registerCallback(callback)
        val number = numberOf(call)
        runCatching {
            val sims = Sims.list(ctx.applicationContext)
            val handle = call.details?.accountHandle
            val i = if (sims.size >= 2 && handle != null) sims.indexOfFirst { it.handle == handle } else -1
            if (i >= 0) simLabels[call] = ctx.getString(R.string.dialer_sim_label, i + 1, sims[i].label)
        }
        scope.launch {
            Repository.lookupName(ctx.applicationContext, number)?.let { if (call in calls) { names[call] = it; refresh() } }
        }
        refresh()
    }

    fun onCallRemoved(call: Call) {
        call.unregisterCallback(callback)
        val connected = connectedAt.remove(call) ?: 0L
        val wasTop = call.parent == null
        val label = if (call.children.isNotEmpty()) null else names[call]
        val handle = runCatching { call.details?.accountHandle }.getOrNull()
        val number = numberOf(call)
        val missed = runCatching { call.details?.disconnectCause?.code == DisconnectCause.MISSED }.getOrDefault(false)
        val outgoing = runCatching { call.details?.callDirection == Call.Details.DIRECTION_OUTGOING }.getOrDefault(false)
        calls -= call
        names -= call
        simLabels -= call
        // Remember a finished conversation so the call screen can offer "call back". A conference's
        // children are removed right after it, so keep the first one.
        val now = System.currentTimeMillis()
        if (EndedLogic.shouldShow(wasTop, connected, topLevel().any(::isLive), now, endedAtMs)) {
            endedAtMs = now
            _ended.value = EndedCall(number, label, EndedLogic.durationSec(connected, now), handle)
        }
        if (missed && wasTop) service?.let { MissedCallNotifier.show(it, number, label) }
        else if (connected > 0L || outgoing) service?.applicationContext?.let { ctx ->
            MissedCallNotifier.done(ctx, number)
            // The phone writes the call down a moment later.
            scope.launch(kotlinx.coroutines.Dispatchers.IO) { kotlinx.coroutines.delay(3000); DigestWorker.again(ctx) }
        }
        refresh()
    }

    private var routeSettled = false

    fun updateAudio(state: CallAudioState?) {
        _audio.value = state
        if (state != null && !routeSettled) {
            routeSettled = true
            // Bluetooth carries calls in low-quality mono: if the user prefers the phone, switch once per call.
            val ctx = service
            if (ctx != null && state.route == CallAudioState.ROUTE_BLUETOOTH && com.mysoftwares.dialer.data.AppPrefs.preferEarpiece(ctx) &&
                state.supportedRouteMask and CallAudioState.ROUTE_EARPIECE != 0
            ) {
                com.mysoftwares.dialer.diag.AppLog.log("audio", "preferring earpiece over bluetooth")
                service?.setAudioRoute(CallAudioState.ROUTE_EARPIECE)
            }
        }
        if (state != null) {
            com.mysoftwares.dialer.diag.AppLog.log(
                "audio",
                "route=${routeName(state.route)} available=[${routeNames(state.supportedRouteMask)}] muted=${state.isMuted}" +
                    (state.activeBluetoothDevice?.let { " bluetooth=active" } ?: ""),
            )
        }
        // Its button says "Unmute" while the microphone is off.
        service?.let { CallNotifier.update(it) }
    }

    private fun routeName(route: Int) = when (route) {
        CallAudioState.ROUTE_EARPIECE -> "earpiece"
        CallAudioState.ROUTE_BLUETOOTH -> "bluetooth"
        CallAudioState.ROUTE_WIRED_HEADSET -> "wired headset"
        CallAudioState.ROUTE_SPEAKER -> "speaker"
        else -> "route $route"
    }

    private fun routeNames(mask: Int) = listOf(
        CallAudioState.ROUTE_EARPIECE, CallAudioState.ROUTE_BLUETOOTH, CallAudioState.ROUTE_WIRED_HEADSET, CallAudioState.ROUTE_SPEAKER,
    ).filter { mask and it != 0 }.joinToString { routeName(it) }

    private fun numberOf(call: Call) = call.details?.handle?.schemeSpecificPart.orEmpty()

    /** Conference participants are children of a conference call; the UI only shows the parent. */
    private fun topLevel() = calls.filter { it.parent == null }

    private fun isLive(c: Call) = c.state != Call.STATE_DISCONNECTED && c.state != Call.STATE_DISCONNECTING

    /** Ringing first, then the call in the foreground (active/dialing), then anything on hold. */
    private fun primary(): Call? {
        val top = topLevel()
        return top.firstOrNull { it.state == Call.STATE_RINGING }
            ?: top.firstOrNull { it.state == Call.STATE_ACTIVE || it.state == Call.STATE_DIALING || it.state == Call.STATE_CONNECTING }
            ?: top.firstOrNull { isLive(it) }
            ?: top.firstOrNull()
    }

    private fun labelOf(c: Call) =
        if (c.children.isNotEmpty()) str(R.string.dialer_conference_call, "Conference call") else names[c] ?: numberOf(c).ifBlank { str(R.string.dialer_private_number, "Private number") }

    private fun refresh() {
        // Telecom's live list is the truth: drop copies left over if the service was re-bound mid-call,
        // otherwise a stale "ringing" copy would keep the screen on Answer after the call was answered.
        service?.calls?.let { live ->
            val stale = calls.filter { it !in live }
            if (stale.isNotEmpty()) {
                Log.i(TAG, "dropping ${stale.size} stale call(s)")
                stale.forEach { it.unregisterCallback(callback) }
                calls.removeAll(stale.toSet())
                stale.forEach { names -= it; simLabels -= it; connectedAt -= it }
            }
        }
        calls.forEach { c -> c.details?.connectTimeMillis?.takeIf { it > 0 }?.let { connectedAt[c] = it } }
        val p = primary()
        _ui.value = p?.let {
            val others = topLevel().filter { o -> o !== it && o.state == Call.STATE_HOLDING }
            CallUi(
                state = it.state,
                number = numberOf(it),
                name = if (it.children.isNotEmpty()) str(R.string.dialer_conference_call, "Conference call") else names[it],
                connectTimeMs = it.details?.connectTimeMillis ?: 0L,
                callCount = topLevel().size,
                canMerge = it.conferenceableCalls.isNotEmpty() ||
                    it.details?.can(Call.Details.CAPABILITY_MERGE_CONFERENCE) == true,
                isConference = it.children.isNotEmpty(),
                canHold = it.state == Call.STATE_HOLDING || it.details?.can(Call.Details.CAPABILITY_HOLD) == true,
                heldLabel = others.firstOrNull()?.let(::labelOf),
                simLabel = simLabels[it],
                participants = it.children.map { c ->
                    Participant(
                        key = System.identityHashCode(c),
                        label = names[c] ?: DialUtils.format(numberOf(c)).ifBlank { null },
                        canSplit = c.details?.can(Call.Details.CAPABILITY_SEPARATE_FROM_CONFERENCE) == true,
                        canDrop = c.details?.can(Call.Details.CAPABILITY_DISCONNECT_FROM_CONFERENCE) == true,
                    )
                },
            )
        }
        if (topLevel().none(::isLive)) {
            CallRecorder.stop()
            routeSettled = false
        }
        service?.let { RingExtras.update(it, p?.state == Call.STATE_RINGING) }
        service?.let { CallNotifier.update(it) }
    }

    fun answer() { primary()?.answer(VideoProfile.STATE_AUDIO_ONLY) }

    /**
     * Ends the call on screen. Telecom's own list is used (the app's copy can hold a stale entry), every live
     * call that is not on hold is ended, and if one is still live a moment later it is asked once more, so a
     * single tap on the red button is enough.
     */
    fun hangUp() {
        com.mysoftwares.dialer.diag.AppLog.log("call", "End pressed: " + (service?.calls ?: calls).joinToString { "state=${it.state}${if (it.parent != null) " child" else ""}" })
        val all = (service?.calls ?: calls).filter { it.parent == null && isLive(it) }
        val targets = all.filter { it.state == Call.STATE_RINGING }.ifEmpty {
            all.filter { it.state != Call.STATE_HOLDING }.ifEmpty { all }
        }
        targets.forEach(::end)
        Handler(Looper.getMainLooper()).postDelayed({ targets.filter { isLive(it) }.forEach(::end) }, 1200)
    }

    private fun end(c: Call) {
        com.mysoftwares.dialer.diag.AppLog.log("call", "ending call in state ${c.state}")
        runCatching { if (c.state == Call.STATE_RINGING) c.reject(false, null) else c.disconnect() }
            .onFailure { Log.w(TAG, "end call failed", it) }
    }

    /**
     * Declines the ringing call and texts the caller. With SEND_SMS we send it ourselves (and say so if it
     * fails); otherwise we ask Telecom to do it, which depends on the carrier/SIM.
     */
    fun rejectWithMessage(ctx: Context, text: String) {
        val c = primary() ?: return
        if (c.state != Call.STATE_RINGING) return
        val number = numberOf(c)
        if (number.isNotBlank() && ctx.has(Manifest.permission.SEND_SMS)) {
            c.reject(false, null)
            try {
                val sms = ctx.getSystemService(SmsManager::class.java)
                sms.sendMultipartTextMessage(number, null, sms.divideMessage(text), null, null)
            } catch (e: Exception) {
                Toast.makeText(ctx, R.string.dialer_sms_failed, Toast.LENGTH_LONG).show()
            }
        } else {
            c.reject(true, text)
        }
    }

    /** Take one person out of the conference into a private call. */
    fun splitParticipant(key: Int) {
        primary()?.children?.firstOrNull { System.identityHashCode(it) == key }?.splitFromConference()
    }

    /** Remove one person from the conference. */
    fun dropParticipant(key: Int) {
        primary()?.children?.firstOrNull { System.identityHashCode(it) == key }?.disconnect()
    }

    fun toggleHold() {
        val c = primary() ?: return
        if (c.state == Call.STATE_HOLDING) c.unhold() else c.hold()
    }

    /** Merge the foreground call with a held/conferenceable one into a conference. */
    fun merge() {
        val c = primary() ?: return
        val other = c.conferenceableCalls.firstOrNull()
        if (other != null) c.conference(other)
        else if (c.details?.can(Call.Details.CAPABILITY_MERGE_CONFERENCE) == true) c.mergeConference()
    }

    /** Bring the held call to the foreground; Telecom puts the current one on hold. */
    fun swap() {
        val p = primary()
        topLevel().firstOrNull { it !== p && it.state == Call.STATE_HOLDING }?.unhold()
    }

    fun setMuted(muted: Boolean) { service?.setMuted(muted) }

    fun setRoute(route: Int) {
        com.mysoftwares.dialer.diag.AppLog.log("audio", "route requested: ${routeName(route)}")
        service?.setAudioRoute(route)
    }

    private var toneEnds: Job? = null

    /** Each digit sounds for its full time. The end of the one before must not cut it off, or a menu misses fast typed digits. */
    fun sendDtmf(digit: Char) {
        val c = primary() ?: return
        if (toneEnds?.isActive == true) {
            toneEnds?.cancel()
            c.stopDtmfTone()
        }
        c.playDtmfTone(digit)
        toneEnds = scope.launch { delay(150); c.stopDtmfTone() }
    }
}
