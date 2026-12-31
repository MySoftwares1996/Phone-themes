package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.content.Intent
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.MediaStore
import android.util.Log
import kotlin.math.abs
import kotlin.math.max

/**
 * Two short knocks on the back of the phone, out of how it is shaken. A knock from behind pushes the phone towards its own screen (z
 * goes up first), a finger on the screen the other way. Around the two it has to be quiet: walking and typing are a row of many.
 */
internal class KnockRule(private val strong: Float) {
  private var lastZ = Float.NaN
  private var lastX = 0f
  private var lastY = 0f
  /** The slow part: how the phone is held. */
  private var slow = 0f
  private var knocks = ArrayDeque<Long>()
  /** The last time that anything moved, before the knock at hand. */
  private var stirred = -QUIET_MS
  private var busyUntil = 0L
  private var waits = 0L

  /** One reading, `t` in milliseconds. True once two knocks have come, and nothing after them. */
  fun read(t: Long, x: Float, y: Float, z: Float): Boolean {
    if (lastZ.isNaN()) { lastZ = z; lastX = x; lastY = y; slow = z; return false }
    slow += (z - slow) * 0.08f
    val push = z - slow
    val aside = max(abs(x - lastX), abs(y - lastY))
    lastX = x; lastY = y; lastZ = z
    if (t < busyUntil) { return false }
    if (push > strong && aside < push * 1.2f) {
      busyUntil = t + RINGS_MS
      val before = knocks.lastOrNull()
      if (before != null && t - before <= APART_MS && t - before >= CLOSE_MS) { knocks.addLast(t); waits = if (knocks.size == 2) t + AFTER_MS else 0L }
      else { knocks.clear(); waits = 0L; if (t - stirred > QUIET_MS) knocks.addLast(t) }
      stirred = t
      return false
    }
    // A push the other way, or to the side: a finger on the screen, a hand that moves the phone.
    if (abs(push) > strong * 0.75f || aside > strong) { stirred = t; knocks.clear(); waits = 0L; return false }
    if (waits != 0L && t >= waits) { waits = 0L; knocks.clear(); return true }
    return false
  }

  companion object {
    /** So long the phone rings on after a knock. */
    private const val RINGS_MS = 90L
    private const val CLOSE_MS = 110L
    private const val APART_MS = 480L
    private const val QUIET_MS = 350L
    private const val AFTER_MS = 260L
  }
}

/** Two taps on the back of the phone do what was chosen in Settings. The sensor runs only while the screen is on, and only when it is wanted. */
class BackTap(private val service: LockScreenService) : SensorEventListener {
  private val prefs = service.getSharedPreferences("launcher_kit", Context.MODE_PRIVATE)
  private val sensors = service.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
  private val main = Handler(Looper.getMainLooper())
  private var rule = KnockRule(2f)
  private var hears = false
  private var awake = true
  private var touched = 0L
  private var did = 0L
  private var torch = false
  private var watched: CameraManager.TorchCallback? = null

  private fun wish() = prefs.getString("setting:backTap", null).takeIf { !it.isNullOrEmpty() && it != "off" }

  fun screen(lit: Boolean) { awake = lit; sync() }

  fun sync() {
    val on = awake && wish() != null
    rule = KnockRule(when (prefs.getString("setting:backTapForce", null)) { "soft" -> 1.3f; "hard" -> 3.4f; else -> 2.1f })
    if (on == hears) return
    if (on) {
      val sensor = sensors?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) ?: return
      hears = runCatching { sensors!!.registerListener(this, sensor, EVERY_US, main) }.getOrDefault(false)
    } else {
      sensors?.unregisterListener(this)
      hears = false
    }
    if (hears && watched == null) runCatching {
      val made = object : CameraManager.TorchCallback() { override fun onTorchModeChanged(id: String, on: Boolean) { if (id == lamp()) torch = on } }
      cameras().registerTorchCallback(made, main)
      watched = made
    }
  }

  fun stop() {
    awake = false
    sync()
    watched?.let { runCatching { cameras().unregisterTorchCallback(it) } }
    watched = null
  }

  /** A finger is at work on the screen: that is no knock on the back. */
  fun touched() { touched = SystemClock.uptimeMillis() }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
  override fun onSensorChanged(event: SensorEvent?) {
    val v = event?.values ?: return
    if (!rule.read(event.timestamp / 1_000_000, v[0], v[1], v[2])) return
    val now = SystemClock.uptimeMillis()
    if (now - touched < 700 || now - did < 1200) return
    did = now
    runCatching { act(wish() ?: return) }.onFailure { Log.w(TAG, "back tap: ${it.javaClass.simpleName}") }
  }

  private fun cameras() = service.getSystemService(CameraManager::class.java)
  private fun lamp() = cameras().cameraIdList.firstOrNull { cameras().getCameraCharacteristics(it).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true }

  private fun act(what: String) {
    Log.i(TAG, "Back tap: $what")
    Feel.play(service, null, "on", true)
    val locked = LockScreenActivity.locked(service)
    when (what) {
      "torch" -> lamp()?.let { cameras().setTorchMode(it, !torch) }
      "camera" -> service.startActivity(Intent(if (locked) MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA_SECURE else MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      "controls", "notifications" -> PanelActivity.open(service, what)
      "lock" -> if (Build.VERSION.SDK_INT >= 28) service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_LOCK_SCREEN)
      else -> if (Build.VERSION.SDK_INT >= 28) service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_TAKE_SCREENSHOT)
    }
  }

  private companion object {
    const val TAG = "PhoneThemes"
    /** A hundred readings a second: a knock lasts a few hundredths. More than 200 would need a permission. */
    const val EVERY_US = 10_000
  }
}
