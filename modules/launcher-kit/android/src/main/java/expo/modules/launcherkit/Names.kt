package expo.modules.launcherkit

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothClass
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.pm.PackageManager
import android.location.LocationManager
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.wifi.WifiInfo
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.telephony.SubscriptionManager
import android.telephony.TelephonyManager
import androidx.annotation.RequiresApi

/**
 * What the phone is joined to, by name: the Wi-Fi network, the Bluetooth device and the mobile operator, for the buttons of
 * the Control Center. Read on the phone only, and written down nowhere.
 */
internal object Names {
  private const val AGAIN_MS = 5000L
  private const val LISTEN_MS = 3000L
  private const val DEVICES_MS = 2000L

  private fun granted(context: Context, permission: String) = context.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED

  // ---- Wi-Fi ----

  /** The Wi-Fi network the name belongs to: read once for each, for Android writes down every look as a use of the location. */
  private var joined: Network? = null
  private var name: String? = null
  private var askedAt = 0L
  private var listening = false

  /** Null while the phone is on no Wi-Fi, without the exact location allowed, or with Location switched off. */
  @SuppressLint("MissingPermission")
  @Suppress("DEPRECATION")
  @Synchronized
  fun wifi(context: Context): String? {
    val net = if (mayAsk(context)) wifiNetwork(context) else null
    if (net != joined) {
      joined = net
      name = null
      askedAt = 0
    }
    if (net == null || name != null) return name
    val now = SystemClock.elapsedRealtime()
    if (askedAt != 0L && now - askedAt < AGAIN_MS) return null
    askedAt = now
    name = plain(runCatching { context.applicationContext.getSystemService(WifiManager::class.java)?.connectionInfo?.ssid }.getOrNull())
    // Android 12 and later have a newer way; it answers a little later, for the next look.
    if (name == null && Build.VERSION.SDK_INT >= 31) listen(context, net)
    return name
  }

  private fun mayAsk(context: Context) = granted(context, Manifest.permission.ACCESS_FINE_LOCATION) &&
    (Build.VERSION.SDK_INT < 28 || runCatching { context.getSystemService(LocationManager::class.java).isLocationEnabled }.getOrDefault(true))

  @Suppress("DEPRECATION")
  private fun wifiNetwork(context: Context): Network? = runCatching {
    val connections = context.getSystemService(ConnectivityManager::class.java)
    connections.allNetworks.firstOrNull { net ->
      val caps = connections.getNetworkCapabilities(net)
      // A VPN over Wi-Fi calls itself Wi-Fi too.
      caps != null && caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) && !caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)
    }
  }.getOrNull()

  @RequiresApi(31)
  private fun listen(context: Context, net: Network) {
    if (listening) return
    val connections = context.applicationContext.getSystemService(ConnectivityManager::class.java) ?: return
    val callback = object : ConnectivityManager.NetworkCallback(ConnectivityManager.NetworkCallback.FLAG_INCLUDE_LOCATION_INFO) {
      override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) {
        if (network != net) return
        val found = plain((caps.transportInfo as? WifiInfo)?.ssid) ?: return
        synchronized(Names) { if (joined == net) name = found }
      }
    }
    val request = NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_WIFI).build()
    listening = runCatching { connections.registerNetworkCallback(request, callback) }.isSuccess
    if (!listening) return
    Handler(Looper.getMainLooper()).postDelayed({
      runCatching { connections.unregisterNetworkCallback(callback) }
      synchronized(Names) { listening = false }
    }, LISTEN_MS)
  }

  /** Android puts a name in quotation marks; without them it is a word of its own for "unknown", or numbers. */
  fun plain(ssid: String?): String? {
    if (ssid == null || ssid.length < 3 || !ssid.startsWith('"') || !ssid.endsWith('"')) return null
    return ssid.substring(1, ssid.length - 1).trim().takeIf { it.isNotEmpty() }
  }

  // ---- Bluetooth ----

  /** `battery`: in percent, or null where the device does not tell. */
  data class Device(val name: String, val battery: Int?)

  private var device: Device? = null
  private var devicesAt = 0L

  /** The connected device: the one the sound goes to before a watch or a car's other half. Null when there is none. */
  @Synchronized
  fun bluetooth(context: Context, again: Boolean = false): Device? {
    val now = SystemClock.elapsedRealtime()
    if (!again && devicesAt != 0L && now - devicesAt < DEVICES_MS) return device
    devicesAt = now
    device = runCatching { connected(context) }.getOrNull()
    return device
  }

  @SuppressLint("MissingPermission")
  private fun connected(context: Context): Device? {
    val adapter = context.getSystemService(BluetoothManager::class.java)?.adapter ?: return null
    if (!adapter.isEnabled) return null
    val sounding = sounding(context)
    val allowed = Build.VERSION.SDK_INT < 31 || granted(context, Manifest.permission.BLUETOOTH_CONNECT)
    // Without "Nearby devices" allowed, or on a phone that hides who is connected: what plays the sound still has its name.
    val unknown = sounding?.let { Device(it, null) }
    if (!allowed) return unknown
    val there = runCatching { adapter.bondedDevices.orEmpty().filter(::isConnected) }.getOrDefault(emptyList())
    val chosen = there.firstOrNull { sounding != null && it.name == sounding }
      ?: there.firstOrNull { it.bluetoothClass?.majorDeviceClass == BluetoothClass.Device.Major.AUDIO_VIDEO }
      ?: there.firstOrNull()
      ?: return unknown
    // The name the person gave it, if any.
    val name = (if (Build.VERSION.SDK_INT >= 30) chosen.alias else null) ?: chosen.name
    return name?.trim()?.takeIf { it.isNotEmpty() }?.let { Device(it, battery(chosen)) } ?: unknown
  }

  // Android keeps these two for itself; read where they are there.
  private fun isConnected(device: BluetoothDevice) =
    runCatching { BluetoothDevice::class.java.getMethod("isConnected").invoke(device) as? Boolean }.getOrNull() == true

  private fun battery(device: BluetoothDevice) =
    runCatching { BluetoothDevice::class.java.getMethod("getBatteryLevel").invoke(device) as? Int }.getOrNull()?.takeIf { it in 0..100 }

  /** The Bluetooth device among those that play the sound; it needs no permission. */
  private fun sounding(context: Context): String? = runCatching {
    context.getSystemService(AudioManager::class.java).getDevices(AudioManager.GET_DEVICES_OUTPUTS).firstOrNull {
      it.type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP || it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
        Build.VERSION.SDK_INT >= 28 && it.type == AudioDeviceInfo.TYPE_HEARING_AID ||
        Build.VERSION.SDK_INT >= 31 && (it.type == AudioDeviceInfo.TYPE_BLE_HEADSET || it.type == AudioDeviceInfo.TYPE_BLE_SPEAKER)
      // Android says the phone's own model where it has no name for it.
    }?.productName?.toString()?.trim()?.takeIf { it.isNotEmpty() && it != Build.MODEL }
  }.getOrNull()

  // ---- Mobile data ----

  /** Of the SIM that carries the mobile data. */
  private fun dataSim(context: Context): TelephonyManager? {
    val any = context.getSystemService(TelephonyManager::class.java) ?: return null
    val sim = SubscriptionManager.getDefaultDataSubscriptionId()
    return if (sim == SubscriptionManager.INVALID_SUBSCRIPTION_ID) any else any.createForSubscriptionId(sim)
  }

  fun operator(context: Context): String? = runCatching { dataSim(context)?.networkOperatorName?.trim()?.takeIf { it.isNotEmpty() } }.getOrNull()

  /** "5G", "4G"...: what the status bar was told, or else asked for here. Null where the phone does not say. */
  @SuppressLint("MissingPermission")
  fun mobileType(context: Context): String? =
    StatusReadings.lastType.ifEmpty { runCatching { StatusReadings.name(dataSim(context)?.dataNetworkType ?: 0) }.getOrNull().orEmpty() }.ifEmpty { null }
}
