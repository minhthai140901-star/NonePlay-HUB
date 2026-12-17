package com.example.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Apps
import androidx.compose.material.icons.filled.Bedtime
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.CenterFocusStrong
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Equalizer
import androidx.compose.material.icons.filled.Fullscreen
import androidx.compose.material.icons.filled.Headphones
import androidx.compose.material.icons.filled.PictureInPictureAlt
import androidx.compose.material.icons.filled.Repeat
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Speed
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material.icons.outlined.BookmarkBorder
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.ui.theme.CobaltBevelBright
import com.example.ui.theme.CobaltBevelDeep
import com.example.ui.theme.CobaltBevelMid
import com.example.ui.theme.FrostIceBorder
import com.example.ui.theme.FrostIceSurface
import com.example.ui.theme.FrostedSkyLight
import com.example.ui.theme.SapphireNightBorder
import com.example.ui.theme.SapphireNightSurface
import kotlinx.coroutines.delay
import kotlin.math.roundToInt

internal const val SHORTCUT_BUBBLE_IDLE_FADE_DELAY_MS = 1500L

/**
 * Pure opacity math for the floating shortcut bubble:
 * - 0% = fully transparent (0f) when idle; 100% = fully solid (1f).
 * - Immediately brightens to 100% (1f) while the menu is expanded, being dragged,
 *   or within the post-interaction grace window.
 */
internal fun computeShortcutBubbleTargetAlpha(
    opacityPercent: Int,
    expanded: Boolean,
    isDragging: Boolean,
    isRecentlyInteracted: Boolean
): Float {
    if (expanded || isDragging || isRecentlyInteracted) return 1f
    return opacityPercent.coerceIn(0, 100) / 100f
}

/**
 * Draggable one-handed floating shortcut bubble for the video player.
 * Snaps magnetically to the nearest left/right edge for effortless thumb reach
 * and expands into a compact tactile 3x3 shortcut pad + instant speed selector.
 */
@Composable
fun FloatingPlayerShortcutBubble(
    expanded: Boolean,
    onExpandedChange: (Boolean) -> Unit,
    isEqActive: Boolean,
    isAudioOnly: Boolean,
    playbackSpeed: Float,
    isSleepTimerActive: Boolean,
    isLooping: Boolean,
    isSaved: Boolean,
    onOpenQuickSettings: () -> Unit,
    onOpenEq: () -> Unit,
    onEnterPip: () -> Unit,
    onToggleAudioOnly: () -> Unit,
    onSelectSpeed: (Float) -> Unit,
    onOpenSleepTimer: () -> Unit,
    onToggleLoop: () -> Unit,
    onToggleSave: () -> Unit,
    onToggleFullscreen: () -> Unit,
    onShare: () -> Unit,
    isPureFocusMode: Boolean = false,
    onEnterPureFocusMode: () -> Unit = {},
    bubbleOpacityPercent: Int = 100,
    modifier: Modifier = Modifier
) {
    val isDark = MaterialTheme.colorScheme.background.luminance() < 0.5f
    val density = LocalDensity.current

    val activeFeatureCount = remember(
        isEqActive, isAudioOnly, playbackSpeed, isSleepTimerActive, isLooping, isSaved
    ) {
        listOf(
            isEqActive,
            isAudioOnly,
            playbackSpeed != 1.0f,
            isSleepTimerActive,
            isLooping,
            isSaved
        ).count { it }
    }

    var dockedRight by remember { mutableStateOf(true) }
    var isDragging by remember { mutableStateOf(false) }
    var dragX by remember { mutableFloatStateOf(0f) }
    // Normalized vertical anchor (0f = top safe zone, 1f = bottom safe zone); default low-right thumb zone
    var verticalFraction by remember { mutableFloatStateOf(0.84f) }
    var isRecentlyInteracted by remember { mutableStateOf(false) }
    var interactionTick by remember { mutableIntStateOf(0) }

    fun markBubbleInteracted() {
        isRecentlyInteracted = true
        interactionTick += 1
    }

    // Keep bubble at 100% opacity briefly after closing menu or finishing drag, then smoothly fade back
    LaunchedEffect(interactionTick, expanded, isDragging) {
        if (expanded || isDragging) {
            isRecentlyInteracted = true
        } else if (isRecentlyInteracted) {
            delay(SHORTCUT_BUBBLE_IDLE_FADE_DELAY_MS)
            isRecentlyInteracted = false
        }
    }

    val targetBubbleAlpha = computeShortcutBubbleTargetAlpha(
        opacityPercent = bubbleOpacityPercent,
        expanded = expanded,
        isDragging = isDragging,
        isRecentlyInteracted = isRecentlyInteracted
    )
    val animatedBubbleAlpha by animateFloatAsState(
        targetValue = targetBubbleAlpha,
        animationSpec = tween(durationMillis = if (targetBubbleAlpha >= 0.99f) 140 else 320),
        label = "shortcut_bubble_alpha"
    )

    BoxWithConstraints(modifier = modifier.fillMaxSize()) {
        val bubbleSize = 56.dp
        val edgeMargin = 14.dp
        val topSafeMargin = 16.dp
        val bottomSafeMargin = 78.dp // Clears the bottom player action dock cleanly

        val maxWidthPx = with(density) { maxWidth.toPx() }
        val maxHeightPx = with(density) { maxHeight.toPx() }
        val bubbleSizePx = with(density) { bubbleSize.toPx() }
        val edgeMarginPx = with(density) { edgeMargin.toPx() }
        val topSafePx = with(density) { topSafeMargin.toPx() }
        val bottomSafePx = with(density) { bottomSafeMargin.toPx() }

        val minX = edgeMarginPx
        val maxX = (maxWidthPx - bubbleSizePx - edgeMarginPx).coerceAtLeast(minX)
        val minY = topSafePx
        val maxY = (maxHeightPx - bubbleSizePx - bottomSafePx).coerceAtLeast(minY)

        val targetX = if (isDragging) {
            dragX.coerceIn(minX, maxX)
        } else {
            if (dockedRight) maxX else minX
        }
        val targetY = (minY + (maxY - minY) * verticalFraction).coerceIn(minY, maxY)

        val animatedX by animateFloatAsState(
            targetValue = targetX,
            animationSpec = spring(
                dampingRatio = Spring.DampingRatioMediumBouncy,
                stiffness = Spring.StiffnessMediumLow
            ),
            label = "shortcut_bubble_x"
        )
        val animatedY by animateFloatAsState(
            targetValue = targetY,
            animationSpec = spring(
                dampingRatio = Spring.DampingRatioNoBouncy,
                stiffness = Spring.StiffnessMedium
            ),
            label = "shortcut_bubble_y"
        )

        // Tap-outside dismiss scrim when menu is open
        AnimatedVisibility(
            visible = expanded,
            enter = fadeIn(),
            exit = fadeOut()
        ) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color.Black.copy(alpha = 0.32f))
                    .clickable(
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null,
                        onClick = { onExpandedChange(false) }
                    )
            )
        }

        // Expanded One-Handed Floating Shortcut Pad anchored neatly above the bottom dock on the docked side
        AnimatedVisibility(
            visible = expanded,
            enter = fadeIn() + scaleIn(
                initialScale = 0.86f,
                transformOrigin = TransformOrigin(if (dockedRight) 0.92f else 0.08f, 0.95f)
            ),
            exit = fadeOut() + scaleOut(
                targetScale = 0.86f,
                transformOrigin = TransformOrigin(if (dockedRight) 0.92f else 0.08f, 0.95f)
            ),
            modifier = Modifier
                .align(if (dockedRight) Alignment.BottomEnd else Alignment.BottomStart)
                .padding(
                    top = topSafeMargin,
                    start = 14.dp,
                    end = 14.dp,
                    bottom = bottomSafeMargin + bubbleSize + 10.dp
                )
        ) {
            val panelShape = RoundedCornerShape(26.dp)
            val panelBg = if (isDark) Color(0xCC0E1320) else Color(0xE8FAFDFF)
            val panelBorder = if (isDark) Color.White.copy(alpha = 0.24f) else Color.White.copy(alpha = 0.94f)

            Surface(
                shape = panelShape,
                color = panelBg,
                border = BorderStroke(
                    width = 1.dp,
                    brush = Brush.verticalGradient(
                        listOf(
                            Color.White.copy(alpha = if (isDark) 0.46f else 0.96f),
                            FrostedSkyLight.copy(alpha = if (isDark) 0.20f else 0.50f),
                            panelBorder
                        )
                    )
                ),
                shadowElevation = 16.dp,
                modifier = Modifier
                    .widthIn(max = 324.dp)
                    .fillMaxWidth()
                    .testTag("player_shortcut_menu")
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .verticalScroll(rememberScrollState())
                        .padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    // Header
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = stringResource(R.string.shortcut_bubble_title),
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                text = stringResource(R.string.shortcut_bubble_drag_hint),
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        GlassIconButton(
                            icon = Icons.Filled.Close,
                            contentDescription = stringResource(R.string.shortcut_bubble_close_cd),
                            onClick = { onExpandedChange(false) },
                            tileSize = 32.dp,
                            iconSize = 17.dp
                        )
                    }

                    // Row 1: Display & Volume | Sound | Mini Window
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        ShortcutTile(
                            icon = Icons.Filled.Tune,
                            label = stringResource(R.string.quick_settings_short),
                            highlighted = false,
                            onClick = {
                                onExpandedChange(false)
                                onOpenQuickSettings()
                            },
                            modifier = Modifier
                                .weight(1f)
                                .testTag("player_quick_settings_chip")
                        )
                        ShortcutTile(
                            icon = Icons.Filled.Equalizer,
                            label = stringResource(R.string.eq_short_label),
                            highlighted = isEqActive,
                            onClick = {
                                onExpandedChange(false)
                                onOpenEq()
                            },
                            modifier = Modifier
                                .weight(1f)
                                .testTag("player_eq_button")
                        )
                        ShortcutTile(
                            icon = Icons.Filled.PictureInPictureAlt,
                            label = stringResource(R.string.pip_short_label),
                            highlighted = false,
                            onClick = {
                                onExpandedChange(false)
                                onEnterPip()
                            },
                            modifier = Modifier
                                .weight(1f)
                                .testTag("player_pip_chip")
                        )
                    }

                    // Row 2: Audio Only | Sleep Timer | Loop
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        ShortcutTile(
                            icon = if (isAudioOnly) Icons.Filled.Videocam else Icons.Filled.Headphones,
                            label = stringResource(
                                if (isAudioOnly) R.string.action_video_mode
                                else R.string.action_audio_only
                            ),
                            highlighted = isAudioOnly,
                            onClick = onToggleAudioOnly,
                            modifier = Modifier
                                .weight(1f)
                                .testTag("player_audio_only_button")
                        )
                        ShortcutTile(
                            icon = Icons.Filled.Bedtime,
                            label = stringResource(R.string.player_sleep_timer),
                            highlighted = isSleepTimerActive,
                            onClick = {
                                onExpandedChange(false)
                                onOpenSleepTimer()
                            },
                            modifier = Modifier
                                .weight(1f)
                                .testTag("player_timer_button")
                        )
                        ShortcutTile(
                            icon = Icons.Filled.Repeat,
                            label = stringResource(if (isLooping) R.string.player_loop_on else R.string.player_loop_off),
                            highlighted = isLooping,
                            onClick = onToggleLoop,
                            modifier = Modifier
                                .weight(1f)
                                .testTag("player_loop_button")
                        )
                    }

                    // Row 3: Save | Fullscreen | Share
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        ShortcutTile(
                            icon = if (isSaved) Icons.Filled.Bookmark else Icons.Outlined.BookmarkBorder,
                            label = stringResource(if (isSaved) R.string.action_saved else R.string.action_save),
                            highlighted = isSaved,
                            onClick = onToggleSave,
                            modifier = Modifier
                                .weight(1f)
                                .testTag("player_save_button")
                        )
                        ShortcutTile(
                            icon = Icons.Filled.Fullscreen,
                            label = stringResource(R.string.action_fullscreen),
                            highlighted = false,
                            onClick = {
                                onExpandedChange(false)
                                onToggleFullscreen()
                            },
                            modifier = Modifier
                                .weight(1f)
                                .testTag("player_fullscreen_button")
                        )
                        ShortcutTile(
                            icon = Icons.Filled.Share,
                            label = stringResource(R.string.action_share),
                            highlighted = false,
                            onClick = {
                                onExpandedChange(false)
                                onShare()
                            },
                            modifier = Modifier
                                .weight(1f)
                                .testTag("player_share_button")
                        )
                    }

                    // 1-Tap Absolute Focus Fullscreen (Video-only, zero secondary buttons or suggestions)
                    val focusShape = RoundedCornerShape(15.dp)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 52.dp)
                            .clip(focusShape)
                            .background(
                                Brush.linearGradient(
                                    listOf(CobaltBevelBright, CobaltBevelMid, CobaltBevelDeep)
                                )
                            )
                            .border(
                                width = 1.dp,
                                brush = Brush.linearGradient(
                                    listOf(Color.White.copy(alpha = 0.72f), FrostedSkyLight.copy(alpha = 0.42f))
                                ),
                                shape = focusShape
                            )
                            .clickable(role = Role.Button) {
                                onExpandedChange(false)
                                onEnterPureFocusMode()
                            }
                            .padding(horizontal = 12.dp, vertical = 9.dp)
                            .testTag("player_shortcut_pure_focus_button"),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.CenterFocusStrong,
                            contentDescription = stringResource(R.string.player_pure_focus_mode),
                            tint = Color.White,
                            modifier = Modifier.size(20.dp)
                        )
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = stringResource(R.string.player_pure_focus_mode),
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.Bold,
                                color = Color.White,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = stringResource(R.string.player_pure_focus_desc),
                                style = MaterialTheme.typography.labelSmall,
                                color = Color.White.copy(alpha = 0.86f),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }

                    // Instant 1-tap Speed Selector Bar (0.5x..3x) + Smooth Drag Slider
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(14.dp))
                            .background(
                                MaterialTheme.colorScheme.surfaceVariant.copy(alpha = if (isDark) 0.45f else 0.72f)
                            )
                            .padding(horizontal = 8.dp, vertical = 7.dp)
                            .testTag("player_speed_button"),
                        verticalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        val displaySpeed = remember(playbackSpeed) {
                            val r = (playbackSpeed.coerceIn(0.25f, 3.0f) * 20f).roundToInt() / 20f
                            if (kotlin.math.abs(r - r.roundToInt()) < 0.01f) "${r.roundToInt()}x" else "${r}x"
                        }
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 2.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.Speed,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(15.dp)
                                )
                                Text(
                                    text = "${stringResource(R.string.player_speed)} • $displaySpeed",
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.SemiBold,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                            }
                            if (kotlin.math.abs(playbackSpeed - 1.0f) > 0.02f) {
                                Text(
                                    text = "1x",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(6.dp))
                                        .clickable { onSelectSpeed(1.0f) }
                                        .padding(horizontal = 6.dp, vertical = 2.dp)
                                )
                            }
                        }

                        Slider(
                            value = playbackSpeed.coerceIn(0.25f, 3.0f),
                            onValueChange = { raw ->
                                val snapped = ((raw.coerceIn(0.25f, 3.0f) * 20f).roundToInt() / 20f)
                                onSelectSpeed(snapped)
                            },
                            valueRange = 0.25f..3.0f,
                            colors = SliderDefaults.colors(
                                thumbColor = CobaltBevelBright,
                                activeTrackColor = CobaltBevelMid
                            ),
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(26.dp)
                                .testTag("bubble_speed_slider")
                        )

                        listOf(
                            listOf(0.5f, 0.75f, 1.0f, 1.25f),
                            listOf(1.5f, 2.0f, 2.5f, 3.0f)
                        ).forEach { speedRow ->
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                speedRow.forEach { spd ->
                                    val selected = kotlin.math.abs(spd - playbackSpeed) < 0.03f
                                    val pillShape = RoundedCornerShape(10.dp)
                                    val label = when (spd) {
                                        1.0f -> "1x"
                                        2.0f -> "2x"
                                        3.0f -> "3x"
                                        else -> "${spd}x"
                                    }
                                    Box(
                                        modifier = Modifier
                                            .weight(1f)
                                            .heightIn(min = 32.dp)
                                            .clip(pillShape)
                                            .background(
                                                if (selected) {
                                                    Brush.linearGradient(
                                                        listOf(CobaltBevelBright, CobaltBevelMid, CobaltBevelDeep)
                                                    )
                                                } else {
                                                    Brush.linearGradient(
                                                        listOf(
                                                            Color.Transparent,
                                                            Color.Transparent
                                                        )
                                                    )
                                                }
                                            )
                                            .clickable(role = Role.Button) { onSelectSpeed(spd) },
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(
                                            text = label,
                                            style = MaterialTheme.typography.labelSmall,
                                            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                            color = if (selected) Color.White else MaterialTheme.colorScheme.onSurfaceVariant,
                                            maxLines = 1
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // Draggable Floating 3D Cobalt Shortcut Bubble Orb
        Box(
            modifier = Modifier
                .offset { IntOffset(animatedX.roundToInt(), animatedY.roundToInt()) }
                .size(bubbleSize)
                .pointerInput(maxWidthPx, maxHeightPx) {
                    detectDragGestures(
                        onDragStart = {
                            isDragging = true
                            markBubbleInteracted()
                            dragX = if (dockedRight) maxX else minX
                        },
                        onDragEnd = {
                            isDragging = false
                            markBubbleInteracted()
                            dockedRight = (dragX + bubbleSizePx / 2f) >= (maxWidthPx / 2f)
                        },
                        onDragCancel = {
                            isDragging = false
                            markBubbleInteracted()
                        },
                        onDrag = { change, dragAmount ->
                            change.consume()
                            dragX = (dragX + dragAmount.x).coerceIn(minX, maxX)
                            val yRange = (maxY - minY).coerceAtLeast(1f)
                            val currentY = minY + yRange * verticalFraction
                            val nextY = (currentY + dragAmount.y).coerceIn(minY, maxY)
                            verticalFraction = ((nextY - minY) / yRange).coerceIn(0f, 1f)
                        }
                    )
                }
        ) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .graphicsLayer { alpha = animatedBubbleAlpha }
                    .shadow(
                        elevation = (14f * animatedBubbleAlpha).dp,
                        shape = CircleShape,
                        ambientColor = CobaltBevelBright.copy(alpha = 0.40f),
                        spotColor = Color.Black.copy(alpha = 0.55f)
                    )
                    .clip(CircleShape)
                    .background(
                        Brush.radialGradient(
                            if (isDark) {
                                listOf(
                                    Color.White.copy(alpha = 0.40f),
                                    CobaltBevelBright.copy(alpha = 0.24f),
                                    Color(0x480A142C)
                                )
                            } else {
                                listOf(
                                    Color.White.copy(alpha = 0.84f),
                                    FrostedSkyLight.copy(alpha = 0.44f),
                                    CobaltBevelMid.copy(alpha = 0.26f)
                                )
                            }
                        )
                    )
                    .border(
                        width = 1.3.dp,
                        brush = Brush.verticalGradient(
                            listOf(
                                Color.White.copy(alpha = if (isDark) 0.78f else 0.98f),
                                FrostedSkyLight.copy(alpha = if (isDark) 0.38f else 0.62f),
                                Color.White.copy(alpha = if (isDark) 0.28f else 0.50f)
                            )
                        ),
                        shape = CircleShape
                    )
                    .clickable(
                        role = Role.Button,
                        onClickLabel = stringResource(
                            if (expanded) R.string.shortcut_bubble_close_cd else R.string.shortcut_bubble_cd
                        ),
                        onClick = {
                            markBubbleInteracted()
                            onExpandedChange(!expanded)
                        }
                    )
                    .testTag("player_shortcut_bubble"),
                contentAlignment = Alignment.Center
            ) {
                // Curved wet-mirror specular crescent
                Box(
                    modifier = Modifier
                        .align(Alignment.TopCenter)
                        .padding(top = 3.dp)
                        .fillMaxWidth(0.68f)
                        .height(18.dp)
                        .clip(CircleShape)
                        .background(
                            Brush.verticalGradient(
                                listOf(
                                    Color.White.copy(alpha = if (isDark) 0.52f else 0.78f),
                                    Color.Transparent
                                )
                            )
                        )
                )
                Icon(
                    imageVector = if (expanded) Icons.Filled.Close else Icons.Filled.Apps,
                    contentDescription = stringResource(
                        if (expanded) R.string.shortcut_bubble_close_cd else R.string.shortcut_bubble_cd
                    ),
                    tint = if (isDark) Color.White else CobaltBevelDeep,
                    modifier = Modifier.size(25.dp)
                )
            }

            // Active enhancement badge count on top corner when collapsed
            if (!expanded && activeFeatureCount > 0) {
                Box(
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .graphicsLayer { alpha = animatedBubbleAlpha }
                        .size(20.dp)
                        .clip(CircleShape)
                        .background(
                            Brush.linearGradient(listOf(CobaltBevelBright, CobaltBevelDeep))
                        )
                        .border(1.4.dp, Color.White.copy(alpha = 0.9f), CircleShape),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = activeFeatureCount.toString(),
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.ExtraBold,
                        color = Color.White
                    )
                }
            }
        }
    }
}

@Composable
private fun ShortcutTile(
    icon: ImageVector,
    label: String,
    highlighted: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val isDark = MaterialTheme.colorScheme.background.luminance() < 0.5f
    val shape = RoundedCornerShape(16.dp)

    val borderBrush = if (highlighted) {
        Brush.linearGradient(listOf(Color.White.copy(alpha = 0.78f), FrostedSkyLight.copy(alpha = 0.45f)))
    } else {
        Brush.linearGradient(
            listOf(
                if (isDark) Color.White.copy(alpha = 0.16f) else Color.White.copy(alpha = 0.92f),
                if (isDark) SapphireNightBorder else FrostIceBorder
            )
        )
    }

    Box(
        modifier = modifier
            .heightIn(min = 58.dp)
            .clip(shape)
            .background(
                if (highlighted) {
                    Brush.linearGradient(listOf(CobaltBevelBright, CobaltBevelMid, CobaltBevelDeep))
                } else {
                    Brush.linearGradient(
                        listOf(
                            MaterialTheme.colorScheme.surfaceVariant.copy(alpha = if (isDark) 0.55f else 0.75f),
                            MaterialTheme.colorScheme.surfaceVariant.copy(alpha = if (isDark) 0.35f else 0.55f)
                        )
                    )
                }
            )
            .border(1.dp, borderBrush, shape)
            .clickable(role = Role.Button, onClick = onClick)
            .padding(horizontal = 6.dp, vertical = 9.dp),
        contentAlignment = Alignment.Center
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            Icon(
                imageVector = icon,
                contentDescription = label,
                tint = if (highlighted) Color.White else MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(21.dp)
            )
            Spacer(modifier = Modifier.height(5.dp))
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                fontWeight = if (highlighted) FontWeight.Bold else FontWeight.Medium,
                color = if (highlighted) Color.White else MaterialTheme.colorScheme.onSurface,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                textAlign = TextAlign.Center
            )
        }
    }
}
