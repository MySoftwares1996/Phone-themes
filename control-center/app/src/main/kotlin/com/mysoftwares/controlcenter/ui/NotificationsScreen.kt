package com.mysoftwares.controlcenter.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ArrowDropDown
import androidx.compose.material.icons.outlined.DeleteSweep
import androidx.compose.material.icons.outlined.DoneAll
import androidx.compose.material.icons.outlined.MoreVert
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.outlined.Rule
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.graphics.drawable.toBitmap
import com.mysoftwares.controlcenter.R
import com.mysoftwares.controlcenter.data.Category
import com.mysoftwares.controlcenter.data.NotificationItem
import com.mysoftwares.controlcenter.domain.Filter
import com.mysoftwares.controlcenter.domain.View
import com.mysoftwares.controlcenter.domain.filter

@Composable
fun NotificationsScreen(
    items: List<NotificationItem>,
    current: Filter,
    access: Boolean,
    showText: Boolean,
    actions: NotificationActions,
    onGrant: () -> Unit,
    onAppInfo: () -> Unit,
    onRules: () -> Unit,
    modifier: Modifier = Modifier,
) {
    if (!access && items.isEmpty()) {
        NoAccess(onGrant, onAppInfo, modifier)
        return
    }
    var confirmDelete by rememberSaveable { mutableStateOf(false) }
    var grouped by rememberSaveable { mutableStateOf(false) }
    val shown = filter(items, current, System.currentTimeMillis())

    LazyColumn(modifier, contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Heading(stringResource(R.string.tab_notifications), Modifier.weight(1f))
                IconButton(actions::markAllRead) { Icon(Icons.Outlined.DoneAll, stringResource(R.string.mark_all_read)) }
                IconButton(onRules) { Icon(Icons.Outlined.Rule, stringResource(R.string.rules)) }
                IconButton({ confirmDelete = true }) { Icon(Icons.Outlined.DeleteSweep, stringResource(R.string.delete_history)) }
            }
        }
        if (!access) item {
            Panel {
                Text(stringResource(R.string.access_off))
                TextButton(onGrant) { Text(stringResource(R.string.access_allow)) }
            }
        }
        item {
            OutlinedTextField(
                value = current.query,
                onValueChange = { actions.filter(current.copy(query = it)) },
                label = { Text(stringResource(R.string.search)) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
        }
        item {
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                View.entries.forEach {
                    FilterChip(selected = it == current.view, onClick = { actions.filter(current.copy(view = it)) }, label = { Text(label(it)) })
                }
            }
        }
        item {
            val apps = remember(items) { items.associate { it.packageName to it.appName }.toList().sortedBy { it.second.lowercase() } }
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Picker(
                    current.category?.let { label(it) } ?: stringResource(R.string.any_category),
                    listOf<Category?>(null) + Category.entries,
                    { c -> c?.let { label(it) } ?: stringResource(R.string.any_category) },
                ) { actions.filter(current.copy(category = it)) }
                Picker(
                    apps.firstOrNull { it.first == current.packageName }?.second ?: stringResource(R.string.any_app),
                    listOf<Pair<String, String>?>(null) + apps,
                    { it?.second ?: stringResource(R.string.any_app) },
                ) { actions.filter(current.copy(packageName = it?.first)) }
                val dayName: @Composable (Int?) -> String = {
                    stringResource(
                        when (it) {
                            1 -> R.string.today
                            7 -> R.string.last_week
                            else -> R.string.any_time
                        },
                    )
                }
                Picker(dayName(current.days), listOf(null, 1, 7), dayName) { actions.filter(current.copy(days = it)) }
                FilterChip(selected = grouped, onClick = { grouped = !grouped }, label = { Text(stringResource(R.string.group_by_app)) })
            }
        }
        if (shown.isEmpty()) item { Panel { Text(stringResource(R.string.notes_empty)) } }
        if (grouped) {
            shown.groupBy { it.packageName }.forEach { (_, group) ->
                item(key = "app-${group.first().packageName}") { Heading("${group.first().appName} (${group.size})") }
                items(group, key = { it.id }) { NoteRow(it, showText, actions) }
            }
        } else {
            items(shown, key = { it.id }) { NoteRow(it, showText, actions) }
        }
    }

    if (confirmDelete) {
        AlertDialog(
            onDismissRequest = { confirmDelete = false },
            title = { Text(stringResource(R.string.delete_history)) },
            text = { Text(stringResource(R.string.delete_history_body)) },
            confirmButton = { TextButton({ actions.deleteAll(); confirmDelete = false }) { Text(stringResource(R.string.delete)) } },
            dismissButton = { TextButton({ confirmDelete = false }) { Text(stringResource(R.string.cancel)) } },
        )
    }
}

@Composable
private fun NoAccess(onGrant: () -> Unit, onAppInfo: () -> Unit, modifier: Modifier) {
    Column(modifier.verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Heading(stringResource(R.string.tab_notifications))
        Panel {
            Text(stringResource(R.string.access_note_title), style = MaterialTheme.typography.titleSmall)
            Text(stringResource(R.string.access_note_body))
            Button(onGrant) { Text(stringResource(R.string.access_allow)) }
        }
        Panel {
            Text(stringResource(R.string.restricted_title), style = MaterialTheme.typography.titleSmall)
            Text(stringResource(R.string.restricted_body))
            TextButton(onAppInfo) { Text(stringResource(R.string.app_info)) }
        }
    }
}

/** A chip that drops down a list to pick from. */
@Composable
fun <T> Picker(current: String, options: List<T>, label: @Composable (T) -> String, onPick: (T) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box {
        AssistChip(onClick = { open = true }, label = { Text(current) }, trailingIcon = { Icon(Icons.Outlined.ArrowDropDown, null) })
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            options.forEach { DropdownMenuItem(text = { Text(label(it)) }, onClick = { onPick(it); open = false }) }
        }
    }
}

@Composable
private fun NoteRow(n: NotificationItem, showText: Boolean, actions: NotificationActions) {
    var menu by remember { mutableStateOf(false) }
    Surface(Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.large, color = MaterialTheme.colorScheme.surfaceContainerHigh) {
        Row(
            Modifier.clickable { actions.open(n) }.padding(start = 12.dp, top = 10.dp, bottom = 10.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            AppIcon(n.packageName)
            Column(Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (!n.viewed) {
                        val unread = stringResource(R.string.view_unread)
                        Box(Modifier.size(8.dp).background(MaterialTheme.colorScheme.primary, CircleShape).semantics { contentDescription = unread })
                    }
                    Text(
                        n.title.ifBlank { n.appName },
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = if (n.viewed) FontWeight.Normal else FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                if (showText && n.text.isNotBlank()) Text(n.text, maxLines = 3, overflow = TextOverflow.Ellipsis)
                val marks = listOfNotNull(
                    n.appName,
                    whenText(n.postedAt),
                    label(n.category),
                    label(n.kind),
                    if (n.pinned) stringResource(R.string.view_pinned) else null,
                    if (n.important) stringResource(R.string.view_important) else null,
                )
                Secondary(marks.joinToString(" · "))
            }
            Box {
                IconButton({ menu = true }) { Icon(Icons.Outlined.MoreVert, stringResource(R.string.more)) }
                DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                    @Composable
                    fun item(text: Int, act: () -> Unit) =
                        DropdownMenuItem(text = { Text(stringResource(text)) }, onClick = { menu = false; act() })
                    item(if (n.pinned) R.string.unpin else R.string.pin) { actions.pin(n) }
                    item(if (n.important) R.string.unmark_important else R.string.mark_important) { actions.important(n) }
                    item(if (n.archived) R.string.unarchive else R.string.archive) { actions.archive(n) }
                    item(R.string.delete) { actions.delete(n) }
                }
            }
        }
    }
}

@Composable
private fun AppIcon(packageName: String) {
    val context = LocalContext.current
    val icon = remember(packageName) {
        runCatching { context.packageManager.getApplicationIcon(packageName).toBitmap(96, 96).asImageBitmap() }.getOrNull()
    }
    if (icon != null) Image(icon, null, Modifier.size(32.dp)) else Icon(Icons.Outlined.Notifications, null, Modifier.size(32.dp))
}
