package com.mysoftwares.controlcenter.ui

import androidx.activity.compose.BackHandler
import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.stringResource
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.compose.ui.graphics.Color
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mysoftwares.controlcenter.R
import com.mysoftwares.controlcenter.core.Access
import com.mysoftwares.controlcenter.core.DeviceState

enum class Tab { HOME, CONTROLS, SETTINGS }

@Composable
fun ControlCenterApp(model: AppViewModel) {
    val state by model.state.collectAsStateWithLifecycle()
    val theme by model.theme.collectAsStateWithLifecycle()
    val asking by model.asking.collectAsStateWithLifecycle()
    val dark = when (theme) {
        ThemeChoice.SYSTEM -> isSystemInDarkTheme()
        ThemeChoice.LIGHT -> false
        ThemeChoice.DARK -> true
    }
    // Status and navigation bar icons follow the chosen look, not only the phone's.
    val activity = LocalActivity.current as? ComponentActivity
    DisposableEffect(dark) {
        val clear = Color.Transparent.toArgb()
        val style = if (dark) SystemBarStyle.dark(clear) else SystemBarStyle.light(clear, clear)
        activity?.enableEdgeToEdge(statusBarStyle = style, navigationBarStyle = style)
        onDispose {}
    }

    var tab by rememberSaveable { mutableStateOf(Tab.HOME) }
    val snackbars = remember { SnackbarHostState() }
    val resources = LocalResources.current
    LaunchedEffect(model, resources) {
        model.messages.collect { snackbars.showSnackbar(resources.getString(it)) }
    }

    AppTheme(dark) {
        Shell(tab, { tab = it }, state, theme, model::setTheme, model, snackbars)
        asking?.let { AccessDialog(it, onAllow = model::allowAccess, onDismiss = model::dismissAccess) }
    }
}

@Composable
fun Shell(
    tab: Tab,
    onTab: (Tab) -> Unit,
    state: DeviceState,
    theme: ThemeChoice,
    onTheme: (ThemeChoice) -> Unit,
    actions: Actions,
    snackbars: SnackbarHostState = remember { SnackbarHostState() },
) {
    BackHandler(enabled = tab != Tab.HOME) { onTab(Tab.HOME) }
    Scaffold(
        snackbarHost = { SnackbarHost(snackbars) },
        bottomBar = {
            NavigationBar {
                Tab.entries.forEach {
                    val (label, icon) = when (it) {
                        Tab.HOME -> R.string.tab_home to Icons.Outlined.Home
                        Tab.CONTROLS -> R.string.tab_controls to Icons.Outlined.Tune
                        Tab.SETTINGS -> R.string.tab_settings to Icons.Outlined.Settings
                    }
                    NavigationBarItem(
                        selected = it == tab,
                        onClick = { onTab(it) },
                        icon = { Icon(icon, contentDescription = null) },
                        label = { Text(stringResource(label)) },
                    )
                }
            }
        },
    ) { padding ->
        val body = Modifier.fillMaxSize().padding(padding)
        when (tab) {
            Tab.HOME -> HomeScreen(state, actions, body)
            Tab.CONTROLS -> ControlsScreen(state, actions, body)
            Tab.SETTINGS -> SettingsScreen(state, theme, onTheme, actions, body)
        }
    }
}

@Composable
fun AccessDialog(access: Access, onAllow: () -> Unit, onDismiss: () -> Unit) {
    val (title, body) = when (access) {
        Access.WRITE_SETTINGS -> R.string.access_settings_title to R.string.access_settings_body
        Access.DND -> R.string.access_dnd_title to R.string.access_dnd_body
    }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(title)) },
        text = { Text(stringResource(body)) },
        confirmButton = { TextButton(onAllow) { Text(stringResource(R.string.access_allow)) } },
        dismissButton = { TextButton(onDismiss) { Text(stringResource(R.string.access_later)) } },
    )
}
