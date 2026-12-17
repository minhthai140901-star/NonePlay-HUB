package com.example.ui.theme

import android.app.Activity
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat
import com.example.data.prefs.ThemeMode

private val PurePlayDarkColorScheme = darkColorScheme(
    primary = SapphirePrimaryDark,
    onPrimary = SapphireOnPrimaryDark,
    primaryContainer = SapphirePrimaryContainerDark,
    onPrimaryContainer = SapphireOnContainerDark,
    secondary = GlacialCyanDark,
    onSecondary = GlacialOnCyanDark,
    secondaryContainer = GlacialCyanContainerDark,
    onSecondaryContainer = GlacialOnContainerDark,
    tertiary = PrismIndigoDark,
    onTertiary = SapphireNightCanvas,
    tertiaryContainer = PrismIndigoContainerDark,
    onTertiaryContainer = PrismOnContainerDark,
    background = SapphireNightCanvas,
    onBackground = TextPrimaryDark,
    surface = SapphireNightSurface,
    onSurface = TextPrimaryDark,
    surfaceVariant = SapphireNightSurfaceElevated,
    onSurfaceVariant = TextSecondaryDark,
    surfaceContainerLowest = SapphireNightCanvas,
    surfaceContainerLow = SapphireNightSurface,
    surfaceContainer = SapphireNightSurfaceElevated,
    surfaceContainerHigh = SapphireNightSurfaceHigh,
    surfaceContainerHighest = SapphireNightBorder,
    outline = SapphireNightBorder,
    outlineVariant = SapphireNightSurfaceHigh,
    error = ErrorCoral,
    onError = SapphireNightCanvas,
    errorContainer = ErrorContainerDark,
    onErrorContainer = SapphireOnContainerDark
)

private val PurePlayLightColorScheme = lightColorScheme(
    primary = SapphirePrimaryLight,
    onPrimary = FrostIceSurface,
    primaryContainer = SapphireContainerLight,
    onPrimaryContainer = SapphireOnContainerLight,
    secondary = GlacialCyanLight,
    onSecondary = FrostIceSurface,
    secondaryContainer = GlacialContainerLight,
    onSecondaryContainer = GlacialOnContainerLight,
    tertiary = PrismIndigoLight,
    onTertiary = FrostIceSurface,
    tertiaryContainer = PrismContainerLight,
    onTertiaryContainer = PrismOnContainerLight,
    background = FrostIceCanvas,
    onBackground = TextPrimaryLight,
    surface = FrostIceSurface,
    onSurface = TextPrimaryLight,
    surfaceVariant = FrostIceSurfaceElevated,
    onSurfaceVariant = TextSecondaryLight,
    surfaceContainerLowest = FrostIceSurface,
    surfaceContainerLow = FrostIceCanvas,
    surfaceContainer = FrostIceSurfaceElevated,
    surfaceContainerHigh = FrostIceSurfaceHigh,
    surfaceContainerHighest = FrostIceBorder,
    outline = FrostIceBorder,
    outlineVariant = FrostIceSurfaceHigh,
    error = ErrorRedLight,
    onError = FrostIceSurface,
    errorContainer = ErrorContainerLight,
    onErrorContainer = ErrorOnContainerLight
)

// Soft Squircle Geometry echoing the 3D frosted glass icon silhouette
val PurePlayShapes = Shapes(
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(18.dp),
    large = RoundedCornerShape(24.dp),
    extraLarge = RoundedCornerShape(30.dp)
)

@Composable
fun PurePlayTheme(
    themeMode: ThemeMode = ThemeMode.DARK,
    content: @Composable () -> Unit
) {
    val useDarkTheme = when (themeMode) {
        ThemeMode.DARK -> true
        ThemeMode.LIGHT -> false
        ThemeMode.SYSTEM -> isSystemInDarkTheme()
    }

    val colorScheme = if (useDarkTheme) PurePlayDarkColorScheme else PurePlayLightColorScheme
    val view = LocalView.current
    if (!view.isInEditMode) {
        SideEffect {
            val window = (view.context as? Activity)?.window ?: return@SideEffect
            val insetsController = WindowCompat.getInsetsController(window, view)
            insetsController.isAppearanceLightStatusBars = !useDarkTheme
            insetsController.isAppearanceLightNavigationBars = !useDarkTheme
        }
    }

    MaterialTheme(
        colorScheme = colorScheme,
        typography = PurePlayTypography,
        shapes = PurePlayShapes,
        content = content
    )
}
