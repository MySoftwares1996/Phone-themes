package com.mysoftwares.controlcenter.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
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
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.toggleableState
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.text.font.FontWeight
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
fun Secondary(text: String, modifier: Modifier = Modifier) {
    Text(text, modifier, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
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
fun TileCard(tile: Tile, modifier: Modifier = Modifier) {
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
        Column(Modifier.heightIn(min = 104.dp).padding(14.dp)) {
            Icon(tile.icon, contentDescription = null, Modifier.size(24.dp))
            Spacer(Modifier.height(10.dp))
            Text(tile.label, style = MaterialTheme.typography.titleSmall)
            Text(tile.status, style = MaterialTheme.typography.bodySmall)
        }
    }
}

/** Two tiles a row, each row as tall as its taller tile. */
@Composable
fun TileGrid(tiles: List<Tile>) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        tiles.chunked(2).forEach { pair ->
            Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                pair.forEach { TileCard(it, Modifier.weight(1f).fillMaxHeight()) }
                if (pair.size == 1) Spacer(Modifier.weight(1f))
            }
        }
    }
}
