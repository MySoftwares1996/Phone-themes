package expo.modules.launcherkit

import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.usage.NetworkStatsManager
import android.content.BroadcastReceiver
import android.content.ContentUris
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.database.ContentObserver
import android.net.ConnectivityManager
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.StatFs
import android.os.SystemClock
import android.provider.AlarmClock
import android.provider.CalendarContract
import android.provider.CallLog
import android.provider.Settings
import android.telecom.TelecomManager
import android.text.format.DateFormat
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.Calendar
import java.util.Locale
import java.util.concurrent.Executors

/**
 * What stands in the free room of the status bar, by itself ("Automatic"): the phone's readings for [RoomRules]. Everything is
 * read on the phone, only while the screen is on, only for what the person has left on, and never on the thread that draws.
 * The weather alone comes from the internet, as the widget's does, and only where the location is allowed.
 */
internal class BarRoom(private val context: Context, private val changed: (List<Useful>) -> Unit) {
  private val main = Handler(Looper.getMainLooper())
  private val worker = Executors.newSingleThreadExecutor()
  private val prefs = context.getSharedPreferences("launcher_kit", Context.MODE_PRIVATE)
  private val undo = ArrayList<() -> Unit>()
  private var on = false
  private var awake = true
  private var facts = Facts()
  private var phone = StatusNow()
  private var eventId = 0L
  private var eventEnd = 0L
  private val guess = ChargeGuess()

  /** What there is to show, the most important first. */
  var list: List<Useful> = emptyList()
    private set

  /** The person's own choices: whether there is to be anything at all, and what not. */
  var look = BarLook()
    set(value) {
      val anew = field.room != value.room || field.leaves != value.leaves
      field = value
      if (!on || !anew) return
      last.clear()
      read()
      tell()
    }

  private fun wants(kind: String) = look.room && kind !in look.leaves

  private fun know(next: Facts) {
    if (next == facts) return
    facts = next
    tell()
  }

  private fun tell() {
    val next = if (!on || !look.room) emptyList() else RoomRules.list(facts, look.leaves, System.currentTimeMillis(), DateFormat.is24HourFormat(context))
    if (next == list) return
    list = next
    changed(next)
  }

  private val news = object : BroadcastReceiver() {
    override fun onReceive(c: Context?, intent: Intent?) {
      when (intent?.action) {
        AlarmManager.ACTION_NEXT_ALARM_CLOCK_CHANGED -> last.remove("alarm")
        Intent.ACTION_TIME_TICK -> {}
        // Another time, another day.
        else -> last.clear()
      }
      read()
      tell()
    }
  }

  fun start() {
    stop()
    on = true
    part("clock") {
      val filter = IntentFilter(Intent.ACTION_TIME_TICK)
      listOf(Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED, AlarmManager.ACTION_NEXT_ALARM_CLOCK_CHANGED).forEach(filter::addAction)
      context.registerReceiver(news, filter)
      undo.add { context.unregisterReceiver(news) }
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) part("heat") {
      val power = context.getSystemService(PowerManager::class.java)
      val told = PowerManager.OnThermalStatusChangedListener { status ->
        thermal = status >= PowerManager.THERMAL_STATUS_SEVERE
        heat()
      }
      power.addThermalStatusListener(context.mainExecutor, told)
      undo.add { power.removeThermalStatusListener(told) }
    }
    part("calls") {
      val calls = object : ContentObserver(main) {
        override fun onChange(self: Boolean) {
          last.remove("missed")
          // The list is written in several goes.
          main.removeCallbacks(reading)
          main.postDelayed(reading, 900)
        }
      }
      context.contentResolver.registerContentObserver(CallLog.Calls.CONTENT_URI, true, calls)
      undo.add { context.contentResolver.unregisterContentObserver(calls) }
    }
    read()
  }

  fun stop() {
    on = false
    main.removeCallbacksAndMessages(null)
    undo.forEach { runCatching(it) }
    undo.clear()
    last.clear()
    facts = Facts()
    phone = StatusNow()
    waitsOffline = false
    tell()
  }

  private fun part(name: String, start: () -> Unit) {
    runCatching(start).onFailure { Log.w(TAG, "Bar's room: no $name (${it.javaClass.simpleName})") }
  }

  fun awake(yes: Boolean) {
    if (awake == yes) return
    awake = yes
    if (!yes || !on) return
    read()
    tell()
  }

  // ---- What the bar's own readings tell ----

  private var waitsOffline = false
  private val isOffline = Runnable {
    waitsOffline = false
    know(facts.copy(offline = phone.wifi > 0 && !phone.loads))
  }

  /** Called for every change, also the speed's: only what counts here is looked at. */
  fun told(now: StatusNow) {
    if (!on) return
    val before = phone
    phone = now
    if (now.battery != before.battery || now.charging != before.charging) {
      guess.see(now.battery, now.charging, SystemClock.elapsedRealtime())
      last.remove("charge")
      if (!now.charging) know(facts.copy(charge = 0))
      read()
    }
    if (now.device != before.device) know(facts.copy(device = now.device))
    val bad = now.wifi > 0 && !now.loads
    if (!bad) {
      main.removeCallbacks(isOffline)
      waitsOffline = false
      if (facts.offline) know(facts.copy(offline = false))
    } else if (!facts.offline && !waitsOffline) {
      // Just joined, Android needs a while to try it.
      waitsOffline = true
      main.postDelayed(isOffline, OFFLINE_MS)
    }
    val mobile = now.wifi == 0 && now.mobile.isNotEmpty()
    if (mobile != (before.wifi == 0 && before.mobile.isNotEmpty())) {
      last.remove("data")
      if (!mobile) know(facts.copy(used = -1)) else read()
    }
    if (now.loads && !before.loads) read()
  }

  // ---- What is looked up ----

  /** When each was read last. */
  private val last = HashMap<String, Long>()
  private val reading = Runnable { read() }

  /** [what] on the worker where it is wanted and at least [every] old, and its answer into the facts on the main thread. */
  private fun look(kind: String, every: Long, what: () -> (Facts) -> Facts) {
    val now = SystemClock.elapsedRealtime()
    if (last[kind].let { it != null && now - it < every }) return
    last[kind] = now
    worker.execute {
      val said = runCatching(what).onFailure { Log.w(TAG, "Bar's room: $kind not read (${it.javaClass.simpleName})") }.getOrNull() ?: return@execute
      main.post { if (on) know(said(facts)) }
    }
  }

  private fun read() {
    if (!on || !awake || !look.room) return
    if (wants("hot")) heat()
    if (wants("missed")) look("missed", 5 * MINUTE) { missed().let { n -> { f -> f.copy(missed = n) } } }
    if (wants("event")) look("event", 5 * MINUTE) {
      val next = HomeData.soon(context, System.currentTimeMillis(), RoomRules.EVENT_MS + 6 * MINUTE)
      val at = next?.get(1) ?: 0L
      main.post { eventId = next?.get(0) ?: 0; eventEnd = next?.get(2) ?: 0 };
      { f -> f.copy(event = at) }
    }
    if (wants("charge") && phone.charging) look("charge", MINUTE - 5000) { charge().let { n -> { f -> f.copy(charge = if (phone.charging) n else 0) } } }
    if (wants("alarm")) look("alarm", MINUTE - 5000) {
      val next = context.getSystemService(AlarmManager::class.java)?.nextAlarmClock
      val at = next?.triggerTime ?: 0
      val icon = iconOf(next?.showIntent?.creatorPackage);
      { f -> f.copy(alarm = at, alarmIcon = icon) }
    }
    if (wants("storage")) look("storage", 15 * MINUTE) {
      val free = StatFs(Environment.getDataDirectory().path).availableBytes;
      { f -> f.copy(free = free) }
    }
    if (wants("data") && phone.wifi == 0 && phone.mobile.isNotEmpty()) look("data", 3 * MINUTE) { used().let { n -> { f -> f.copy(used = if (phone.wifi == 0) n else -1) } } }
    if (wants("steps")) look("steps", MINUTE - 5000) { Steps.today(context).let { n -> { f -> f.copy(steps = n) } } }
    if (wants("weather") || wants("rain")) {
      look("weather", 5 * MINUTE) { sky().let { s -> { f -> f.copy(sky = s) } } }
      val online = phone.loads && (phone.wifi > 0 || phone.mobile.isNotEmpty())
      if (online && !fetching) fetch()
    }
  }

  // The icon of the app whose alarm is next: one and the same for as long as it is that app's. Only the worker asks.
  private var iconApp: String? = null
  private var iconNow: Pic? = null
  private fun iconOf(app: String?): Pic? {
    if (app != iconApp || iconNow == null) {
      iconApp = app
      iconNow = app?.let { AppIcons.of(context, it, 96) }?.let(::Pic)
    }
    return iconNow
  }

  // Heat: Android's own word for it, or a battery as hot as that.
  private var thermal = false
  private var burning = false
  private fun heat() {
    val tenths = runCatching { context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) }.getOrNull() ?: 0
    burning = tenths >= if (burning) 420 else 450
    know(facts.copy(hot = thermal || burning))
  }

  private fun charge(): Int {
    val ms = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) context.getSystemService(BatteryManager::class.java)?.computeChargeTimeRemaining() ?: -1L else -1L
    return if (ms > 0) (ms / 60_000).toInt().coerceIn(1, 600) else guess.minutes()
  }

  /** Needs the usage access that recent apps have already. */
  @Suppress("DEPRECATION")
  private fun used(): Long {
    val day = Calendar.getInstance().apply {
      set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
    }.timeInMillis
    val sum = context.getSystemService(NetworkStatsManager::class.java)?.querySummaryForDevice(ConnectivityManager.TYPE_MOBILE, null, day, System.currentTimeMillis()) ?: return -1
    return sum.rxBytes + sum.txBytes
  }

  // ---- Missed calls ----

  private fun missed(): Int {
    if (context.checkSelfPermission(android.Manifest.permission.READ_CALL_LOG) != android.content.pm.PackageManager.PERMISSION_GRANTED) return 0
    val now = System.currentTimeMillis()
    val calls = ArrayList<RoomRules.Called>()
    context.contentResolver.query(
      CallLog.Calls.CONTENT_URI, arrayOf(CallLog.Calls.NUMBER, CallLog.Calls.TYPE, CallLog.Calls.DATE, CallLog.Calls.NEW),
      "${CallLog.Calls.DATE} > ?", arrayOf((now - DAY).toString()), "${CallLog.Calls.DATE} DESC",
    )?.use { c -> while (c.moveToNext() && calls.size < 200) calls += RoomRules.Called(c.getString(0).orEmpty(), c.getInt(1), c.getLong(2), c.getInt(3) != 0) }
    return RoomRules.missed(calls, prefs.getLong(SEEN, 0))
  }

  /** The person looked at them: the phone app is open, or their notification was put away. */
  fun missedSeen() {
    if (!on) return
    prefs.edit().putLong(SEEN, System.currentTimeMillis()).apply()
    know(facts.copy(missed = 0))
  }

  /** Another app has come to the front. */
  fun front(app: String) {
    if (facts.missed > 0 && (app == RecentsOverride.DIALER || app == dialer())) missedSeen()
  }

  private fun dialer() = runCatching { context.getSystemService(TelecomManager::class.java)?.defaultDialerPackage }.getOrNull()

  // ---- Weather ----

  private fun newest() = listOf("c", "f").mapNotNull { unit -> prefs.getString("setting:weatherCache:$unit", null)?.let { unit to it } }
    .maxByOrNull { (_, text) -> runCatching { JSONObject(text).getLong("at") }.getOrDefault(0L) }

  private fun sky() = RoomRules.sky(newest()?.second, System.currentTimeMillis())

  private var fetching = false
  private var fetchedAt = -FETCH_MS

  /** As the widget does (useWidgetData.ts), into the same place, so that neither asks what the other has just read. */
  private fun fetch() {
    val since = SystemClock.elapsedRealtime()
    if (since - fetchedAt < FETCH_MS) return
    fetching = true
    fetchedAt = since
    net.execute {
      val got = runCatching { fetched() }.onFailure { Log.w(TAG, "Bar's room: no weather (${it.javaClass.simpleName})") }.getOrDefault(false)
      main.post {
        fetching = false
        if (!got || !on) return@post
        last.remove("weather")
        read()
      }
    }
  }

  private fun fetched(): Boolean {
    val now = System.currentTimeMillis()
    val had = newest()
    if (had != null && now - JSONObject(had.second).getLong("at") in 0..WEATHER_MS) return false
    val place = place(now) ?: return false
    val unit = had?.first ?: if (Locale.getDefault().country in FAHRENHEIT) "f" else "c"
    val url = "https://api.open-meteo.com/v1/forecast" + String.format(Locale.US, "?latitude=%.3f&longitude=%.3f", place.getDouble("latitude"), place.getDouble("longitude")) +
      "&current=temperature_2m,weather_code,is_day&hourly=temperature_2m,weather_code,is_day" +
      "&daily=temperature_2m_max,temperature_2m_min&forecast_days=2&timezone=auto&temperature_unit=${if (unit == "f") "fahrenheit" else "celsius"}"
    val line = URL(url).openConnection() as HttpURLConnection
    val text = try {
      line.connectTimeout = 10_000
      line.readTimeout = 10_000
      if (line.responseCode != 200) return false
      line.inputStream.bufferedReader().use { it.readText() }
    } finally {
      line.disconnect()
    }
    prefs.edit().putString("setting:weatherCache:$unit", kept(JSONObject(text), place.optString("place").takeIf { it.isNotEmpty() && it != "null" }, now)).apply()
    return true
  }

  /** Where the weather is read for: looked at again only every few hours, for Android shows a blue dot each time. */
  private fun place(now: Long): JSONObject? {
    val kept = runCatching { JSONObject(prefs.getString("setting:weatherPlace", null).orEmpty()) }.getOrNull()
    if (kept != null && Math.abs(now - kept.optLong("at")) < PLACE_MS) return kept
    val found = HomeData.location(context) ?: return kept
    return JSONObject(found).put("at", now).also { prefs.edit().putString("setting:weatherPlace", it.toString()).apply() }
  }

  // ---- A tap on it ----

  /** The page or app for [kind] opens. */
  fun open(kind: String) {
    val tries = ArrayList<Intent>()
    fun page(action: String) = tries.add(Intent(action))
    when (kind) {
      "hot", "charge" -> page(Intent.ACTION_POWER_USAGE_SUMMARY)
      "offline" -> page(Settings.ACTION_WIFI_SETTINGS)
      "buds" -> page(Settings.ACTION_BLUETOOTH_SETTINGS)
      "storage" -> page(Settings.ACTION_INTERNAL_STORAGE_SETTINGS)
      "data" -> if (Build.VERSION.SDK_INT >= 28) page(Settings.ACTION_DATA_USAGE_SETTINGS)
      "missed" -> {
        val app = dialer()
        // 1: its Recents tab (DialerActivity.TAB_RECENTS).
        val own = OwnApps.page(context, RecentsOverride.DIALER)?.let { Intent().setComponent(it).putExtra("tab", 1).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP) }
        if (app == null || app == context.packageName) own?.let(tries::add)
        else {
          tries.add(Intent(Intent.ACTION_VIEW).setType(CallLog.Calls.CONTENT_TYPE).setPackage(app))
          context.packageManager.getLaunchIntentForPackage(app)?.let(tries::add)
        }
        missedSeen()
      }
      "event" -> {
        tries.add(
          Intent(Intent.ACTION_VIEW, ContentUris.withAppendedId(CalendarContract.Events.CONTENT_URI, eventId))
            .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, facts.event).putExtra(CalendarContract.EXTRA_EVENT_END_TIME, eventEnd),
        )
        tries.add(Intent(Intent.ACTION_VIEW, ContentUris.withAppendedId(CalendarContract.CONTENT_URI.buildUpon().appendPath("time").build(), facts.event)))
      }
      "alarm" -> {
        val show = runCatching { context.getSystemService(AlarmManager::class.java)?.nextAlarmClock?.showIntent }.getOrNull()
        if (show != null && runCatching { if (Build.VERSION.SDK_INT >= 34) show.send(context, 0, null, null, null, null, mayOpenScreen()) else show.send() }.isSuccess) return
        page(AlarmClock.ACTION_SHOW_ALARMS)
      }
      "weather", "rain" -> {
        if (Build.VERSION.SDK_INT >= 33) tries.add(Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_WEATHER))
        WEATHER_APPS.mapNotNullTo(tries) { context.packageManager.getLaunchIntentForPackage(it) }
        tries.add(Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com/search?q=weather")))
      }
      "steps" -> {
        STEP_APPS.mapNotNullTo(tries) { context.packageManager.getLaunchIntentForPackage(it) }
        tries.add(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME))
      }
    }
    page(Settings.ACTION_SETTINGS)
    for (intent in tries) if (runCatching { context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess) return
  }

  internal companion object {
    private const val TAG = "PhoneThemes"
    private const val SEEN = "barMissedSeen"
    private const val MINUTE = 60_000L
    private const val DAY = 24 * 3600_000L
    private const val OFFLINE_MS = 10_000L
    private const val FETCH_MS = 10 * MINUTE
    private const val WEATHER_MS = 30 * MINUTE
    private const val PLACE_MS = 3 * 3600_000L
    private val FAHRENHEIT = setOf("US", "LR", "MM", "BS", "BZ", "KY", "PW")
    /** For its own: a slow connection must not hold up what is read on the phone. */
    private val net by lazy { Executors.newSingleThreadExecutor() }
    /** Where Android cannot tell which app is the one for the weather. */
    private val WEATHER_APPS = listOf(
      "com.coloros.weather2", "com.coloros.weather", "net.oneplus.weather", "com.oneplus.weather", "com.miui.weather2", "com.sec.android.daemonapp", "com.google.android.apps.weather", "com.vivo.weather",
    )
    private val STEP_APPS = listOf("com.google.android.apps.fitness", "com.heytap.health.international", "com.heytap.health", "com.sec.android.app.shealth", "com.mi.health")

    /** Open-Meteo's answer the way useWidgetData.ts keeps it. */
    @SuppressLint("NewApi")
    fun kept(json: JSONObject, place: String?, now: Long): String {
      val current = json.getJSONObject("current")
      val daily = json.getJSONObject("daily")
      val hourly = json.getJSONObject("hourly")
      fun JSONArray.whole(i: Int) = Math.round(getDouble(i)).toInt()
      val times = hourly.getJSONArray("time")
      val hour = current.getString("time").take(13)
      val start = (0 until times.length()).firstOrNull { times.getString(it).take(13) == hour }
      val hours = JSONArray()
      if (start != null) for (i in start until minOf(start + 5, times.length())) {
        hours.put(
          JSONObject().put("hour", times.getString(i).substring(11, 13).toInt()).put("temp", hourly.getJSONArray("temperature_2m").whole(i))
            .put("code", hourly.getJSONArray("weather_code").getInt(i)).put("day", hourly.getJSONArray("is_day").optInt(i, 1) != 0),
        )
      }
      val high = daily.getJSONArray("temperature_2m_max")
      val o = JSONObject().put("place", place ?: JSONObject.NULL).put("temp", Math.round(current.getDouble("temperature_2m")).toInt()).put("code", current.getInt("weather_code"))
        .put("high", high.whole(0)).put("low", daily.getJSONArray("temperature_2m_min").whole(0)).put("at", now).put("day", current.optInt("is_day", 1) != 0).put("hours", hours)
      if (high.length() > 1 && !high.isNull(1)) o.put("tomorrow", high.whole(1))
      return o.toString()
    }
  }
}
