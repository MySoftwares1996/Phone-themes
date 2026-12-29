package com.mysoftwares.dialer.recording

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.MediaRecorder
import android.os.Build
import android.os.IBinder
import android.util.Log
import android.widget.Toast
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import com.mysoftwares.dialer.R
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Foreground (microphone) service so recording keeps working if the user leaves the call screen.
 * Files live in the app's private storage, so no other app can read them.
 */
class RecordingService : Service() {
    private var recorder: MediaRecorder? = null
    private var file: File? = null
    private val startedAt = System.currentTimeMillis()

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        instance = this
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CHANNEL, getString(R.string.dialer_call_recording_channel), NotificationManager.IMPORTANCE_LOW))
        val notification: Notification = NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.dialer_ic_stat_call)
            .setContentTitle(getString(R.string.dialer_recording_call))
            .setOngoing(true)
            // How long it runs, also in the launcher's status bar.
            .setUsesChronometer(true)
            .setWhen(startedAt)
            .setShowWhen(true)
            .build()
        val type = if (Build.VERSION.SDK_INT >= 30) ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE else 0
        ServiceCompat.startForeground(this, NOTIF_ID, notification, type)

        if (recorder != null) return START_NOT_STICKY // already recording: a second start must not leak the recorder
        val label = intent?.getStringExtra(EXTRA_LABEL).orEmpty().filter { it.isLetterOrDigit() || it == '+' }.take(24)
        if (!CallRecorder.wanted || !startRecording(label)) finish()
        return START_NOT_STICKY
    }

    private fun startRecording(label: String): Boolean {
        val stamp = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())
        val target = File(dir(this).apply { mkdirs() }, "Call_${stamp}_$label.m4a")
        file = target
        return try {
            @Suppress("DEPRECATION")
            val r = if (Build.VERSION.SDK_INT >= 31) MediaRecorder(this) else MediaRecorder()
            r.setAudioSource(MediaRecorder.AudioSource.MIC)
            r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            r.setAudioEncodingBitRate(96_000)
            r.setAudioSamplingRate(44_100)
            r.setOutputFile(target.absolutePath)
            r.prepare()
            r.start()
            recorder = r
            CallRecorder._isRecording.value = true
            true
        } catch (e: Exception) {
            Log.e(TAG, "Unable to start recording", e)
            Toast.makeText(this, R.string.dialer_recording_failed, Toast.LENGTH_SHORT).show()
            target.delete()
            file = null
            false
        }
    }

    /** Stop, finalize the file and shut the service down. Safe to call more than once. */
    fun finish() {
        var saved = false
        recorder?.let {
            try { it.stop(); saved = true } catch (e: RuntimeException) { file?.delete() } // stop() throws if nothing was captured
            it.release()
        }
        recorder = null
        if (saved) Toast.makeText(this, R.string.dialer_recording_saved, Toast.LENGTH_SHORT).show()
        file = null
        CallRecorder._isRecording.value = false
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        if (instance === this) instance = null
        CallRecorder._isRecording.value = false
        super.onDestroy()
    }

    companion object {
        const val EXTRA_LABEL = "label"
        private const val CHANNEL = "recording"
        private const val NOTIF_ID = 7
        private const val TAG = "RecordingService"
        @Volatile var instance: RecordingService? = null

        fun dir(ctx: Context) = File(ctx.filesDir, "CallRecordings")
    }
}
