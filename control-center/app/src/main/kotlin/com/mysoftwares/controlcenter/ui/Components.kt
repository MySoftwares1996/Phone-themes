package com.mysoftwares.controlcenter.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material3.Button
import androidx.compose.material3.IconButton
import androidx.compose.ui.Alignment
import androidx.compose.ui.res.stringResource
import com.mysoftwares.controlcenter.R
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import android.text.format.DateFormat
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.util.Date
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.toggleableState
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp

private val CardShape = RoundedCornerShape(24.dp)

@Composable
fun Panel(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    Surface(modifier.fillMaxWidth(), shape = CardShape, color = MaterialTheme.colorScheme.surfaceContainerHigh) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp), content = content)
    }
}

@Composable
fun Heading(text: String, modifier: Modifier = Modifier) {
    Text(
        text,
        modifier.semantics { heading() }.padding(start = 4.dp, top = 8.dp),
        style = MaterialTheme.typography.titleMedium,
        fontWeight = FontWeight.SemiBold,
    )
}

@Composable
fun Secondary(text: String, modifier: Modifier = Modifier, maxLines: Int = Int.MAX_VALUE) {
    Text(
        text, modifier,
        style = MaterialTheme.typography.bodyMedium,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        maxLines = maxLines,
        overflow = TextOverflow.Ellipsis,
    )
}

data class Tile(
    val label: String,
    val status: String,
    val icon: ImageVector,
    /** Null for a tile that is not an on/off switch. */
    val on: Boolean?,
    val onClick: () -> Unit,
)

@Composable
fun TileCard(tile: Tile, modifier: Modifier = Modifier, compact: Boolean = false) {
    val lit = tile.on == true
    val colors = MaterialTheme.colorScheme
    Surface(
        onClick = tile.onClick,
        modifier = modifier.semantics {
            role = if (tile.on == null) Role.Button else Role.Switch
            tile.on?.let { toggleableState = ToggleableState(it) }
        },
        shape = CardShape,
        color = if (lit) colors.primary else colors.surfaceContainerHigh,
        contentColor = if (lit) colors.onPrimary else colors.onSurface,
    ) {
        Column(Modifier.heightIn(min = if (compact) 72.dp else 104.dp).padding(if (compact) 10.dp else 14.dp)) {
            Icon(tile.icon, contentDescription = null, Modifier.size(if (compact) 20.dp else 24.dp))
            Spacer(Modifier.height(if (compact) 4.dp else 10.dp))
            Text(tile.label, style = MaterialTheme.typography.titleSmall)
            Text(tile.status, style = MaterialTheme.typography.bodySmall)
        }
    }
}

/** True when the user chose small tiles. */
val LocalCompactTiles = staticCompositionLocalOf { false }

/** Two tiles a row, or three when small; each row as tall as its tallest tile. */
@Composable
fun TileGrid(tiles: List<Tile>) {
    val compact = LocalCompactTiles.current
    val columns = if (compact) 3 else 2
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        tiles.chunked(columns).forEach { row ->
            Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                row.forEach { TileCard(it, Modifier.weight(1f).fillMaxHeight(), compact) }
                repeat(columns - row.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}

/** "Today, 6:00 PM", "Tomorrow, 9:00 AM" or a date, in the phone's own format. */
@Composable
fun whenText(at: Long): String {
    val context = LocalContext.current
    val zone = ZoneId.systemDefault()
    val day = Instant.ofEpochMilli(at).atZone(zone).toLocalDate()
    val today = LocalDate.now(zone)
    val date = when (day) {
        today -> stringResource(R.string.today)
        today.plusDays(1) -> stringResource(R.string.tomorrow)
        today.minusDays(1) -> stringResource(R.string.yesterday)
        else -> DateFormat.getMediumDateFormat(context).format(Date(at))
    }
    return stringResource(R.string.date_time, date, DateFormat.getTimeFormat(context).format(Date(at)))
}

/** A row of choices where one is picked. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun <T> Choices(options: List<T>, selected: T, label: @Composable (T) -> String, onPick: (T) -> Unit) {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        options.forEach { FilterChip(selected = it == selected, onClick = { onPick(it) }, label = { Text(label(it)) }) }
    }
}

/** A full-screen form: back, a heading, the fields, then Save. Back throws the changes away. */
@Composable
fun Editor(
    heading: String,
    canSave: Boolean,
    onSave: () -> Unit,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
    fields: @Composable ColumnScope.() -> Unit,
) {
    BackHandler(onBack = onBack)
    Column(
        modifier.verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onBack) { Icon(Icons.AutoMirrored.Outlined.ArrowBack, stringResource(R.string.back)) }
            Heading(heading)
        }
        fields()
        Button(onSave, Modifier.fillMaxWidth(), enabled = canSave) { Text(stringResource(R.string.save)) }
    }
}
