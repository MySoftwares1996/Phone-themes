package expo.modules.launcherkit

import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.MediaRecorder
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.provider.MediaStore
import android.widget.Toast

/** Shows Android's own "record your screen?" question; recording starts only when the person agrees to it. */
class RecordConsentActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    if (savedInstanceState != null) return
    runCatching {
      @Suppress("DEPRECATION")
      startActivityForResult(getSystemService(MediaProjectionManager::class.java).createScreenCaptureIntent(), 1)
    }.onFailure { finish() }
  }

  @Deprecated("The platform call; this screen has no AndroidX parts")
  override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
    if (resultCode == RESULT_OK && data != null) {
      val start = Intent(this, ScreenRecordService::class.java).putExtra("code", resultCode).putExtra("data", data)
      runCatching { startForegroundService(start) }
    }
    finish()
  }
}

/** Records the screen, without sound, to Movies/PhoneThemes until stopped from its notification or the tile. */
class ScreenRecordService : Service() {
  private var projection: MediaProjection? = null
  private var recorder: MediaRecorder? = null
  private var display: VirtualDisplay? = null
  private var file: ParcelFileDescriptor? = null
  private var uri: Uri? = null
  private var started = false

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == STOP || Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
      stopSelf()
      return START_NOT_STICKY
    }
    if (started) return START_NOT_STICKY
    val code = intent?.getIntExtra("code", 0) ?: 0
    @Suppress("DEPRECATION")
    val data = intent?.getParcelableExtra<Intent>("data")
    if (data == null) {
      stopSelf()
      return START_NOT_STICKY
    }
    runCatching { begin(code, data) }.onFailure {
      android.util.Log.w("PhoneThemes", "Recording couldn't start: ${it.javaClass.simpleName} ${it.message}")
      Toast.makeText(this, "The screen could not be recorded", Toast.LENGTH_LONG).show()
      stopSelf()
    }
    return START_NOT_STICKY
  }

  private fun begin(code: Int, data: Intent) {
    val manager = getSystemService(NotificationManager::class.java)
    manager.createNotificationChannel(NotificationChannel(CHANNEL, "Screen recording", NotificationManager.IMPORTANCE_LOW))
    val stop = PendingIntent.getService(this, 0, Intent(this, ScreenRecordService::class.java).setAction(STOP), PendingIntent.FLAG_IMMUTABLE)
    val note = Notification.Builder(this, CHANNEL)
      .setSmallIcon(android.R.drawable.presence_video_online)
      .setContentTitle("Recording the screen")
      .setContentText("Tap to stop")
      .setContentIntent(stop)
      .setOngoing(true)
      // How long it runs, also in the status bar's pill.
      .setUsesChronometer(true)
      .setWhen(System.currentTimeMillis())
      .setShowWhen(true)
      .build()
    startForeground(ID, note, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)

    val media = getSystemService(MediaProjectionManager::class.java).getMediaProjection(code, data)!!
    projection = media
    media.registerCallback(object : MediaProjection.Callback() {
      override fun onStop() = stopSelf()
    }, Handler(Looper.getMainLooper()))

    val metrics = resources.displayMetrics
    val scale = minOf(1f, 1080f / minOf(metrics.widthPixels, metrics.heightPixels))
    // Video encoders want sizes in steps of 16.
    val width = (metrics.widthPixels * scale).toInt() / 16 * 16
    val height = (metrics.heightPixels * scale).toInt() / 16 * 16

    val values = ContentValues().apply {
      put(MediaStore.Video.Media.DISPLAY_NAME, "Screen ${System.currentTimeMillis()}.mp4")
      put(MediaStore.Video.Media.MIME_TYPE, "video/mp4")
      put(MediaStore.Video.Media.RELATIVE_PATH, "Movies/PhoneThemes")
      put(MediaStore.Video.Media.IS_PENDING, 1)
    }
    uri = contentResolver.insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, values)!!
    file = contentResolver.openFileDescriptor(uri!!, "w")!!

    @Suppress("DEPRECATION")
    val record = if (Build.VERSION.SDK_INT >= 31) MediaRecorder(this) else MediaRecorder()
    recorder = record
    record.setVideoSource(MediaRecorder.VideoSource.SURFACE)
    record.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
    record.setVideoEncoder(MediaRecorder.VideoEncoder.H264)
    record.setVideoSize(width, height)
    record.setVideoFrameRate(30)
    record.setVideoEncodingBitRate(8_000_000)
    record.setOutputFile(file!!.fileDescriptor)
    record.prepare()
    display = media.createVirtualDisplay(
      "screen-record", width, height, metrics.densityDpi,
      DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, record.surface, null, null,
    )
    record.start()
    started = true
    recording = true
  }

  override fun onDestroy() {
    recording = false
    // A recording stopped at once has no picture in it: that file is thrown away.
    val saved = started && runCatching { recorder?.stop() }.isSuccess
    started = false
    runCatching { recorder?.release() }
    runCatching { display?.release() }
    runCatching { projection?.stop() }
    runCatching { file?.close() }
    uri?.let {
      runCatching {
        if (saved) {
          contentResolver.update(it, ContentValues().apply { put(MediaStore.Video.Media.IS_PENDING, 0) }, null, null)
          Toast.makeText(this, "Recording saved in Movies", Toast.LENGTH_LONG).show()
        } else {
          contentResolver.delete(it, null, null)
        }
      }
    }
    uri = null
    recorder = null
    display = null
    projection = null
    file = null
    super.onDestroy()
  }

  companion object {
    private const val STOP = "stop"
    private const val CHANNEL = "screen-recording"
    private const val ID = 7301

    @Volatile
    var recording = false
      private set

    fun stop(context: Context) {
      context.stopService(Intent(context, ScreenRecordService::class.java))
    }
  }
}
