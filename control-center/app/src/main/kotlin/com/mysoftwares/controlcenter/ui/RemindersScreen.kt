package com.mysoftwares.controlcenter.ui

import android.app.DatePickerDialog
import android.app.TimePickerDialog
import android.text.format.DateFormat
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import com.mysoftwares.controlcenter.R
import com.mysoftwares.controlcenter.data.Priority
import com.mysoftwares.controlcenter.data.Reminder
import com.mysoftwares.controlcenter.data.ReminderCategory
import com.mysoftwares.controlcenter.data.Repeat
import com.mysoftwares.controlcenter.domain.canSave
import com.mysoftwares.controlcenter.domain.nextAfter
import java.time.Instant
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.temporal.ChronoUnit
import java.util.Date

@Composable
fun RemindersScreen(
    items: List<Reminder>,
    access: ReminderAccess,
    actions: ReminderActions,
    onAllowNotifications: () -> Unit,
    onAllowExact: () -> Unit,
    onBattery: () -> Unit,
    modifier: Modifier = Modifier,
) {
    var editing by remember { mutableStateOf<Reminder?>(null) }
    editing?.let { reminder ->
        ReminderEditor(reminder, onBack = { editing = null }, modifier = modifier) {
            actions.save(it)
            editing = null
            if (!access.notify) onAllowNotifications()
        }
        return
    }
    Column(
        modifier.verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Heading(stringResource(R.string.tab_reminders))
        if (!access.notify) Panel {
            Text(stringResource(R.string.notify_off))
            TextButton(onAllowNotifications) { Text(stringResource(R.string.allow)) }
        }
        if (!access.exact) Panel {
            Text(stringResource(R.string.exact_off))
            TextButton(onAllowExact) { Text(stringResource(R.string.allow)) }
        }
        Button({ editing = blank() }) { Text(stringResource(R.string.reminder_add)) }
        if (items.isEmpty()) Panel { Text(stringResource(R.string.reminders_empty)) }
        items.forEach { r -> ReminderRow(r, actions) { editing = r } }
        Panel {
            Secondary(stringResource(R.string.delivery_note))
            TextButton(onBattery) { Text(stringResource(R.string.battery_settings)) }
        }
    }
}

/** A new reminder, set for the next full hour. */
private fun blank(): Reminder {
    val at = ZonedDateTime.now().truncatedTo(ChronoUnit.HOURS).plusHours(1).toInstant().toEpochMilli()
    return Reminder(title = "", startAt = at)
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ReminderRow(r: Reminder, actions: ReminderActions, onEdit: () -> Unit) {
    val now = System.currentTimeMillis()
    Panel {
        Text(
            r.title,
            style = MaterialTheme.typography.titleSmall,
            textDecoration = if (r.done) TextDecoration.LineThrough else null,
        )
        if (r.note.isNotBlank()) Secondary(r.note)
        val state = when {
            r.done -> stringResource(R.string.completed)
            r.dueAt == null -> stringResource(R.string.was_due, whenText(r.startAt))
            r.dueAt <= now -> stringResource(R.string.was_due, whenText(r.dueAt))
            else -> whenText(r.dueAt)
        }
        Secondary(listOf(state, label(r.repeat), label(r.priority), label(r.category)).joinToString(" · "))
        FlowRow {
            if (!r.done) {
                TextButton({ actions.complete(r) }) {
                    Text(stringResource(if (r.repeat == Repeat.NONE) R.string.done else R.string.stop_repeating))
                }
                if (r.dueAt == null || r.dueAt <= now) {
                    TextButton({ actions.snooze(r) }) { Text(stringResource(R.string.snooze)) }
                }
                TextButton(onEdit) { Text(stringResource(R.string.edit)) }
            }
            TextButton({ actions.delete(r) }) { Text(stringResource(R.string.delete)) }
        }
    }
}

@Composable
private fun ReminderEditor(start: Reminder, onBack: () -> Unit, modifier: Modifier, onSave: (Reminder) -> Unit) {
    var r by remember { mutableStateOf(start) }
    val context = LocalContext.current
    val zone = ZoneId.systemDefault()
    val at = Instant.ofEpochMilli(r.startAt).atZone(zone)
    fun move(to: ZonedDateTime) { r = r.copy(startAt = to.toInstant().toEpochMilli()) }
    Editor(
        heading = stringResource(if (start.id == 0L) R.string.reminder_add else R.string.edit),
        canSave = canSave(r.title, r.startAt, r.repeat, System.currentTimeMillis()),
        onSave = {
            val now = System.currentTimeMillis()
            val due = if (r.repeat == Repeat.NONE) r.startAt else nextAfter(r.startAt, r.repeat, now)
            onSave(r.copy(title = r.title.trim(), dueAt = due, done = false))
        },
        onBack = onBack,
        modifier = modifier,
    ) {
        OutlinedTextField(r.title, { r = r.copy(title = it) }, Modifier.fillMaxWidth(), label = { Text(stringResource(R.string.title)) }, singleLine = true)
        OutlinedTextField(r.note, { r = r.copy(note = it) }, Modifier.fillMaxWidth(), label = { Text(stringResource(R.string.note)) })
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton({
                DatePickerDialog(context, { _, y, m, d -> move(at.withDayOfMonth(1).withYear(y).withMonth(m + 1).withDayOfMonth(d)) },
                    at.year, at.monthValue - 1, at.dayOfMonth).show()
            }) { Text(DateFormat.getMediumDateFormat(context).format(Date(r.startAt))) }
            OutlinedButton({
                TimePickerDialog(context, { _, h, min -> move(at.withHour(h).withMinute(min).withSecond(0).withNano(0)) },
                    at.hour, at.minute, DateFormat.is24HourFormat(context)).show()
            }) { Text(DateFormat.getTimeFormat(context).format(Date(r.startAt))) }
        }
        Choices(Repeat.entries, r.repeat, { label(it) }) { r = r.copy(repeat = it) }
        Choices(Priority.entries, r.priority, { label(it) }) { r = r.copy(priority = it) }
        Choices(ReminderCategory.entries, r.category, { label(it) }) { r = r.copy(category = it) }
        if (r.repeat == Repeat.NONE && r.startAt <= System.currentTimeMillis()) Secondary(stringResource(R.string.time_passed))
    }
}
