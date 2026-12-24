package com.mysoftwares.controlcenter.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.mysoftwares.controlcenter.R
import com.mysoftwares.controlcenter.core.Access
import com.mysoftwares.controlcenter.core.DeviceState

@Composable
fun SettingsScreen(
    state: DeviceState,
    theme: ThemeChoice,
    onTheme: (ThemeChoice) -> Unit,
    actions: Actions,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    Column(
        modifier.verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Heading(stringResource(R.string.theme))
        Panel {
            Column(Modifier.selectableGroup()) {
                ThemeChoice.entries.forEach { choice ->
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = 48.dp)
                            .selectable(selected = choice == theme, role = Role.RadioButton) { onTheme(choice) },
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        RadioButton(selected = choice == theme, onClick = null)
                        Text(
                            stringResource(
                                when (choice) {
                                    ThemeChoice.SYSTEM -> R.string.theme_system
                                    ThemeChoice.LIGHT -> R.string.theme_light
                                    ThemeChoice.DARK -> R.string.theme_dark
                                },
                            ),
                        )
                    }
                }
            }
        }
        Heading(stringResource(R.string.access))
        Panel {
            AccessRow(R.string.access_write, R.string.access_write_why, state.canWriteSettings) {
                actions.askFor(Access.WRITE_SETTINGS)
            }
            AccessRow(R.string.access_policy, R.string.access_policy_why, state.canChangeDnd) {
                actions.askFor(Access.DND)
            }
        }
        Heading(stringResource(R.string.privacy))
        Panel { Text(stringResource(R.string.privacy_body)) }
        val version = remember { context.packageManager.getPackageInfo(context.packageName, 0).versionName.orEmpty() }
        Secondary(stringResource(R.string.version, version), Modifier.padding(start = 4.dp))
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
