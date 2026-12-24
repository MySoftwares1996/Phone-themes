package com.mysoftwares.dialer.bridge

import android.telecom.CallAudioState
import com.mysoftwares.dialer.call.CallManager
import com.mysoftwares.dialer.call.CallUi
import com.mysoftwares.dialer.call.EndedCall
import com.mysoftwares.dialer.data.Sims
import com.mysoftwares.dialer.recording.CallRecorder
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

/** Pushes native call/recording state to JavaScript as JSON strings (one set of collectors per process). */
object BridgeEvents {
    @Volatile private var sink: ((String, String?) -> Unit)? = null
    private var started = false
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    fun attach(to: (String, String?) -> Unit) {
        sink = to
        if (started) return
        started = true
        scope.launch { CallManager.ui.collect { emit("callState", callJson(it)) } }
        scope.launch { CallManager.audio.collect { emit("callAudio", audioJson(it)) } }
        scope.launch { CallManager.ended.collect { emit("callEnded", endedJson(it)) } }
        scope.launch { CallRecorder.isRecording.drop(1).collect { emit("recording", it.toString()) } }
    }

    fun emit(name: String, json: String?) {
        runCatching { sink?.invoke(name, json) }
    }

    fun callJson(c: CallUi?): String? = c?.let {
        JSONObject()
            .put("state", it.state).put("number", it.number).put("name", it.name ?: JSONObject.NULL)
            .put("connectTimeMs", it.connectTimeMs.toDouble()).put("callCount", it.callCount)
            .put("canMerge", it.canMerge).put("isConference", it.isConference).put("canHold", it.canHold)
            .put("heldLabel", it.heldLabel ?: JSONObject.NULL).put("simLabel", it.simLabel ?: JSONObject.NULL)
            .put("participants", JSONArray().apply {
                it.participants.forEach { p ->
                    put(JSONObject().put("key", p.key).put("label", p.label ?: JSONObject.NULL)
                        .put("canSplit", p.canSplit).put("canDrop", p.canDrop))
                }
            })
            .toString()
    }

    fun audioJson(a: CallAudioState?): String? = a?.let {
        JSONObject().put("route", it.route).put("mask", it.supportedRouteMask).put("muted", it.isMuted).toString()
    }

    fun endedJson(e: EndedCall?): String? = e?.let {
        JSONObject()
            .put("number", it.number).put("name", it.name ?: JSONObject.NULL).put("durationSec", it.durationSec.toDouble())
            .put("simId", it.account?.let { h -> Sims.idOf(h) } ?: JSONObject.NULL)
            .toString()
    }
}
