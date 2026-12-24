package com.mysoftwares.controlcenter.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.KeyboardArrowDown
import androidx.compose.material.icons.outlined.KeyboardArrowUp
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.mysoftwares.controlcenter.R
import com.mysoftwares.controlcenter.core.Access
import com.mysoftwares.controlcenter.core.DeviceState
import com.mysoftwares.controlcenter.data.Accent
import com.mysoftwares.controlcenter.data.Priority
import com.mysoftwares.controlcenter.data.Quick
import com.mysoftwares.controlcenter.data.RETENTION_CHOICES
import com.mysoftwares.controlcenter.data.Section
import com.mysoftwares.controlcenter.data.Settings
import com.mysoftwares.controlcenter.data.ThemeChoice

@Composable
fun SettingsScreen(
    state: DeviceState,
    settings: Settings,
    change: ((Settings) -> Settings) -> Unit,
    actions: Actions,
    /** Apps seen in history, as package to name. */
    apps: List<Pair<String, String>>,
    notificationAccess: Boolean,
    onNotificationAccess: () -> Unit,
    onSounds: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    Column(
        modifier.verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Appearance(settings, change)
        HomeLayout(settings, change)
        NotificationSettings(settings, change, apps)
        Heading(stringResource(R.string.sounds))
        Panel {
            Secondary(stringResource(R.string.sounds_note))
            Priority.entries.reversed().forEach { p ->
                TextButton({ onSounds("reminders_${p.name.lowercase()}") }) { Text(stringResource(R.string.sounds_reminder, label(p))) }
            }
            TextButton({ onSounds("alerts") }) { Text(stringResource(R.string.channel_alerts)) }
        }
        Heading(stringResource(R.string.access))
        Panel {
            AccessRow(R.string.access_write, R.string.access_write_why, state.canWriteSettings) { actions.askFor(Access.WRITE_SETTINGS) }
            AccessRow(R.string.access_policy, R.string.access_policy_why, state.canChangeDnd) { actions.askFor(Access.DND) }
            AccessRow(R.string.access_notifications, R.string.access_notifications_why, notificationAccess, onNotificationAccess)
        }
        Heading(stringResource(R.string.privacy))
        Panel { Text(stringResource(R.string.privacy_body)) }
        TextButton({
            // Looks only: history, rules and reminders are left alone.
            change {
                Settings(record = it.record, showText = it.showText, retentionDays = it.retentionDays, excluded = it.excluded)
            }
        }) { Text(stringResource(R.string.reset_look)) }
        val version = remember { context.packageManager.getPackageInfo(context.packageName, 0).versionName.orEmpty() }
        Secondary(stringResource(R.string.version, version), Modifier.padding(start = 4.dp))
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Appearance(settings: Settings, change: ((Settings) -> Settings) -> Unit) {
    Heading(stringResource(R.string.theme))
    Panel {
        Choices(ThemeChoice.entries, settings.theme, {
            stringResource(
                when (it) {
                    ThemeChoice.SYSTEM -> R.string.theme_system
                    ThemeChoice.LIGHT -> R.string.theme_light
                    ThemeChoice.DARK -> R.string.theme_dark
                },
            )
        }) { picked -> change { it.copy(theme = picked) } }
        Text(stringResource(R.string.accent), style = MaterialTheme.typography.titleSmall)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Accent.entries.forEach { accent ->
                FilterChip(
                    selected = accent == settings.accent,
                    onClick = { change { it.copy(accent = accent) } },
                    label = {
                        Text(
                            stringResource(
                                when (accent) {
                                    Accent.BLUE -> R.string.blue
                                    Accent.GREEN -> R.string.green
                                    Accent.PURPLE -> R.string.purple
                                    Accent.ORANGE -> R.string.orange
                                },
                            ),
                        )
                    },
                    leadingIcon = { Box(Modifier.size(12.dp).background(accentColor(accent, false), CircleShape)) },
                )
            }
        }
        Toggle(R.string.small_tiles, settings.compactTiles) { on -> change { it.copy(compactTiles = on) } }
    }
}

@Composable
private fun HomeLayout(settings: Settings, change: ((Settings) -> Settings) -> Unit) {
    Heading(stringResource(R.string.home_layout))
    Panel {
        settings.sections.forEachIndexed { index, section ->
            val name = stringResource(
                when (section) {
                    Section.BATTERY -> R.string.battery
                    Section.CONNECTIONS -> R.string.connections
                    Section.STORAGE -> R.string.storage
                    Section.QUICK -> R.string.quick_controls
                    Section.NOTIFICATIONS -> R.string.tab_notifications
                    Section.REMINDERS -> R.string.tab_reminders
                    Section.DEVICE -> R.string.device
                },
            )
            fun move(by: Int) = change {
                val order = it.sections.toMutableList()
                val from = order.indexOf(section)
                val to = (from + by).coerceIn(0, order.lastIndex)
                order.add(to, order.removeAt(from))
                it.copy(sections = order)
            }
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(name, Modifier.weight(1f))
                IconButton({ move(-1) }, enabled = index > 0) {
                    Icon(Icons.Outlined.KeyboardArrowUp, stringResource(R.string.move_up, name))
                }
                IconButton({ move(1) }, enabled = index < settings.sections.lastIndex) {
                    Icon(Icons.Outlined.KeyboardArrowDown, stringResource(R.string.move_down, name))
                }
                Switch(
                    checked = section !in settings.hiddenSections,
                    onCheckedChange = { show ->
                        change { it.copy(hiddenSections = if (show) it.hiddenSections - section else it.hiddenSections + section) }
                    },
                    modifier = Modifier.semantics { contentDescription = name },
                )
            }
        }
        Text(stringResource(R.string.quick_controls), style = MaterialTheme.typography.titleSmall)
        Quick.entries.forEach { quick ->
            val name = when (quick) {
                Quick.TORCH -> R.string.torch
                Quick.RINGER -> R.string.ringer
                Quick.DND -> R.string.dnd
                Quick.ROTATION -> R.string.rotation
            }
            Tick(name, quick !in settings.hiddenQuick) { show ->
                change { it.copy(hiddenQuick = if (show) it.hiddenQuick - quick else it.hiddenQuick + quick) }
            }
        }
    }
}

@Composable
private fun NotificationSettings(settings: Settings, change: ((Settings) -> Settings) -> Unit, apps: List<Pair<String, String>>) {
    Heading(stringResource(R.string.history))
    Panel {
        Toggle(R.string.keep_history, settings.record) { on -> change { it.copy(record = on) } }
        Toggle(R.string.show_text, settings.showText) { on -> change { it.copy(showText = on) } }
        Text(stringResource(R.string.keep_for), style = MaterialTheme.typography.titleSmall)
        Choices(RETENTION_CHOICES, settings.retentionDays, {
            if (it == 0) stringResource(R.string.always) else stringResource(R.string.days, it)
        }) { days -> change { it.copy(retentionDays = days) } }
        Secondary(stringResource(R.string.keep_note))
        // Apps left out earlier stay listed even after their history is gone.
        val known = (apps + settings.excluded.map { it to it }).distinctBy { it.first }
        if (known.isNotEmpty()) Text(stringResource(R.string.record_apps), style = MaterialTheme.typography.titleSmall)
        known.forEach { (packageName, name) ->
            Tick(name, packageName !in settings.excluded) { record ->
                change { it.copy(excluded = if (record) it.excluded - packageName else it.excluded + packageName) }
            }
        }
    }
}

@Composable
private fun Toggle(text: Int, checked: Boolean, onChange: (Boolean) -> Unit) {
    val name = stringResource(text)
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(name, Modifier.weight(1f))
        Switch(checked, onChange, Modifier.semantics { contentDescription = name })
    }
}

@Composable
private fun AccessRow(title: Int, why: Int, granted: Boolean, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(stringResource(title), style = MaterialTheme.typography.titleSmall)
            Secondary(stringResource(why))
        }
        TextButton(onClick) { Text(stringResource(if (granted) R.string.allowed else R.string.allow)) }
    }
}
