package com.example.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.displayCutoutPadding
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CenterFocusStrong
import androidx.compose.material.icons.filled.FullscreenExit
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.ui.theme.FrostedSkyLight
import com.example.ui.theme.SapphireNightSurface
import kotlinx.coroutines.delay

internal const val PURE_FOCUS_HINT_DURATION_MS = 2400L
internal const val PURE_FOCUS_EXIT_PILL_DURATION_MS = 3200L

/**
 * Absolute-focus fullscreen video-only overlay:
 * - Renders ONLY the ad-free video surface edge-to-edge on pure black.
 * - Hides all secondary navigation buttons, floating controls, and suggestion bars.
 * - Briefly shows an auto-fading entry hint, then disappears completely.
 * - Exits smoothly via Android Back, downward swipe on the video, or an invisible-until-tapped
 *   top-right corner zone that briefly reveals an auto-hiding exit pill.
 */
@Composable
fun PureFocusFullscreenOverlay(
    onExitPureFocus: () -> Unit,
    modifier: Modifier = Modifier,
    videoSurfaceContent: @Composable (Modifier) -> Unit
) {
    Box(
        modifier = modifier
            .fillMaxSize()
            .background(Color.Black)
            .testTag("pure_focus_fullscreen_screen")
    ) {
        // 100% pure uninterrupted video surface
        videoSurfaceContent(Modifier.fillMaxSize())
        PureFocusFullscreenChrome(onExitPureFocus = onExitPureFocus)
    }
}

/**
 * Zero-clutter overlay chrome for Pure Focus Mode:
 * - Shows a brief auto-fading entry hint, then leaves 100% of the screen pure video.
 * - Provides an invisible-until-tapped top-right corner touch target that briefly reveals
 *   an auto-hiding exit pill on demand.
 */
@Composable
fun PureFocusFullscreenChrome(
    onExitPureFocus: () -> Unit,
    modifier: Modifier = Modifier
) {
    var showEntryHint by remember { mutableStateOf(true) }
    var showExitPill by remember { mutableStateOf(false) }
    var exitRevealTick by remember { mutableIntStateOf(0) }

    LaunchedEffect(Unit) {
        delay(PURE_FOCUS_HINT_DURATION_MS)
        showEntryHint = false
    }

    LaunchedEffect(exitRevealTick) {
        if (exitRevealTick > 0) {
            showExitPill = true
            delay(PURE_FOCUS_EXIT_PILL_DURATION_MS)
            showExitPill = false
        }
    }

    Box(modifier = modifier.fillMaxSize()) {
        // Brief auto-fading toast pill upon entry so users know how to exit without keeping chrome visible
        AnimatedVisibility(
            visible = showEntryHint,
            enter = fadeIn(animationSpec = tween(220)),
            exit = fadeOut(animationSpec = tween(420)),
            modifier = Modifier
                .align(Alignment.TopCenter)
                .displayCutoutPadding()
                .padding(top = 14.dp, start = 20.dp, end = 20.dp)
        ) {
            Surface(
                color = SapphireNightSurface.copy(alpha = 0.84f),
                shape = RoundedCornerShape(50),
                border = BorderStroke(1.dp, FrostedSkyLight.copy(alpha = 0.35f)),
                shadowElevation = 6.dp,
                modifier = Modifier.testTag("pure_focus_hint_pill")
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(
                        imageVector = Icons.Filled.CenterFocusStrong,
                        contentDescription = null,
                        tint = FrostedSkyLight,
                        modifier = Modifier.size(16.dp)
                    )
                    Text(
                        text = stringResource(R.string.player_pure_focus_hint),
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.Medium,
                        color = Color.White,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }

        // Discreet invisible corner tap target (48dp+) that reveals a temporary exit pill on demand
        val revealZoneDescription = stringResource(R.string.cd_pure_focus_reveal_exit)
        if (!showExitPill) {
            Box(
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .displayCutoutPadding()
                    .size(56.dp)
                    .semantics { contentDescription = revealZoneDescription }
                    .clickable(
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null,
                        role = Role.Button,
                        onClick = {
                            showEntryHint = false
                            exitRevealTick += 1
                        }
                    )
                    .testTag("pure_focus_reveal_exit_zone")
            )
        }

        // Auto-hiding exit pill shown ONLY when the user explicitly taps the top-right corner
        AnimatedVisibility(
            visible = showExitPill,
            enter = fadeIn(animationSpec = tween(180)),
            exit = fadeOut(animationSpec = tween(320)),
            modifier = Modifier
                .align(Alignment.TopEnd)
                .displayCutoutPadding()
                .padding(top = 12.dp, end = 14.dp)
        ) {
            Surface(
                onClick = onExitPureFocus,
                color = SapphireNightSurface.copy(alpha = 0.88f),
                shape = RoundedCornerShape(50),
                border = BorderStroke(1.dp, FrostedSkyLight.copy(alpha = 0.45f)),
                shadowElevation = 8.dp,
                modifier = Modifier
                    .defaultMinSize(minHeight = 48.dp)
                    .testTag("pure_focus_exit_button")
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(
                        imageVector = Icons.Filled.FullscreenExit,
                        contentDescription = stringResource(R.string.player_pure_focus_exit),
                        tint = Color.White,
                        modifier = Modifier.size(18.dp)
                    )
                    Text(
                        text = stringResource(R.string.player_pure_focus_exit),
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.SemiBold,
                        color = Color.White
                    )
                }
            }
        }
    }
}
