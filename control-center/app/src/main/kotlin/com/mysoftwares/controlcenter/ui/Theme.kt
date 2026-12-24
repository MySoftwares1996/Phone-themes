package com.mysoftwares.controlcenter.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val Light = lightColorScheme(
    primary = Color(0xFF2457D6),
    onPrimary = Color.White,
    primaryContainer = Color(0xFFDCE6FF),
    onPrimaryContainer = Color(0xFF0B1F52),
    secondaryContainer = Color(0xFFDCE6FF),
    onSecondaryContainer = Color(0xFF0B1F52),
    background = Color(0xFFEEF1F8),
    onBackground = Color(0xFF151A24),
    surface = Color(0xFFEEF1F8),
    onSurface = Color(0xFF151A24),
    onSurfaceVariant = Color(0xFF515A6B),
    surfaceContainer = Color(0xFFF8F9FD),
    surfaceContainerHigh = Color.White,
    surfaceContainerHighest = Color.White,
)

private val Dark = darkColorScheme(
    primary = Color(0xFFAFC4FF),
    onPrimary = Color(0xFF0A276E),
    primaryContainer = Color(0xFF2B4696),
    onPrimaryContainer = Color(0xFFE1E8FF),
    secondaryContainer = Color(0xFF2B4696),
    onSecondaryContainer = Color(0xFFE1E8FF),
    background = Color(0xFF0D1017),
    onBackground = Color(0xFFE6E9F2),
    surface = Color(0xFF0D1017),
    onSurface = Color(0xFFE6E9F2),
    onSurfaceVariant = Color(0xFFB3BACB),
    surfaceContainer = Color(0xFF171B25),
    surfaceContainerHigh = Color(0xFF1E2330),
    surfaceContainerHighest = Color(0xFF262C3B),
)

@Composable
fun AppTheme(dark: Boolean = isSystemInDarkTheme(), content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = if (dark) Dark else Light, content = content)
}
