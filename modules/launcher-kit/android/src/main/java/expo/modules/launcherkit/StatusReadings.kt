package expo.modules.launcherkit

import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.camera2.CameraManager
import android.media.AudioManager
import android.media.AudioRecordingConfiguration
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.wifi.WifiManager
import android.os.BatteryManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.telephony.SignalStrength
import android.telephony.SubscriptionManager
import android.telephony.TelephonyCallback
import android.telephony.TelephonyDisplayInfo
import android.telephony.TelephonyManager
import android.text.format.DateFormat
import android.util.Log
import java.util.Date

/** What the status bar shows. */
data class StatusNow(
  val time: String = "",
  /** 0 to 100. */
  val battery: Int = 100,
  val charging: Boolean = false,
  val saver: Boolean = false,
  /** Bars, 0 to 4. */
  val signal: Int = 0,
  val airplane: Boolean = false,
  /** 1 to 3, or 0 when the phone is not on Wi-Fi. */
  val wifi: Int = 0,
  /** "5G", "4G"... while on mobile data, when the phone says which. */
  val mobile: String = "",
  val mic: Boolean = false,
  val camera: Boolean = false,
)

/**
 * The phone's own readings for the status bar. Android says when each one changes, so nothing is asked again and again:
 * [changed] is called on the main thread, and only when something shown is different.
 */
class StatusReadings(private val context: Context, private val changed: (StatusNow) -> Unit) {
  private val main = Handler(Looper.getMainLooper())
  private val undo = mutableListOf<() -> Unit>()
  private val busyCameras = HashSet<String>()

  var now = StatusNow()
    private set

  private fun set(next: StatusNow) {
    if (next == now) return
    now = next
    changed(next)
  }

  private val news = object : BroadcastReceiver() {
    override fun onReceive(c: Context?, intent: Intent?) {
      if (intent?.action == Intent.ACTION_BATTERY_CHANGED) battery(intent)
      if (intent?.action == Intent.ACTION_TIME_TICK) {
        // Another SIM carries the data from now on.
        if (sim != dataSim()) part("signal") { watchSignal() }
        if (!typeWatched) mobileType()
      }
      read()
    }
  }

  fun start() {
    stop()
    val filter = IntentFilter(Intent.ACTION_TIME_TICK)
    listOf(
      Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED, Intent.ACTION_BATTERY_CHANGED,
      Intent.ACTION_AIRPLANE_MODE_CHANGED, PowerManager.ACTION_POWER_SAVE_MODE_CHANGED,
    ).forEach(filter::addAction)
    part("clock and battery") {
      context.registerReceiver(news, filter)?.let(::battery)
      undo.add { context.unregisterReceiver(news) }
    }
    part("network") { watchNetwork() }
    part("signal") { watchSignal() }
    part("microphone") { watchMicrophone() }
    part("camera") { watchCamera() }
    read()
  }

  fun stop() {
    (undo + undoSignal).forEach { runCatching(it) }
    undo.clear()
    undoSignal.clear()
    busyCameras.clear()
    typeWatched = false
  }

  /** One reading a phone refuses must not take the others with it. */
  private fun part(name: String, start: () -> Unit) {
    runCatching(start).onFailure { Log.w("PhoneThemes", "Status bar: no $name (${it.javaClass.simpleName})") }
  }

  /** The clock (also when the person changes 12 or 24 hours), Battery saver and Aeroplane mode. */
  fun read() {
    val pattern = if (DateFormat.is24HourFormat(context)) "HH:mm" else "h:mm"
    set(
      now.copy(
        time = DateFormat.format(pattern, Date()).toString(),
        saver = context.getSystemService(PowerManager::class.java)?.isPowerSaveMode == true,
        airplane = Settings.Global.getInt(context.contentResolver, Settings.Global.AIRPLANE_MODE_ON, 0) == 1,
      ),
    )
  }

  private fun battery(intent: Intent) {
    val scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, 100)
    val level = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
    if (level < 0 || scale <= 0) return
    val state = intent.getIntExtra(BatteryManager.EXTRA_STATUS, 0)
    set(
      now.copy(
        battery = (level * 100 / scale).coerceIn(0, 100),
        charging = state == BatteryManager.BATTERY_STATUS_CHARGING ||
          (state == BatteryManager.BATTERY_STATUS_FULL && intent.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0),
      ),
    )
  }

  private var onMobile = false
  private var type = ""
  private var typeWatched = false

  private fun watchNetwork() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val connections = context.getSystemService(ConnectivityManager::class.java) ?: return
    val callback = object : ConnectivityManager.NetworkCallback() {
      override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) {
        val wifi = caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
        onMobile = !wifi && caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)
        if (onMobile && !typeWatched) mobileType()
        set(now.copy(wifi = if (wifi) wifiLevel(caps) else 0, mobile = if (onMobile) type else ""))
      }

      override fun onLost(network: Network) {
        onMobile = false
        set(now.copy(wifi = 0, mobile = ""))
      }
    }
    connections.registerDefaultNetworkCallback(callback, main)
    undo.add { connections.unregisterNetworkCallback(callback) }
  }

  private fun wifiLevel(caps: NetworkCapabilities): Int {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R || caps.signalStrength == Int.MIN_VALUE) return 3
    val wifi = context.getSystemService(WifiManager::class.java) ?: return 3
    val most = wifi.maxSignalLevel.coerceAtLeast(1)
    return (wifi.calculateSignalLevel(caps.signalStrength) * 3f / most).let { Math.round(it) }.coerceIn(1, 3)
  }

  private val undoSignal = mutableListOf<() -> Unit>()
  private var sim = SubscriptionManager.INVALID_SUBSCRIPTION_ID

  /** The SIM that carries the mobile data. */
  private fun dataSim() =
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) SubscriptionManager.INVALID_SUBSCRIPTION_ID else SubscriptionManager.getDefaultDataSubscriptionId()

  private fun phone(): TelephonyManager? {
    val any = context.getSystemService(TelephonyManager::class.java) ?: return null
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N || sim == SubscriptionManager.INVALID_SUBSCRIPTION_ID) return any
    return any.createForSubscriptionId(sim)
  }

  private fun watchSignal() {
    undoSignal.forEach { runCatching(it) }
    undoSignal.clear()
    typeWatched = false
    sim = dataSim()
    val phone = phone() ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) phone.signalStrength?.let { set(now.copy(signal = it.level.coerceIn(0, 4))) }
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return
    val bars = object : TelephonyCallback(), TelephonyCallback.SignalStrengthsListener {
      override fun onSignalStrengthsChanged(strength: SignalStrength) = set(now.copy(signal = strength.level.coerceIn(0, 4)))
    }
    phone.registerTelephonyCallback(context.mainExecutor, bars)
    undoSignal.add { phone.unregisterTelephonyCallback(bars) }
    // Needs the phone permission, which the Dialer asks for: without it the bar shows no "5G".
    runCatching {
      val kind = object : TelephonyCallback(), TelephonyCallback.DisplayInfoListener {
        override fun onDisplayInfoChanged(info: TelephonyDisplayInfo) {
          val fast = info.overrideNetworkType == TelephonyDisplayInfo.OVERRIDE_NETWORK_TYPE_NR_NSA ||
            info.overrideNetworkType == TelephonyDisplayInfo.OVERRIDE_NETWORK_TYPE_NR_ADVANCED
          type = if (fast) "5G" else name(info.networkType)
          set(now.copy(mobile = if (onMobile) type else ""))
        }
      }
      phone.registerTelephonyCallback(context.mainExecutor, kind)
      typeWatched = true
      undoSignal.add { phone.unregisterTelephonyCallback(kind) }
    }
  }

  /** Asked for once a minute where Android does not tell by itself. */
  @SuppressLint("MissingPermission")
  private fun mobileType() {
    type = runCatching { name(phone()?.dataNetworkType ?: 0) }.getOrDefault("")
  }

  private fun name(type: Int) = when (type) {
    TelephonyManager.NETWORK_TYPE_NR -> "5G"
    TelephonyManager.NETWORK_TYPE_LTE, TelephonyManager.NETWORK_TYPE_IWLAN -> "4G"
    TelephonyManager.NETWORK_TYPE_UMTS, TelephonyManager.NETWORK_TYPE_HSDPA, TelephonyManager.NETWORK_TYPE_HSUPA,
    TelephonyManager.NETWORK_TYPE_HSPA, TelephonyManager.NETWORK_TYPE_HSPAP, TelephonyManager.NETWORK_TYPE_TD_SCDMA -> "3G"
    TelephonyManager.NETWORK_TYPE_GPRS, TelephonyManager.NETWORK_TYPE_EDGE, TelephonyManager.NETWORK_TYPE_GSM -> "2G"
    else -> ""
  }

  /** The bar covers Android's own dot for the microphone and the camera, so it must always show one itself. */
  private fun watchMicrophone() {
    val audio = context.getSystemService(AudioManager::class.java) ?: return
    fun look(list: List<AudioRecordingConfiguration>) {
      // Not the phone's own waiting for "Hey Google".
      set(now.copy(mic = list.any { it.clientAudioSource != HOTWORD && (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || !it.isClientSilenced) }))
    }
    val callback = object : AudioManager.AudioRecordingCallback() {
      override fun onRecordingConfigChanged(configs: List<AudioRecordingConfiguration>) = look(configs)
    }
    audio.registerAudioRecordingCallback(callback, main)
    undo.add { audio.unregisterAudioRecordingCallback(callback) }
    look(audio.activeRecordingConfigurations)
  }

  private fun watchCamera() {
    val cameras = context.getSystemService(CameraManager::class.java) ?: return
    val callback = object : CameraManager.AvailabilityCallback() {
      override fun onCameraAvailable(id: String) {
        busyCameras.remove(id)
        set(now.copy(camera = busyCameras.isNotEmpty()))
      }

      override fun onCameraUnavailable(id: String) {
        busyCameras.add(id)
        set(now.copy(camera = true))
      }
    }
    cameras.registerAvailabilityCallback(callback, main)
    undo.add { cameras.unregisterAvailabilityCallback(callback) }
  }

  private companion object {
    /** Android's own number for it, which it does not name for apps. */
    const val HOTWORD = 1999
  }
}
