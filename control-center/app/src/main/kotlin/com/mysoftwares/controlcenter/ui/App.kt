package com.mysoftwares.controlcenter.ui

import android.Manifest
import android.content.Intent
import android.os.Build
import android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS
import android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS
import android.provider.Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS
import android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS
import android.provider.Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS
import android.provider.Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS
import android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM
import android.provider.Settings.ACTION_SETTINGS
import android.provider.Settings.EXTRA_APP_PACKAGE
import android.provider.Settings.EXTRA_CHANNEL_ID
import android.provider.Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.LocalActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Alarm
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Notifications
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
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.core.net.toUri
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mysoftwares.controlcenter.R
import com.mysoftwares.controlcenter.core.Access
import com.mysoftwares.controlcenter.data.ThemeChoice
import com.mysoftwares.controlcenter.system.NotificationListener
import com.mysoftwares.controlcenter.system.SystemScreens

enum class Tab { HOME, CONTROLS, NOTIFICATIONS, REMINDERS, SETTINGS }

@Composable
fun ControlCenterApp(model: AppViewModel, notifications: NotificationsViewModel, reminders: RemindersViewModel) {
    val state by model.state.collectAsStateWithLifecycle()
    val settings by model.settings.collectAsStateWithLifecycle()
    val asking by model.asking.collectAsStateWithLifecycle()
    val tab by model.tab.collectAsStateWithLifecycle()
    val notes by notifications.items.collectAsStateWithLifecycle()
    val filter by notifications.current.collectAsStateWithLifecycle()
    val rules by notifications.allRules.collectAsStateWithLifecycle()
    val noteAccess by notifications.access.collectAsStateWithLifecycle()
    val reminderItems by reminders.items.collectAsStateWithLifecycle()
    val reminderAccess by reminders.access.collectAsStateWithLifecycle()

    val dark = when (settings.theme) {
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

    val snackbars = remember { SnackbarHostState() }
    val resources = LocalResources.current
    LaunchedEffect(model, resources) {
        model.messages.collect { snackbars.showSnackbar(resources.getString(it)) }
    }

    val context = LocalContext.current
    fun open(vararg intents: Intent) {
        SystemScreens.open(context, intents.toList() + Intent(ACTION_SETTINGS))
    }
    val appUri = "package:${context.packageName}".toUri()

    // Explain first, then let Android ask.
    var explainNotify by rememberSaveable { mutableStateOf(false) }
    var explainListener by rememberSaveable { mutableStateOf(false) }
    val askNotify = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        reminders.refresh()
        // Refused twice, Android shows nothing more: go to the app's notification page.
        if (!granted) open(Intent(ACTION_APP_NOTIFICATION_SETTINGS).putExtra(EXTRA_APP_PACKAGE, context.packageName))
    }

    fun openListenerSettings() {
        val list = Intent(ACTION_NOTIFICATION_LISTENER_SETTINGS)
        if (Build.VERSION.SDK_INT >= 30) {
            val detail = Intent(ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).putExtra(
                EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, NotificationListener.component(context).flattenToString(),
            )
            open(detail, list)
        } else {
            open(list)
        }
    }

    var showRules by rememberSaveable { mutableStateOf(false) }
    val apps = remember(notes) { notes.associate { it.packageName to it.appName }.toList().sortedBy { it.second.lowercase() } }

    AppTheme(dark, settings.accent) {
        CompositionLocalProvider(LocalCompactTiles provides settings.compactTiles) {
            Shell(tab, model::select, snackbars) { body ->
                when (tab) {
                    Tab.HOME -> HomeScreen(state, model, body, settings, notes, reminderItems, model::select)
                    Tab.CONTROLS -> ControlsScreen(state, model, body)
                    Tab.NOTIFICATIONS -> if (showRules) {
                        BackHandler { showRules = false }
                        RulesScreen(rules, apps, notifications, { if (!reminderAccess.notify) explainNotify = true }, { showRules = false }, body)
                    } else {
                        NotificationsScreen(
                            notes, filter, noteAccess, settings.showText, notifications,
                            onGrant = { explainListener = true },
                            onAppInfo = { open(Intent(ACTION_APPLICATION_DETAILS_SETTINGS, appUri)) },
                            onRules = { showRules = true },
                            modifier = body,
                        )
                    }
                    Tab.REMINDERS -> RemindersScreen(
                        reminderItems, reminderAccess, reminders,
                        onAllowNotifications = { explainNotify = true },
                        onAllowExact = {
                            if (Build.VERSION.SDK_INT >= 31) open(Intent(ACTION_REQUEST_SCHEDULE_EXACT_ALARM, appUri))
                        },
                        onBattery = { open(Intent(ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)) },
                        modifier = body,
                    )
                    Tab.SETTINGS -> SettingsScreen(
                        state, settings, model::change, model, apps, noteAccess,
                        onNotificationAccess = { explainListener = true },
                        onSounds = {
                            open(
                                Intent(ACTION_CHANNEL_NOTIFICATION_SETTINGS)
                                    .putExtra(EXTRA_APP_PACKAGE, context.packageName)
                                    .putExtra(EXTRA_CHANNEL_ID, it),
                            )
                        },
                        modifier = body,
                    )
                }
            }
        }
        asking?.let { AccessDialog(it, onAllow = model::allowAccess, onDismiss = model::dismissAccess) }
        if (explainListener) {
            Explain(R.string.access_note_title, R.string.access_note_body, { explainListener = false }) {
                explainListener = false
                openListenerSettings()
            }
        }
        if (explainNotify) {
            Explain(R.string.notify_title, R.string.notify_body, { explainNotify = false }) {
                explainNotify = false
                if (Build.VERSION.SDK_INT >= 33) askNotify.launch(Manifest.permission.POST_NOTIFICATIONS)
                else open(Intent(ACTION_APP_NOTIFICATION_SETTINGS).putExtra(EXTRA_APP_PACKAGE, context.packageName))
            }
        }
    }
}

/** The tab bar around whichever screen is showing. Back returns to Home before leaving. */
@Composable
fun Shell(
    tab: Tab,
    onTab: (Tab) -> Unit,
    snackbars: SnackbarHostState = remember { SnackbarHostState() },
    content: @Composable (Modifier) -> Unit,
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
                        Tab.NOTIFICATIONS -> R.string.tab_alerts to Icons.Outlined.Notifications
                        Tab.REMINDERS -> R.string.tab_reminders to Icons.Outlined.Alarm
                        Tab.SETTINGS -> R.string.tab_settings to Icons.Outlined.Settings
                    }
                    NavigationBarItem(
                        selected = it == tab,
                        onClick = { onTab(it) },
                        icon = { Icon(icon, contentDescription = null) },
                        // Five tabs share a narrow screen; one line each.
                        label = { Text(stringResource(label), maxLines = 1, overflow = TextOverflow.Ellipsis) },
                    )
                }
            }
        },
    ) { padding ->
        content(Modifier.fillMaxSize().padding(padding).consumeWindowInsets(padding).imePadding())
    }
}

@Composable
fun AccessDialog(access: Access, onAllow: () -> Unit, onDismiss: () -> Unit) {
    val (title, body) = when (access) {
        Access.WRITE_SETTINGS -> R.string.access_settings_title to R.string.access_settings_body
        Access.DND -> R.string.access_dnd_title to R.string.access_dnd_body
    }
    Explain(title, body, onDismiss, onAllow)
}

@Composable
private fun Explain(title: Int, body: Int, onDismiss: () -> Unit, onAllow: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(title)) },
        text = { Text(stringResource(body)) },
        confirmButton = { TextButton(onAllow) { Text(stringResource(R.string.continue_on)) } },
        dismissButton = { TextButton(onDismiss) { Text(stringResource(R.string.access_later)) } },
    )
}
