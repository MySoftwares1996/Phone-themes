package com.mysoftwares.dialer.recording

import android.content.Context
import androidx.core.content.ContextCompat
import android.content.Intent
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Public facade for call recording. Android does not let third-party apps capture the remote party
 * (VOICE_CALL is system-only), so this records the microphone; the far end is only audible when the
 * call is on speaker. Recordings are saved to Music/CallRecordings via MediaStore.
 */
object CallRecorder {
    internal val _isRecording = MutableStateFlow(false)
    val isRecording: StateFlow<Boolean> = _isRecording.asStateFlow()

    /** False once stopped: the service may only come up after the call has already ended. */
    @Volatile internal var wanted = false

    fun start(ctx: Context, label: String) {
        if (_isRecording.value) return
        wanted = true
        ContextCompat.startForegroundService(
            ctx,
            Intent(ctx, RecordingService::class.java).putExtra(RecordingService.EXTRA_LABEL, label),
        )
    }

    /** Stops on the main thread: the service shows a Toast and must not be finished from two threads at once. */
    fun stop() {
        wanted = false
        if (android.os.Looper.myLooper() == android.os.Looper.getMainLooper()) RecordingService.instance?.finish()
        else android.os.Handler(android.os.Looper.getMainLooper()).post { RecordingService.instance?.finish() }
    }
}
