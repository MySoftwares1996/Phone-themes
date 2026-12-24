package com.mysoftwares.controlcenter.ui

import android.os.Build
import android.text.format.DateFormat
import android.text.format.Formatter
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLocale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.mysoftwares.controlcenter.R
import com.mysoftwares.controlcenter.core.BatteryHealth
import com.mysoftwares.controlcenter.core.Connection
import com.mysoftwares.controlcenter.core.DeviceState
import com.mysoftwares.controlcenter.core.usedFraction
import com.mysoftwares.controlcenter.data.NotificationItem
import com.mysoftwares.controlcenter.data.Reminder
import com.mysoftwares.controlcenter.data.Section
import com.mysoftwares.controlcenter.data.Settings
import com.mysoftwares.controlcenter.domain.stats
import java.util.Date
import kotlinx.coroutines.delay

@Composable
fun HomeScreen(
    state: DeviceState,
    actions: Actions,
    modifier: Modifier = Modifier,
    settings: Settings = Settings(),
    notes: List<NotificationItem> = emptyList(),
    reminders: List<Reminder> = emptyList(),
    onTab: (Tab) -> Unit = {},
) {
    Column(
        modifier.verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Clock()
        settings.sections.filterNot { it in settings.hiddenSections }.forEach { section ->
            when (section) {
                Section.BATTERY -> BatteryPanel(state)
                Section.CONNECTIONS -> ConnectionsPanel(state)
                Section.STORAGE -> StoragePanel(state)
                Section.QUICK -> {
                    val tiles = switchTiles(state, actions, settings.hiddenQuick)
                    if (tiles.isNotEmpty()) {
                        Heading(stringResource(R.string.quick_controls))
                        TileGrid(tiles)
                    }
                }
                Section.NOTIFICATIONS -> NotificationsPanel(notes, settings.showText) { onTab(Tab.NOTIFICATIONS) }
                Section.REMINDERS -> RemindersPanel(reminders) { onTab(Tab.REMINDERS) }
                Section.DEVICE -> {
                    Heading(stringResource(R.string.device))
                    Panel {
                        val locale = LocalLocale.current.platformLocale
                        Text("${Build.MANUFACTURER.replaceFirstChar { it.titlecase(locale) }} ${Build.MODEL}")
                        Secondary(stringResource(R.string.device_android, Build.VERSION.RELEASE))
                    }
                }
            }
        }
    }
}

@Composable
private fun NotificationsPanel(items: List<NotificationItem>, showText: Boolean, onOpen: () -> Unit) {
    val counts = stats(items, System.currentTimeMillis())
    // Important unread ones first, then whatever is newest.
    val recent = items.filterNot { it.archived }
        .sortedWith(compareByDescending<NotificationItem> { it.important && !it.viewed }.thenByDescending { it.postedAt })
        .take(3)
    Heading(stringResource(R.string.tab_notifications))
    Panel(Modifier.clickable(onClick = onOpen)) {
        Secondary(stringResource(R.string.note_stats, counts.today, counts.unread, counts.important))
        if (recent.isEmpty()) Text(stringResource(R.string.notes_empty))
        recent.forEach {
            Column {
                Text(it.title.ifBlank { it.appName }, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Secondary(if (showText) "${it.appName} · ${it.text}" else it.appName, maxLines = 1)
            }
        }
    }
}

@Composable
private fun RemindersPanel(items: List<Reminder>, onOpen: () -> Unit) {
    val next = items.filterNot { it.done }.take(3)
    Heading(stringResource(R.string.tab_reminders))
    Panel(Modifier.clickable(onClick = onOpen)) {
        if (next.isEmpty()) Text(stringResource(R.string.reminders_empty))
        next.forEach {
            Column {
                Text(it.title, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Secondary(whenText(it.dueAt ?: it.startAt))
            }
        }
    }
}

@Composable
private fun Clock() {
    val context = LocalContext.current
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) {
        while (true) {
            now = System.currentTimeMillis()
            delay(60_000 - now % 60_000)
        }
    }
    val locale = LocalLocale.current.platformLocale
    val pattern = remember(locale) { DateFormat.getBestDateTimePattern(locale, "EEEEdMMMM") }
    Column(Modifier.padding(start = 4.dp, top = 8.dp, bottom = 4.dp)) {
        Text(DateFormat.getTimeFormat(context).format(Date(now)), style = MaterialTheme.typography.displayMedium, fontWeight = FontWeight.Light)
        Secondary(DateFormat.format(pattern, now).toString())
    }
}

@Composable
private fun BatteryPanel(state: DeviceState) {
    val battery = state.battery
    val percent = battery.percent
    val locale = LocalLocale.current.platformLocale
    Panel {
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            Text(stringResource(R.string.battery), style = MaterialTheme.typography.titleSmall)
            Text(
                percent?.let { stringResource(R.string.percent, it) } ?: stringResource(R.string.unavailable),
                style = MaterialTheme.typography.headlineSmall,
            )
        }
        if (percent != null) LinearProgressIndicator(progress = { percent / 100f }, Modifier.fillMaxWidth())
        val health = stringResource(
            when (battery.health) {
                BatteryHealth.GOOD -> R.string.health_good
                BatteryHealth.OVERHEAT -> R.string.health_overheat
                BatteryHealth.COLD -> R.string.health_cold
                BatteryHealth.DEAD -> R.string.health_dead
                BatteryHealth.FAULT -> R.string.health_fault
                BatteryHealth.UNKNOWN -> R.string.health_unknown
            },
        )
        val parts = listOfNotNull(
            stringResource(if (battery.charging) R.string.charging else R.string.not_charging),
            stringResource(R.string.health, health),
            battery.temperatureC?.let { stringResource(R.string.temperature, String.format(locale, "%.1f", it)) },
        )
        Secondary(parts.joinToString(" · "))
    }
}

@Composable
private fun ConnectionsPanel(state: DeviceState) {
    Panel {
        Text(stringResource(R.string.internet), style = MaterialTheme.typography.titleSmall)
        Secondary(
            stringResource(
                when {
                    state.connection == Connection.NONE -> R.string.internet_none
                    !state.internetWorks -> R.string.internet_no_access
                    state.connection == Connection.WIFI -> R.string.internet_wifi
                    state.connection == Connection.MOBILE -> R.string.internet_mobile
                    state.connection == Connection.WIRED -> R.string.internet_wired
                    else -> R.string.internet_other
                },
            ),
        )
        ConnectionRow(R.string.wifi, state.wifiOn)
        ConnectionRow(R.string.bluetooth, state.bluetoothOn)
        ConnectionRow(R.string.mobile_data, state.mobileDataOn)
    }
}

@Composable
private fun ConnectionRow(name: Int, on: Boolean?) {
    Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
        Text(stringResource(name))
        Secondary(
            stringResource(
                when (on) {
                    true -> R.string.on
                    false -> R.string.off
                    null -> R.string.unavailable
                },
            ),
        )
    }
}

@Composable
private fun StoragePanel(state: DeviceState) {
    val context = LocalContext.current
    Panel {
        Text(stringResource(R.string.storage), style = MaterialTheme.typography.titleSmall)
        if (state.storageTotalBytes > 0) {
            LinearProgressIndicator(
                progress = { usedFraction(state.storageFreeBytes, state.storageTotalBytes) },
                Modifier.fillMaxWidth(),
            )
            Secondary(
                stringResource(
                    R.string.storage_free,
                    Formatter.formatShortFileSize(context, state.storageFreeBytes),
                    Formatter.formatShortFileSize(context, state.storageTotalBytes),
                ),
            )
        } else {
            Secondary(stringResource(R.string.unavailable))
        }
    }
}
