package com.mysoftwares.controlcenter.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import com.mysoftwares.controlcenter.data.Accent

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

private data class Tones(val primary: Color, val onPrimary: Color, val container: Color, val onContainer: Color)

private fun tones(accent: Accent, dark: Boolean): Tones = when (accent) {
    Accent.BLUE -> if (dark) Tones(Color(0xFFAFC4FF), Color(0xFF0A276E), Color(0xFF2B4696), Color(0xFFE1E8FF))
        else Tones(Color(0xFF2457D6), Color.White, Color(0xFFDCE6FF), Color(0xFF0B1F52))
    Accent.GREEN -> if (dark) Tones(Color(0xFF8FD8A8), Color(0xFF00391D), Color(0xFF1D5B38), Color(0xFFD5F5DF))
        else Tones(Color(0xFF17703F), Color.White, Color(0xFFD3F0DD), Color(0xFF00260F))
    Accent.PURPLE -> if (dark) Tones(Color(0xFFD3BBFF), Color(0xFF3B1D72), Color(0xFF54398B), Color(0xFFEBDDFF))
        else Tones(Color(0xFF6B45B8), Color.White, Color(0xFFEBDDFF), Color(0xFF240B57))
    Accent.ORANGE -> if (dark) Tones(Color(0xFFFFB68A), Color(0xFF522300), Color(0xFF743500), Color(0xFFFFDBC7))
        else Tones(Color(0xFF9A4A00), Color.White, Color(0xFFFFDCC5), Color(0xFF311300))
}

fun accentColor(accent: Accent, dark: Boolean): Color = tones(accent, dark).primary

@Composable
fun AppTheme(dark: Boolean = isSystemInDarkTheme(), accent: Accent = Accent.BLUE, content: @Composable () -> Unit) {
    val t = tones(accent, dark)
    val colors = (if (dark) Dark else Light).copy(
        primary = t.primary,
        onPrimary = t.onPrimary,
        primaryContainer = t.container,
        onPrimaryContainer = t.onContainer,
        secondaryContainer = t.container,
        onSecondaryContainer = t.onContainer,
    )
    MaterialTheme(colorScheme = colors, content = content)
}
