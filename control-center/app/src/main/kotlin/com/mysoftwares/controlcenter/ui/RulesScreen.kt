package com.mysoftwares.controlcenter.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.mysoftwares.controlcenter.R
import com.mysoftwares.controlcenter.data.Category
import com.mysoftwares.controlcenter.data.Rule
import com.mysoftwares.controlcenter.domain.hasAction
import com.mysoftwares.controlcenter.domain.hasCondition

@Composable
fun RulesScreen(
    rules: List<Rule>,
    /** Apps seen in history, as package to name. */
    apps: List<Pair<String, String>>,
    actions: NotificationActions,
    onAlertChosen: () -> Unit,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
) {
    var editing by remember { mutableStateOf<Rule?>(null) }
    val newName = stringResource(R.string.rule_new_name, rules.size + 1)
    editing?.let { rule ->
        RuleEditor(rule, apps, onBack = { editing = null }, modifier = modifier) {
            actions.save(it)
            if (it.alert) onAlertChosen()
            editing = null
        }
        return
    }
    Column(
        modifier.verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onBack) { Icon(Icons.AutoMirrored.Outlined.ArrowBack, stringResource(R.string.back)) }
            Heading(stringResource(R.string.rules))
        }
        Secondary(stringResource(R.string.rules_note))
        rules.forEach { rule ->
            Panel {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(rule.name, Modifier.weight(1f), style = MaterialTheme.typography.titleSmall)
                    Switch(
                        checked = rule.enabled,
                        onCheckedChange = { actions.save(rule.copy(enabled = it)) },
                        modifier = Modifier.semantics { contentDescription = rule.name },
                    )
                }
                Secondary(describe(rule))
                Row {
                    TextButton({ editing = rule }) { Text(stringResource(R.string.edit)) }
                    TextButton({ actions.delete(rule) }) { Text(stringResource(R.string.delete)) }
                }
            }
        }
        Button({ editing = Rule(name = newName) }) { Text(stringResource(R.string.rule_add)) }
    }
}

@Composable
private fun describe(r: Rule): String {
    val whenParts = listOfNotNull(
        r.appName,
        r.keyword.takeIf { it.isNotBlank() }?.let { stringResource(R.string.rule_contains, it) },
        r.category?.let { label(it) },
    )
    val thenParts = listOfNotNull(
        r.setCategory?.let { stringResource(R.string.rule_move_to, label(it)) },
        if (r.markImportant) stringResource(R.string.mark_important) else null,
        if (r.pin) stringResource(R.string.pin) else null,
        if (r.archive) stringResource(R.string.archive) else null,
        if (r.alert) stringResource(R.string.rule_alert) else null,
    )
    return stringResource(R.string.rule_summary, whenParts.joinToString(", "), thenParts.joinToString(", "))
}

@Composable
private fun RuleEditor(
    start: Rule,
    apps: List<Pair<String, String>>,
    onBack: () -> Unit,
    modifier: Modifier,
    onSave: (Rule) -> Unit,
) {
    var rule by remember { mutableStateOf(start) }
    val anyApp = stringResource(R.string.any_app)
    val anyCategory = stringResource(R.string.any_category)
    val keep = stringResource(R.string.rule_keep_category)
    Editor(
        heading = stringResource(if (start.id == 0L) R.string.rule_add else R.string.edit),
        canSave = rule.name.isNotBlank() && rule.hasCondition() && rule.hasAction(),
        onSave = { onSave(rule) },
        onBack = onBack,
        modifier = modifier,
    ) {
        OutlinedTextField(rule.name, { rule = rule.copy(name = it) }, Modifier.fillMaxWidth(), label = { Text(stringResource(R.string.name)) }, singleLine = true)
        Heading(stringResource(R.string.rule_when))
        Picker(rule.appName ?: anyApp, listOf<Pair<String, String>?>(null) + apps, { it?.second ?: anyApp }) {
            rule = rule.copy(packageName = it?.first, appName = it?.second)
        }
        OutlinedTextField(rule.keyword, { rule = rule.copy(keyword = it) }, Modifier.fillMaxWidth(), label = { Text(stringResource(R.string.keyword)) }, singleLine = true)
        Picker(rule.category?.let { label(it) } ?: anyCategory, listOf<Category?>(null) + Category.entries, { c -> c?.let { label(it) } ?: anyCategory }) {
            rule = rule.copy(category = it)
        }
        Heading(stringResource(R.string.rule_then))
        Picker(rule.setCategory?.let { label(it) } ?: keep, listOf<Category?>(null) + Category.entries, { c -> c?.let { label(it) } ?: keep }) {
            rule = rule.copy(setCategory = it)
        }
        Column {
            Tick(R.string.mark_important, rule.markImportant) { rule = rule.copy(markImportant = it) }
            Tick(R.string.pin, rule.pin) { rule = rule.copy(pin = it) }
            Tick(R.string.archive, rule.archive) { rule = rule.copy(archive = it) }
            Tick(R.string.rule_alert, rule.alert) { rule = rule.copy(alert = it) }
        }
        if (!rule.hasCondition() || !rule.hasAction()) Secondary(stringResource(R.string.rule_needs))
    }
}

@Composable
fun Tick(text: Int, checked: Boolean, onChange: (Boolean) -> Unit) = Tick(stringResource(text), checked, onChange)

@Composable
fun Tick(text: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 48.dp).toggleable(checked, role = Role.Checkbox, onValueChange = onChange),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Checkbox(checked = checked, onCheckedChange = null)
        Text(text)
    }
}
