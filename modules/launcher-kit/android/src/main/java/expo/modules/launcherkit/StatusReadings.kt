package expo.modules.launcherkit

import android.annotation.SuppressLint
import android.bluetooth.BluetoothA2dp
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothHeadset
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.camera2.CameraManager
import android.media.AudioManager
import android.media.AudioRecordingConfiguration
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.net.ConnectivityManager
import android.net.LinkProperties
import android.net.Network
import android.net.NetworkCapabilities
import android.net.TrafficStats
import android.net.wifi.WifiManager
import android.os.BatteryManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.provider.Settings
import android.telephony.SignalStrength
import android.telephony.SubscriptionManager
import android.telephony.TelephonyCallback
import android.telephony.TelephonyDisplayInfo
import android.telephony.TelephonyManager
import android.text.format.DateFormat
import android.util.Log
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors

/** What the status bar shows. */
data class StatusNow(
  val time: String = "",
  /** 0 to 100. */
  val battery: Int = 100,
  val charging: Boolean = false,
  val saver: Boolean = false,
  /** Bars, 0 to 4, of the SIM that carries the mobile data. */
  val signal: Int = 0,
  /** The other SIM's, or -1 when there is none. */
  val second: Int = -1,
  val airplane: Boolean = false,
  /** 1 to 3, or 0 when the phone is not on Wi-Fi. */
  val wifi: Int = 0,
  /** "5G", "4G"... while on mobile data, when the phone says which. */
  val mobile: String = "",
  /** How fast the internet goes just now, in as few letters as it takes: "0", "85", "1.2" and its unit. Empty without a network. */
  val speed: String = "",
  val unit: String = "",
  /** The connected Bluetooth device's battery, 0 to 100; -1 where it does not tell, -2 when none is connected. */
  val device: Int = -2,
  /** Android has reached the internet through the network the phone is on, or has not tried yet. */
  val loads: Boolean = true,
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
        // Another SIM carries the data from now on. The part of the phone that is asked may be busy with a call: not on the thread
        // that draws.
        asks.execute {
          val here = sims()
          main.post { if (here != watched && undo.isNotEmpty()) part("signal") { watchSignal() } }
        }
        if (!typeWatched) mobileType()
        if (now.device > -2) device()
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
    part("Bluetooth") { watchBluetooth() }
    read()
  }

  fun stop() {
    awake(false)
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

  // ---- Bluetooth ----

  /** Asks the phone, which may take a moment: not on the thread that draws. */
  private val asks = Executors.newSingleThreadExecutor()
  private val asking = Runnable { device() }
  private fun device() = asks.execute {
    val found = runCatching { Names.bluetooth(context, again = true) }.getOrNull()
    main.post { set(now.copy(device = if (found == null) -2 else found.battery ?: -1)) }
  }

  /** A device came or went. It tells its battery only a while after it has come. */
  private fun looks() {
    main.removeCallbacks(asking)
    for (after in longArrayOf(200, 1500, 5000, 15_000)) main.postDelayed(asking, after)
  }

  private fun watchBluetooth() {
    val filter = IntentFilter(BluetoothAdapter.ACTION_STATE_CHANGED)
    listOf(
      BluetoothDevice.ACTION_ACL_CONNECTED, BluetoothDevice.ACTION_ACL_DISCONNECTED, BluetoothDevice.ACTION_NAME_CHANGED,
      BluetoothA2dp.ACTION_CONNECTION_STATE_CHANGED, BluetoothHeadset.ACTION_CONNECTION_STATE_CHANGED,
      // Android tells this one without a name for it.
      "android.bluetooth.device.action.BATTERY_LEVEL_CHANGED",
    ).forEach(filter::addAction)
    val told = object : BroadcastReceiver() {
      override fun onReceive(c: Context?, intent: Intent?) = looks()
    }
    // Bluetooth is a part of the phone with a number of its own: only an open ear hears it. What is told only makes this one look.
    if (Build.VERSION.SDK_INT >= 33) context.registerReceiver(told, filter, Context.RECEIVER_EXPORTED) else context.registerReceiver(told, filter)
    undo.add { context.unregisterReceiver(told); main.removeCallbacks(asking) }
    // What plays the sound is told without a permission, and changes when another device takes it over.
    val sound = context.getSystemService(AudioManager::class.java)
    val heard = object : AudioDeviceCallback() {
      override fun onAudioDevicesAdded(added: Array<out AudioDeviceInfo>?) = looks()
      override fun onAudioDevicesRemoved(gone: Array<out AudioDeviceInfo>?) = looks()
    }
    sound?.registerAudioDeviceCallback(heard, main)
    undo.add { sound?.unregisterAudioDeviceCallback(heard) }
    looks()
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
    val percent = (level * 100 / scale).coerceIn(0, 100)
    // Full is not charging any more, though the charger is still in. Some phones go on saying at 100% that they charge.
    set(now.copy(battery = percent, charging = percent < 100 && intent.getIntExtra(BatteryManager.EXTRA_STATUS, 0) == BatteryManager.BATTERY_STATUS_CHARGING))
  }

  private var onMobile = false
  private var type = ""
    set(value) {
      field = value
      lastType = value
    }
  private var typeWatched = false

  private fun watchNetwork() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val connections = context.getSystemService(ConnectivityManager::class.java) ?: return
    val callback = object : ConnectivityManager.NetworkCallback() {
      override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) {
        if (network != on) moved(network)
        val wifi = caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
        onMobile = !wifi && caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)
        if (onMobile && !typeWatched) mobileType()
        set(now.copy(wifi = if (wifi) wifiLevel(caps) else 0, mobile = if (onMobile) type else "", loads = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)))
      }

      override fun onLinkPropertiesChanged(network: Network, link: LinkProperties) {
        if (network != on) moved(network)
        if (through == link.interfaceName) return
        through = link.interfaceName
        counted = null
      }

      override fun onLost(network: Network) {
        onMobile = false
        moved(null)
        set(now.copy(wifi = 0, mobile = "", speed = "", unit = "", loads = true))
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

  // ---- How fast the internet goes ----

  /** The network everything goes through, the way it takes in the phone, and what had gone through it when. */
  private var on: Network? = null
  private var through: String? = null
  private var counted: LongArray? = null
  private var awake = false

  private fun moved(to: Network?) {
    on = to
    through = null
    counted = null
  }

  /** Only while the bar is to be seen. */
  fun awake(yes: Boolean) {
    if (awake == yes) return
    awake = yes
    main.removeCallbacks(count)
    counted = null
    if (yes) main.post(count)
  }

  private val count = object : Runnable {
    override fun run() {
      if (!awake) return
      main.removeCallbacks(this)
      main.postDelayed(this, COUNT_MS)
      if (on == null) return
      val way = through
      // Android is asked for it, so not on the thread that draws.
      worker.execute {
        val here = runCatching { bytes(way) }.getOrNull()
        main.post { if (awake && way == through) counted(here) }
      }
    }
  }

  /** What came in and what went out so far, and when that was. */
  private fun bytes(way: String?): LongArray? {
    val own = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && way != null
    val into = if (own) TrafficStats.getRxBytes(way!!) else TrafficStats.getTotalRxBytes()
    val out = if (own) TrafficStats.getTxBytes(way!!) else TrafficStats.getTotalTxBytes()
    return if (into < 0 || out < 0) null else longArrayOf(into, out, SystemClock.elapsedRealtime())
  }

  private fun counted(here: LongArray?) {
    val before = counted
    counted = here
    if (on == null || here == null) return set(now.copy(speed = "", unit = ""))
    val time = if (before == null) 0 else here[2] - before[2]
    // The first count says nothing yet; "0" keeps its place.
    val most = if (before == null || time <= 0) 0L else maxOf(here[0] - before[0], here[1] - before[1], 0L)
    val (number, unit) = speedText(if (time > 0) most * 1000.0 / time else 0.0)
    set(now.copy(speed = number, unit = unit))
  }

  private val undoSignal = mutableListOf<() -> Unit>()
  /** The SIM of the mobile data, and the other one, as they are listened to. */
  private var watched = Sims(SubscriptionManager.INVALID_SUBSCRIPTION_ID, SubscriptionManager.INVALID_SUBSCRIPTION_ID)

  private data class Sims(val data: Int, val other: Int)

  private fun sims(): Sims {
    val none = SubscriptionManager.INVALID_SUBSCRIPTION_ID
    val data = dataSim()
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return Sims(data, none)
    val all = runCatching {
      val slots = context.getSystemService(TelephonyManager::class.java)?.let { if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) it.activeModemCount else 2 } ?: 0
      (0 until slots).map { slot ->
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) SubscriptionManager.getSubscriptionId(slot)
        else context.getSystemService(SubscriptionManager::class.java)?.getSubscriptionIds(slot)?.firstOrNull() ?: none
      }.filter { it != none && it >= 0 }.distinct()
    }.getOrDefault(emptyList())
    val main = if (data in all || all.isEmpty()) data else all[0]
    return Sims(main, all.firstOrNull { it != main } ?: none)
  }

  /** The SIM that carries the mobile data. */
  private fun dataSim() =
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) SubscriptionManager.INVALID_SUBSCRIPTION_ID else SubscriptionManager.getDefaultDataSubscriptionId()

  private fun phone(sim: Int = watched.data): TelephonyManager? {
    val any = context.getSystemService(TelephonyManager::class.java) ?: return null
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N || sim == SubscriptionManager.INVALID_SUBSCRIPTION_ID) return any
    return any.createForSubscriptionId(sim)
  }

  private fun watchSignal() {
    undoSignal.forEach { runCatching(it) }
    undoSignal.clear()
    typeWatched = false
    watched = sims()
    watchSecond()
    val phone = phone() ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) phone.signalStrength?.let { set(now.copy(signal = it.level.coerceIn(0, 4))) }
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return
    val bars = object : TelephonyCallback(), TelephonyCallback.SignalStrengthsListener {
      override fun onSignalStrengthsChanged(strength: SignalStrength) = set(now.copy(signal = strength.level.coerceIn(0, 4)))
    }
    phone.registerTelephonyCallback(context.mainExecutor, bars)
    undoSignal.add { phone.unregisterTelephonyCallback(bars) }
    // Since Android 12 it needs no permission; earlier the phone permission, which the Dialer asks for.
    runCatching {
      val kind = object : TelephonyCallback(), TelephonyCallback.DisplayInfoListener {
        override fun onDisplayInfoChanged(info: TelephonyDisplayInfo) {
          val fast = info.overrideNetworkType == TelephonyDisplayInfo.OVERRIDE_NETWORK_TYPE_NR_NSA ||
            info.overrideNetworkType == TelephonyDisplayInfo.OVERRIDE_NETWORK_TYPE_NR_ADVANCED
          type = if (fast) "5G" else name(info.networkType) ?: type
          set(now.copy(mobile = if (onMobile) type else ""))
        }
      }
      phone.registerTelephonyCallback(context.mainExecutor, kind)
      typeWatched = true
      undoSignal.add { phone.unregisterTelephonyCallback(kind) }
    }
  }

  /** The other SIM, for the dots under the bars. */
  private fun watchSecond() {
    if (watched.other == SubscriptionManager.INVALID_SUBSCRIPTION_ID) return set(now.copy(second = -1))
    val phone = phone(watched.other) ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) set(now.copy(second = phone.signalStrength?.level?.coerceIn(0, 4) ?: 0))
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return
    val bars = object : TelephonyCallback(), TelephonyCallback.SignalStrengthsListener {
      override fun onSignalStrengthsChanged(strength: SignalStrength) = set(now.copy(second = strength.level.coerceIn(0, 4)))
    }
    phone.registerTelephonyCallback(context.mainExecutor, bars)
    undoSignal.add { phone.unregisterTelephonyCallback(bars) }
  }

  /** Asked for once a minute where Android does not tell by itself. */
  @SuppressLint("MissingPermission")
  private fun mobileType() {
    type = runCatching { name(phone()?.dataNetworkType ?: 0) }.getOrDefault("") ?: type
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

  internal companion object {
    /** The kind of mobile network as it was last told, also while the phone is on Wi-Fi; empty when it is not known. */
    @Volatile
    var lastType = ""
      private set

    /** Null for a call over Wi-Fi, which says nothing about the mobile network: what was known of that stays. */
    fun name(type: Int) = when (type) {
      TelephonyManager.NETWORK_TYPE_IWLAN -> null
      TelephonyManager.NETWORK_TYPE_NR -> "5G"
      TelephonyManager.NETWORK_TYPE_LTE -> "4G"
      TelephonyManager.NETWORK_TYPE_UMTS, TelephonyManager.NETWORK_TYPE_HSDPA, TelephonyManager.NETWORK_TYPE_HSUPA,
      TelephonyManager.NETWORK_TYPE_HSPA, TelephonyManager.NETWORK_TYPE_HSPAP, TelephonyManager.NETWORK_TYPE_TD_SCDMA -> "3G"
      TelephonyManager.NETWORK_TYPE_GPRS, TelephonyManager.NETWORK_TYPE_EDGE, TelephonyManager.NETWORK_TYPE_GSM -> "2G"
      else -> ""
    }

    /** Android's own number for it, which it does not name for apps. */
    private const val HOTWORD = 1999
    private const val COUNT_MS = 2000L
    private val worker by lazy { Executors.newSingleThreadExecutor() }

    /** Bytes a second in as few letters as it takes: "0", "85", "640" KB/s, then "1.2", "12.4", "115" MB/s. */
    fun speedText(bytes: Double): Pair<String, String> {
      fun short(v: Double, whole: Double) = if (v < whole) String.format(Locale.US, "%.1f", v) else Math.round(v).toString()
      val k = bytes / 1024
      if (k < 0.5) return "0" to "KB/s"
      return if (k < 999.5) short(k, 9.95) to "KB/s" else short(k / 1024, 99.5) to "MB/s"
    }
  }
}

/** Whether the phone shares its internet just now; null where it does not say. Both are words Android leaves standing for whoever asks later. */
internal fun hotspotOn(context: Context): Boolean? = runCatching {
  val state = context.registerReceiver(null, IntentFilter(HOTSPOT_CHANGED))?.getIntExtra("wifi_state", -1) ?: -1
  // Being switched on, or on; the other three are off, on the way there, and refused.
  if (state >= 10) return state == 12 || state == 13
  val shared = context.registerReceiver(null, IntentFilter("android.net.conn.TETHER_STATE_CHANGED")) ?: return null
  shared.getStringArrayListExtra("tetherArray").orEmpty().any { Regex("^(wlan|ap|softap|swlan|wifi)").containsMatchIn(it) }
}.getOrNull()
internal const val HOTSPOT_CHANGED = "android.net.wifi.WIFI_AP_STATE_CHANGED"
