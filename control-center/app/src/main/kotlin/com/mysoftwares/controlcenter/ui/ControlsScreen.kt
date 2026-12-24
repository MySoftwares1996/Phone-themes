package com.mysoftwares.controlcenter.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.mysoftwares.controlcenter.R
import com.mysoftwares.controlcenter.core.DeviceState
import com.mysoftwares.controlcenter.core.SCREEN_TIMEOUTS_MS
import com.mysoftwares.controlcenter.core.Volume
import com.mysoftwares.controlcenter.core.VolumeKind
import kotlin.math.roundToInt

@Composable
fun ControlsScreen(state: DeviceState, actions: Actions, modifier: Modifier = Modifier) {
    Column(
        modifier.verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Heading(stringResource(R.string.section_switch))
        TileGrid(switchTiles(state, actions))
        Brightness(state, actions)
        VolumePanel(state.volumes, actions)
        Timeout(state.screenTimeoutMs, actions)
        Heading(stringResource(R.string.section_open))
        Secondary(stringResource(R.string.section_open_note), Modifier.padding(start = 4.dp))
        TileGrid(settingsTiles(state, actions))
    }
}

@Composable
private fun Brightness(state: DeviceState, actions: Actions) {
    val label = stringResource(R.string.brightness)
    Panel {
        Text(label, style = MaterialTheme.typography.titleSmall)
        // While the finger is down the slider follows it, not the phone's slower report.
        var dragged by remember { mutableStateOf<Float?>(null) }
        Slider(
            value = dragged ?: state.brightness,
            onValueChange = {
                dragged = it
                // Without access, ask once on release instead of on every step of the drag.
                if (state.canWriteSettings) actions.setBrightness(it)
            },
            onValueChangeFinished = {
                dragged?.let(actions::setBrightness)
                dragged = null
            },
            modifier = Modifier.semantics { contentDescription = label },
        )
        val auto = stringResource(R.string.brightness_auto)
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            Text(auto)
            Switch(
                checked = state.autoBrightness,
                onCheckedChange = actions::setAutoBrightness,
                modifier = Modifier.semantics { contentDescription = auto },
            )
        }
    }
}

@Composable
private fun VolumePanel(volumes: List<Volume>, actions: Actions) {
    Panel {
        Text(stringResource(R.string.volume), style = MaterialTheme.typography.titleSmall)
        volumes.filter { it.max > it.min }.forEach { volume ->
            val name = stringResource(
                when (volume.kind) {
                    VolumeKind.MEDIA -> R.string.volume_media
                    VolumeKind.RING -> R.string.volume_ring
                    VolumeKind.NOTIFICATION -> R.string.volume_notification
                    VolumeKind.ALARM -> R.string.volume_alarm
                },
            )
            Secondary(name)
            var dragged by remember(volume.kind) { mutableStateOf<Float?>(null) }
            Slider(
                value = dragged ?: volume.level.toFloat(),
                onValueChange = {
                    dragged = it
                    if (it.roundToInt() != volume.level) actions.setVolume(volume.kind, it.roundToInt())
                },
                onValueChangeFinished = { dragged = null },
                valueRange = volume.min.toFloat()..volume.max.toFloat(),
                modifier = Modifier.semantics { contentDescription = name },
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Timeout(currentMs: Int, actions: Actions) {
    Panel {
        Text(stringResource(R.string.screen_timeout), style = MaterialTheme.typography.titleSmall)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SCREEN_TIMEOUTS_MS.forEach { ms ->
                FilterChip(
                    selected = ms == currentMs,
                    onClick = { actions.setScreenTimeout(ms) },
                    label = {
                        Text(
                            if (ms < 60_000) stringResource(R.string.seconds, ms / 1000)
                            else stringResource(R.string.minutes, ms / 60_000),
                        )
                    },
                )
            }
        }
    }
}
