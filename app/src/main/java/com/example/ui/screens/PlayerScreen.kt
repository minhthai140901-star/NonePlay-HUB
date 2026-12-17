package com.example.ui.screens

import android.content.Intent
import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.displayCutoutPadding
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bedtime
import androidx.compose.material.icons.filled.CenterFocusStrong
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.Forward10
import androidx.compose.material.icons.filled.Headphones
import androidx.compose.material.icons.filled.Language
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PictureInPictureAlt
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Replay10
import androidx.compose.material.icons.filled.SkipNext
import androidx.compose.material.icons.filled.SkipPrevious
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material.icons.outlined.VideoLibrary
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.example.R
import com.example.data.model.CommentSortMode
import com.example.data.model.CommentsUiState
import com.example.data.model.LiveChatUiState
import com.example.data.model.PlayerPanelTab
import com.example.data.model.VideoItem
import com.example.data.prefs.ShieldSettings
import com.example.player.YouTubeUrlParser
import com.example.ui.PlayerMode
import com.example.ui.PlayerUiState
import com.example.ui.components.ChannelAvatar
import com.example.ui.components.CinemaVideoCard
import com.example.ui.components.CommentItemCard
import com.example.ui.components.CommentsHeaderControls
import com.example.ui.components.CommentsStatusSection
import com.example.ui.components.FloatingPlayerShortcutBubble
import com.example.ui.components.GlassIconButton
import com.example.ui.components.GlassSurfaceCard
import com.example.ui.components.LiveChatPanel
import com.example.ui.components.PlayerPanelTabBar
import com.example.ui.theme.CobaltBevelBright
import com.example.ui.theme.CobaltBevelDeep
import com.example.ui.theme.CobaltBevelMid
import com.example.ui.theme.FrostedSkyLight
import kotlinx.coroutines.launch
import java.util.Locale

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun PlayerScreenOverlay(
    playerState: PlayerUiState,
    shieldSettings: ShieldSettings,
    sessionBlockedCount: Int,
    savedVideoIds: Set<String>,
    videoSurfaceContent: @Composable (Modifier) -> Unit,
    onMinimize: () -> Unit,
    onClose: () -> Unit,
    onEnterPip: () -> Unit,
    onToggleSave: (VideoItem) -> Unit,
    onSwitchMode: (PlayerMode) -> Unit,
    onSelectSpeed: (Float) -> Unit,
    onToggleLoop: () -> Unit,
    onToggleAudioOnly: () -> Unit,
    onToggleAutoplay: (Boolean) -> Unit,
    onSeekBy: (Int) -> Unit,
    onTogglePlayPause: () -> Unit,
    onPlayPrevious: () -> Unit = {},
    onPlayNext: () -> Unit,
    onOpenQuickSettings: () -> Unit,
    onOpenEq: () -> Unit,
    onOpenSleepTimer: () -> Unit,
    onToggleFullscreen: () -> Unit,
    onEnterPureFocusMode: () -> Unit = {},
    onSelectRelated: (VideoItem) -> Unit,
    activePanelTab: PlayerPanelTab = PlayerPanelTab.UP_NEXT,
    commentsState: CommentsUiState = CommentsUiState(),
    liveChatState: LiveChatUiState = LiveChatUiState(),
    onSelectPanelTab: (PlayerPanelTab) -> Unit = {},
    onSelectCommentSort: (CommentSortMode) -> Unit = {},
    onRefreshComments: () -> Unit = {},
    onLoadMoreComments: () -> Unit = {},
    onToggleCommentReplies: (String) -> Unit = {},
    onToggleLiveChatPause: () -> Unit = {},
    onRefreshLiveChat: () -> Unit = {},
    externalDragOffsetY: Float = 0f,
    externalPinchScale: Float = 1f
) {
    val video = playerState.activeVideo ?: return
    val isSaved = video.id in savedVideoIds
    val context = LocalContext.current
    val coroutineScope = rememberCoroutineScope()

    var shortcutBubbleExpanded by remember { mutableStateOf(false) }
    val handleDragOffsetY = remember { Animatable(0f) }

    BackHandler(enabled = playerState.isExpanded) {
        when {
            shortcutBubbleExpanded -> shortcutBubbleExpanded = false
            playerState.isFullscreen -> onToggleFullscreen()
            else -> onMinimize()
        }
    }

    val latestOnMinimize by rememberUpdatedState(onMinimize)

    // Combine top-handle finger drag + live WebView video vertical drag for 1:1 bouncy shrink/zoom
    val combinedDownDragY = (handleDragOffsetY.value + externalDragOffsetY.coerceAtLeast(0f)).coerceAtLeast(0f)
    val downProgress = (combinedDownDragY / 520f).coerceIn(0f, 1f)
    val sheetScale = (1f - downProgress * 0.14f).coerceIn(0.86f, 1f)
    val sheetCornerDp = (downProgress * 28f).dp

    // Rubber-band zoom scale when swiping UP or 2-finger pinching on the video viewport
    val upwardZoomBoost = if (externalDragOffsetY < 0f) {
        ((-externalDragOffsetY) / 900f).coerceIn(0f, 0.14f)
    } else {
        0f
    }
    val liveViewportScale = (externalPinchScale + upwardZoomBoost).coerceIn(0.84f, 1.32f)

    Surface(
        modifier = Modifier
            .fillMaxSize()
            .graphicsLayer {
                translationY = combinedDownDragY
                scaleX = sheetScale
                scaleY = sheetScale
                clip = downProgress > 0.01f
                shape = RoundedCornerShape(sheetCornerDp)
            }
            .testTag("player_expanded_screen"),
        color = MaterialTheme.colorScheme.background
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
        ) {
        Column(
            modifier = Modifier.fillMaxSize()
        ) {
            // Slim top swipe-down drag zone with live 1:1 finger tracking + bouncy spring release
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .pointerInput(Unit) {
                        detectVerticalDragGestures(
                            onDragStart = {
                                coroutineScope.launch { handleDragOffsetY.stop() }
                            },
                            onVerticalDrag = { _, dragAmount ->
                                coroutineScope.launch {
                                    val next = (handleDragOffsetY.value + dragAmount).coerceIn(0f, 700f)
                                    handleDragOffsetY.snapTo(next)
                                }
                            },
                            onDragEnd = {
                                val currentOffset = handleDragOffsetY.value
                                coroutineScope.launch {
                                    if (currentOffset > 140f) {
                                        handleDragOffsetY.animateTo(
                                            targetValue = 420f,
                                            animationSpec = spring(
                                                dampingRatio = Spring.DampingRatioNoBouncy,
                                                stiffness = Spring.StiffnessMedium
                                            )
                                        )
                                        latestOnMinimize()
                                        handleDragOffsetY.snapTo(0f)
                                    } else {
                                        handleDragOffsetY.animateTo(
                                            targetValue = 0f,
                                            animationSpec = spring(
                                                dampingRatio = Spring.DampingRatioMediumBouncy,
                                                stiffness = Spring.StiffnessMediumLow
                                            )
                                        )
                                    }
                                }
                            },
                            onDragCancel = {
                                coroutineScope.launch {
                                    handleDragOffsetY.animateTo(
                                        targetValue = 0f,
                                        animationSpec = spring(
                                            dampingRatio = Spring.DampingRatioMediumBouncy,
                                            stiffness = Spring.StiffnessMediumLow
                                        )
                                    )
                                }
                            }
                        )
                    }
                    .padding(top = 6.dp, bottom = 6.dp),
                contentAlignment = Alignment.Center
            ) {
                Box(
                    modifier = Modifier
                        .size(width = 40.dp, height = 4.dp)
                        .clip(RoundedCornerShape(50))
                        .background(MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.4f))
                )
            }

            BoxWithConstraints(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .displayCutoutPadding()
            ) {
                val isTwoPaneLandscape = maxWidth >= 680.dp && maxWidth > maxHeight
                val maxPortraitVideoHeight = (maxHeight * 0.45f).coerceAtLeast(180.dp)

                val playerViewport: @Composable (Modifier) -> Unit = { viewportModifier ->
                    Box(
                        modifier = viewportModifier
                            .background(Color.Black)
                            .graphicsLayer {
                                scaleX = liveViewportScale
                                scaleY = liveViewportScale
                            }
                    ) {
                        videoSurfaceContent(Modifier.fillMaxSize())

                        if (playerState.audioOnlyMode) {
                            Box(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .background(Color(0xFF060C18))
                            ) {
                                AsyncImage(
                                    model = video.thumbnailUrl,
                                    contentDescription = video.title,
                                    contentScale = ContentScale.Crop,
                                    alpha = 0.35f,
                                    modifier = Modifier.fillMaxSize()
                                )
                                Box(
                                    modifier = Modifier
                                        .fillMaxSize()
                                        .background(
                                            Brush.radialGradient(
                                                listOf(
                                                    CobaltBevelBright.copy(alpha = 0.34f),
                                                    Color(0xE6060C18)
                                                )
                                            )
                                        )
                                )
                                Column(
                                    modifier = Modifier
                                        .fillMaxSize()
                                        .padding(16.dp),
                                    verticalArrangement = Arrangement.Center,
                                    horizontalAlignment = Alignment.CenterHorizontally
                                ) {
                                    Surface(
                                        color = Color(0xCC0D2849),
                                        shape = RoundedCornerShape(50),
                                        border = BorderStroke(1.dp, FrostedSkyLight.copy(alpha = 0.45f))
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 5.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                                        ) {
                                            Icon(
                                                imageVector = Icons.Filled.Headphones,
                                                contentDescription = null,
                                                tint = FrostedSkyLight,
                                                modifier = Modifier.size(16.dp)
                                            )
                                            Text(
                                                text = stringResource(R.string.player_audio_only_badge),
                                                style = MaterialTheme.typography.labelMedium,
                                                color = Color.White
                                            )
                                        }
                                    }
                                    Spacer(modifier = Modifier.height(14.dp))
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        GlassIconButton(
                                            icon = Icons.Filled.SkipPrevious,
                                            contentDescription = stringResource(R.string.action_previous_video),
                                            onClick = onPlayPrevious,
                                            enabled = playerState.canPlayPrevious,
                                            tileSize = 38.dp,
                                            iconSize = 21.dp,
                                            modifier = Modifier.testTag("audio_only_previous_button")
                                        )
                                        GlassIconButton(
                                            icon = Icons.Filled.Replay10,
                                            contentDescription = stringResource(R.string.action_rewind_10),
                                            onClick = { onSeekBy(-10) },
                                            tileSize = 42.dp,
                                            iconSize = 24.dp
                                        )
                                        GlassIconButton(
                                            icon = if (playerState.isPlaying) Icons.Filled.Pause else Icons.Filled.PlayArrow,
                                            contentDescription = stringResource(R.string.action_play_pause),
                                            onClick = onTogglePlayPause,
                                            selected = true,
                                            tileSize = 54.dp,
                                            iconSize = 30.dp
                                        )
                                        GlassIconButton(
                                            icon = Icons.Filled.Forward10,
                                            contentDescription = stringResource(R.string.action_forward_10),
                                            onClick = { onSeekBy(10) },
                                            tileSize = 42.dp,
                                            iconSize = 24.dp
                                        )
                                        GlassIconButton(
                                            icon = Icons.Filled.SkipNext,
                                            contentDescription = stringResource(R.string.action_next_video),
                                            onClick = onPlayNext,
                                            enabled = playerState.relatedVideos.isNotEmpty(),
                                            tileSize = 38.dp,
                                            iconSize = 21.dp,
                                            modifier = Modifier.testTag("audio_only_next_button")
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                val detailsAndUpNext: @Composable (Modifier) -> Unit = { listModifier ->
                    val effectivePanelTab = if (activePanelTab == PlayerPanelTab.LIVE_CHAT && !liveChatState.isActiveLiveStream) {
                        PlayerPanelTab.UP_NEXT
                    } else {
                        activePanelTab
                    }
                    if (effectivePanelTab == PlayerPanelTab.LIVE_CHAT) {
                        Column(modifier = listModifier) {
                            PlayerPanelTabBar(
                                activeTab = effectivePanelTab,
                                commentsCountText = commentsState.totalCountText,
                                isLiveChatAvailable = liveChatState.isAvailable,
                                isLiveChatReplay = liveChatState.isReplay,
                                onSelectTab = onSelectPanelTab
                            )
                            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.25f))
                            LiveChatPanel(
                                liveChatState = liveChatState,
                                onTogglePause = onToggleLiveChatPause,
                                onRefresh = onRefreshLiveChat,
                                onSwitchToComments = { onSelectPanelTab(PlayerPanelTab.COMMENTS) },
                                modifier = Modifier
                                    .weight(1f)
                                    .fillMaxWidth()
                            )
                        }
                    } else {
                    LazyColumn(
                        modifier = listModifier,
                        contentPadding = PaddingValues(bottom = 84.dp)
                    ) {
                        item(key = "video_details_header") {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(top = 12.dp, bottom = 12.dp)
                            ) {
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = 14.dp)
                                ) {
                                    Text(
                                        text = video.title,
                                        style = MaterialTheme.typography.titleLarge,
                                        color = MaterialTheme.colorScheme.onBackground,
                                        maxLines = 2,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    val meta = listOf(video.viewsText, video.publishedText)
                                        .filter { it.isNotBlank() }
                                        .joinToString(" • ")
                                    if (meta.isNotEmpty()) {
                                        Spacer(modifier = Modifier.height(4.dp))
                                        Text(
                                            text = meta,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }

                                    Spacer(modifier = Modifier.height(10.dp))

                                    // Channel Row + Quick Transport Strip (-10s / +10s / Next)
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                                            modifier = Modifier.weight(1f)
                                        ) {
                                            ChannelAvatar(
                                                channelName = video.channelName,
                                                avatarUrl = video.channelAvatarUrl,
                                                size = 38.dp
                                            )
                                            Text(
                                                text = video.channelName,
                                                style = MaterialTheme.typography.titleMedium,
                                                color = MaterialTheme.colorScheme.onBackground,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }

                                        Row(verticalAlignment = Alignment.CenterVertically) {
                                            GlassIconButton(
                                                icon = Icons.Filled.SkipPrevious,
                                                contentDescription = stringResource(R.string.action_previous_video),
                                                onClick = onPlayPrevious,
                                                selected = playerState.canPlayPrevious,
                                                enabled = playerState.canPlayPrevious,
                                                tileSize = 34.dp,
                                                iconSize = 19.dp,
                                                modifier = Modifier.testTag("player_previous_button")
                                            )
                                            GlassIconButton(
                                                icon = Icons.Filled.Replay10,
                                                contentDescription = stringResource(R.string.action_rewind_10),
                                                onClick = { onSeekBy(-10) },
                                                tileSize = 34.dp,
                                                iconSize = 18.dp,
                                                modifier = Modifier.testTag("player_rewind_10")
                                            )
                                            GlassIconButton(
                                                icon = Icons.Filled.Forward10,
                                                contentDescription = stringResource(R.string.action_forward_10),
                                                onClick = { onSeekBy(10) },
                                                tileSize = 34.dp,
                                                iconSize = 18.dp,
                                                modifier = Modifier.testTag("player_forward_10")
                                            )
                                            GlassIconButton(
                                                icon = Icons.Filled.SkipNext,
                                                contentDescription = stringResource(R.string.action_next_video),
                                                onClick = onPlayNext,
                                                selected = playerState.relatedVideos.isNotEmpty(),
                                                enabled = playerState.relatedVideos.isNotEmpty(),
                                                tileSize = 34.dp,
                                                iconSize = 19.dp,
                                                modifier = Modifier.testTag("player_next_button")
                                            )
                                        }
                                    }

                                    // Active Sleep Timer Banner
                                    val remainingSec = playerState.sleepTimerRemainingSeconds
                                    if (remainingSec != null) {
                                        Spacer(modifier = Modifier.height(8.dp))
                                        val formatted = String.format(Locale.US, "%02d:%02d", remainingSec / 60, remainingSec % 60)
                                        Surface(
                                            color = MaterialTheme.colorScheme.tertiaryContainer,
                                            shape = RoundedCornerShape(10.dp),
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(10.dp))
                                                .clickable(onClick = onOpenSleepTimer)
                                        ) {
                                            Row(
                                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Filled.Bedtime,
                                                    contentDescription = null,
                                                    tint = MaterialTheme.colorScheme.tertiary,
                                                    modifier = Modifier.size(18.dp)
                                                )
                                                Text(
                                                    text = stringResource(R.string.player_sleep_remaining, formatted),
                                                    style = MaterialTheme.typography.labelLarge,
                                                    color = MaterialTheme.colorScheme.onTertiaryContainer
                                                )
                                            }
                                        }
                                    }
                                }

                                Spacer(modifier = Modifier.height(12.dp))

                                // Frosted Sapphire Glass Clean Embed / Clean Web Switcher
                                GlassSurfaceCard(
                                    shape = RoundedCornerShape(14.dp),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = 14.dp)
                                ) {
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(4.dp),
                                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                                    ) {
                                        ModePillSegment(
                                            label = stringResource(R.string.player_mode_embed),
                                            icon = Icons.Outlined.VideoLibrary,
                                            selected = playerState.mode == PlayerMode.CLEAN_EMBED,
                                            onClick = { onSwitchMode(PlayerMode.CLEAN_EMBED) },
                                            modifier = Modifier
                                                .weight(1f)
                                                .testTag("mode_clean_embed")
                                        )
                                        ModePillSegment(
                                            label = stringResource(R.string.player_mode_web),
                                            icon = Icons.Filled.Language,
                                            selected = playerState.mode == PlayerMode.CLEAN_WEB,
                                            onClick = { onSwitchMode(PlayerMode.CLEAN_WEB) },
                                            modifier = Modifier
                                                .weight(1f)
                                                .testTag("mode_clean_web")
                                        )
                                    }
                                }
                            }

                            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))
                        }

                        stickyHeader(key = "player_panel_tabs") {
                            Column(modifier = Modifier.fillMaxWidth()) {
                                PlayerPanelTabBar(
                                    activeTab = effectivePanelTab,
                                    commentsCountText = commentsState.totalCountText,
                                    isLiveChatAvailable = liveChatState.isAvailable,
                                    isLiveChatReplay = liveChatState.isReplay,
                                    onSelectTab = onSelectPanelTab
                                )
                                HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.20f))
                            }
                        }

                        if (effectivePanelTab == PlayerPanelTab.UP_NEXT) {
                            // Up Next Header with YouTube-style Autoplay Toggle
                            item(key = "up_next_header") {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = 14.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text(
                                        text = stringResource(R.string.player_up_next),
                                        style = MaterialTheme.typography.titleMedium,
                                        color = MaterialTheme.colorScheme.onBackground,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.weight(1f, fill = false)
                                    )
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        if (playerState.isLoadingRelated) {
                                            LinearProgressIndicator(
                                                modifier = Modifier
                                                    .width(56.dp)
                                                    .clip(RoundedCornerShape(50)),
                                                color = MaterialTheme.colorScheme.primary
                                            )
                                        }
                                        Text(
                                            text = stringResource(R.string.autoplay_short),
                                            style = MaterialTheme.typography.labelMedium,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            maxLines = 1
                                        )
                                        Switch(
                                            checked = shieldSettings.autoplayNextEnabled,
                                            onCheckedChange = onToggleAutoplay,
                                            colors = SwitchDefaults.colors(
                                                checkedThumbColor = MaterialTheme.colorScheme.onPrimary,
                                                checkedTrackColor = MaterialTheme.colorScheme.primary
                                            ),
                                            modifier = Modifier.testTag("player_autoplay_switch")
                                        )
                                    }
                                }
                            }

                            items(
                                items = playerState.relatedVideos,
                                key = { it.id },
                                contentType = { "related_video" }
                            ) { related ->
                                CinemaVideoCard(
                                    video = related,
                                    isSaved = related.id in savedVideoIds,
                                    roundedCorners = isTwoPaneLandscape,
                                    onClick = { onSelectRelated(related) },
                                    onToggleSave = { onToggleSave(related) },
                                    modifier = if (isTwoPaneLandscape) Modifier.padding(horizontal = 12.dp) else Modifier
                                )
                            }
                        } else if (effectivePanelTab == PlayerPanelTab.COMMENTS) {
                            item(key = "comments_controls_header") {
                                CommentsHeaderControls(
                                    commentsState = commentsState,
                                    onSelectSort = onSelectCommentSort,
                                    onRefresh = onRefreshComments
                                )
                            }

                            items(
                                items = commentsState.comments,
                                key = { "comment_${it.id}" },
                                contentType = { "video_comment" }
                            ) { comment ->
                                CommentItemCard(
                                    comment = comment,
                                    onToggleReplies = onToggleCommentReplies
                                )
                            }

                            item(key = "comments_status_footer") {
                                CommentsStatusSection(
                                    commentsState = commentsState,
                                    onRetry = onRefreshComments,
                                    onLoadMore = onLoadMoreComments
                                )
                            }
                        }
                    }
                    }
                }

                if (isTwoPaneLandscape) {
                    Row(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(horizontal = 8.dp, vertical = 4.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .weight(0.56f)
                                .fillMaxHeight(),
                            contentAlignment = Alignment.Center
                        ) {
                            playerViewport(
                                Modifier
                                    .fillMaxWidth()
                                    .aspectRatio(16f / 9f)
                                    .clip(RoundedCornerShape(14.dp))
                            )
                        }
                        detailsAndUpNext(
                            Modifier
                                .weight(0.44f)
                                .fillMaxHeight()
                        )
                    }
                } else {
                    Column(modifier = Modifier.fillMaxSize()) {
                        playerViewport(
                            Modifier
                                .fillMaxWidth()
                                .heightIn(max = maxPortraitVideoHeight)
                                .aspectRatio(16f / 9f)
                        )
                        detailsAndUpNext(Modifier.fillMaxSize())
                    }
                }
            }

            // One-Handed Ergonomic Bottom Action Dock (easy thumb reach: Minimize, Shield, Quick Settings, Floating Window, Close)
            Surface(
                color = MaterialTheme.colorScheme.surface,
                tonalElevation = 4.dp,
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.fillMaxWidth()) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(1.dp)
                            .background(
                                Brush.horizontalGradient(
                                    listOf(
                                        Color.Transparent,
                                        FrostedSkyLight.copy(alpha = 0.45f),
                                        MaterialTheme.colorScheme.primary.copy(alpha = 0.45f),
                                        Color.Transparent
                                    )
                                )
                            )
                    )
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .pointerInput(Unit) {
                                var totalDragY = 0f
                                detectVerticalDragGestures(
                                    onDragStart = { totalDragY = 0f },
                                    onVerticalDrag = { _, dragAmount -> totalDragY += dragAmount },
                                    onDragEnd = {
                                        if (totalDragY > 75f) {
                                            latestOnMinimize()
                                        }
                                    }
                                )
                            }
                            .padding(horizontal = 8.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        GlassIconButton(
                            icon = Icons.Filled.ExpandMore,
                            contentDescription = stringResource(R.string.action_minimize),
                            onClick = onMinimize,
                            tileSize = 36.dp,
                            iconSize = 21.dp,
                            modifier = Modifier.testTag("player_minimize_button")
                        )

                        Row(verticalAlignment = Alignment.CenterVertically) {
                            GlassIconButton(
                                icon = Icons.Filled.CenterFocusStrong,
                                contentDescription = stringResource(R.string.player_pure_focus_mode),
                                onClick = onEnterPureFocusMode,
                                selected = playerState.isPureFocusMode,
                                accentColor = MaterialTheme.colorScheme.primary,
                                tileSize = 36.dp,
                                iconSize = 19.dp,
                                modifier = Modifier.testTag("player_pure_focus_button")
                            )
                            GlassIconButton(
                                icon = Icons.Filled.Tune,
                                contentDescription = stringResource(R.string.quick_settings_title),
                                onClick = onOpenQuickSettings,
                                accentColor = MaterialTheme.colorScheme.secondary,
                                tileSize = 36.dp,
                                iconSize = 19.dp,
                                modifier = Modifier.testTag("player_top_quick_settings_button")
                            )
                            GlassIconButton(
                                icon = Icons.Filled.PictureInPictureAlt,
                                contentDescription = stringResource(R.string.action_pip),
                                onClick = onEnterPip,
                                accentColor = MaterialTheme.colorScheme.primary,
                                tileSize = 36.dp,
                                iconSize = 19.dp,
                                modifier = Modifier.testTag("player_top_pip_button")
                            )
                            GlassIconButton(
                                icon = Icons.Filled.Close,
                                contentDescription = stringResource(R.string.action_close),
                                onClick = onClose,
                                accentColor = MaterialTheme.colorScheme.tertiary,
                                tileSize = 36.dp,
                                iconSize = 19.dp,
                                modifier = Modifier.testTag("player_close_button")
                            )
                        }
                    }
                }
            }
        }

            // Draggable One-Handed Floating Shortcut Bubble consolidating all player quick actions
            FloatingPlayerShortcutBubble(
                expanded = shortcutBubbleExpanded,
                onExpandedChange = { shortcutBubbleExpanded = it },
                isEqActive = shieldSettings.audioEq.enabled,
                isAudioOnly = playerState.audioOnlyMode,
                playbackSpeed = playerState.playbackSpeed,
                isSleepTimerActive = playerState.sleepTimerRemainingSeconds != null,
                isLooping = playerState.isLooping,
                isSaved = isSaved,
                onOpenQuickSettings = onOpenQuickSettings,
                onOpenEq = onOpenEq,
                onEnterPip = onEnterPip,
                onToggleAudioOnly = onToggleAudioOnly,
                onSelectSpeed = onSelectSpeed,
                onOpenSleepTimer = onOpenSleepTimer,
                onToggleLoop = onToggleLoop,
                onToggleSave = { onToggleSave(video) },
                onToggleFullscreen = onToggleFullscreen,
                isPureFocusMode = playerState.isPureFocusMode,
                onEnterPureFocusMode = onEnterPureFocusMode,
                onShare = {
                    runCatching {
                        val shareIntent = Intent(Intent.ACTION_SEND).apply {
                            type = "text/plain"
                            putExtra(
                                Intent.EXTRA_TEXT,
                                "${video.title}\n${YouTubeUrlParser.buildShareUrl(video.id)}"
                            )
                        }
                        val chooser = Intent.createChooser(shareIntent, video.title).apply {
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                        context.startActivity(chooser)
                    }
                },
                bubbleOpacityPercent = shieldSettings.shortcutBubbleOpacityPercent
            )
        }
    }
}

@Composable
private fun ModePillSegment(
    label: String,
    icon: ImageVector,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val segShape = RoundedCornerShape(10.dp)
    Box(
        modifier = modifier
            .clip(segShape)
            .then(
                if (selected) {
                    Modifier
                        .background(
                            Brush.linearGradient(
                                listOf(CobaltBevelBright, CobaltBevelMid, CobaltBevelDeep)
                            )
                        )
                        .border(
                            1.dp,
                            Brush.linearGradient(
                                listOf(Color.White.copy(alpha = 0.72f), FrostedSkyLight.copy(alpha = 0.35f))
                            ),
                            segShape
                        )
                } else {
                    Modifier.background(Color.Transparent)
                }
            )
            .clickable(onClick = onClick),
        contentAlignment = Alignment.Center
    ) {
        Row(
            modifier = Modifier.padding(vertical = 8.dp, horizontal = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                modifier = Modifier.size(15.dp),
                tint = if (selected) Color.White else MaterialTheme.colorScheme.onSurfaceVariant
            )
            Spacer(modifier = Modifier.width(6.dp))
            Text(
                text = label,
                style = MaterialTheme.typography.labelLarge,
                maxLines = 1,
                softWrap = false,
                overflow = TextOverflow.Ellipsis,
                color = if (selected) Color.White else MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}


@Composable
fun MiniPlayerBar(
    video: VideoItem,
    isPlaying: Boolean,
    onExpand: () -> Unit,
    onPlayPause: () -> Unit,
    onClose: () -> Unit,
    modifier: Modifier = Modifier
) {
    val latestOnExpand by rememberUpdatedState(onExpand)
    val latestOnClose by rememberUpdatedState(onClose)
    val coroutineScope = rememberCoroutineScope()
    val dragOffsetY = remember { Animatable(0f) }

    val upwardProgress = ((-dragOffsetY.value) / 220f).coerceIn(0f, 1f)
    val liveScale = 1f + upwardProgress * 0.05f
    val isDarkSurface = MaterialTheme.colorScheme.background.luminance() < 0.5f
    val miniShape = RoundedCornerShape(26.dp)

    Surface(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 14.dp, vertical = 4.dp)
            .graphicsLayer {
                translationY = dragOffsetY.value
                scaleX = liveScale
                scaleY = liveScale
            }
            .clip(miniShape)
            .background(
                Brush.verticalGradient(
                    if (isDarkSurface) {
                        listOf(
                            Color(0x52FFFFFF),
                            Color(0x66161E30),
                            Color(0x800C101C)
                        )
                    } else {
                        listOf(
                            Color(0xB8FFFFFF),
                            Color(0x8CF1F8FF),
                            Color(0xA6E2F0FF)
                        )
                    }
                )
            )
            .border(
                width = 1.dp,
                brush = Brush.verticalGradient(
                    listOf(
                        Color.White.copy(alpha = if (isDarkSurface) 0.48f else 0.95f),
                        FrostedSkyLight.copy(alpha = if (isDarkSurface) 0.22f else 0.55f),
                        Color.White.copy(alpha = if (isDarkSurface) 0.14f else 0.35f)
                    )
                ),
                shape = miniShape
            )
            .pointerInput(Unit) {
                detectVerticalDragGestures(
                    onDragStart = {
                        coroutineScope.launch { dragOffsetY.stop() }
                    },
                    onVerticalDrag = { _, dragAmount ->
                        coroutineScope.launch {
                            val next = (dragOffsetY.value + dragAmount).coerceIn(-240f, 160f)
                            dragOffsetY.snapTo(next)
                        }
                    },
                    onDragEnd = {
                        val offset = dragOffsetY.value
                        coroutineScope.launch {
                            if (offset < -64f) {
                                dragOffsetY.animateTo(
                                    targetValue = -160f,
                                    animationSpec = spring(
                                        dampingRatio = Spring.DampingRatioMediumBouncy,
                                        stiffness = Spring.StiffnessMedium
                                    )
                                )
                                latestOnExpand()
                                dragOffsetY.snapTo(0f)
                            } else if (offset > 85f) {
                                dragOffsetY.animateTo(
                                    targetValue = 160f,
                                    animationSpec = spring(
                                        dampingRatio = Spring.DampingRatioNoBouncy,
                                        stiffness = Spring.StiffnessMedium
                                    )
                                )
                                latestOnClose()
                                dragOffsetY.snapTo(0f)
                            } else {
                                dragOffsetY.animateTo(
                                    targetValue = 0f,
                                    animationSpec = spring(
                                        dampingRatio = Spring.DampingRatioMediumBouncy,
                                        stiffness = Spring.StiffnessMediumLow
                                    )
                                )
                            }
                        }
                    },
                    onDragCancel = {
                        coroutineScope.launch {
                            dragOffsetY.animateTo(
                                targetValue = 0f,
                                animationSpec = spring(
                                    dampingRatio = Spring.DampingRatioMediumBouncy,
                                    stiffness = Spring.StiffnessMediumLow
                                )
                            )
                        }
                    }
                )
            }
            .clickable(onClick = onExpand)
            .testTag("mini_player_bar"),
        color = Color.Transparent,
        shape = miniShape,
        tonalElevation = 0.dp
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            // Subtle iOS Liquid Glass top drag indicator pill
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 4.dp),
                contentAlignment = Alignment.Center
            ) {
                Box(
                    modifier = Modifier
                        .width(34.dp)
                        .height(3.dp)
                        .clip(CircleShape)
                        .background(Color.White.copy(alpha = if (isDarkSurface) 0.34f else 0.55f))
                )
            }
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(60.dp)
                    .padding(end = 6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    modifier = Modifier
                        .padding(start = 8.dp, top = 4.dp, bottom = 6.dp)
                        .width(78.dp)
                        .height(44.dp)
                        .clip(RoundedCornerShape(13.dp))
                        .background(Color(0xFF060C18))
                        .border(1.dp, Color.White.copy(alpha = 0.32f), RoundedCornerShape(13.dp)),
                    contentAlignment = Alignment.Center
                ) {
                    AsyncImage(
                        model = video.thumbnailUrl,
                        contentDescription = video.title,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize()
                    )
                }

                Spacer(modifier = Modifier.width(10.dp))

                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = video.title,
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = video.channelName,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                GlassIconButton(
                    icon = if (isPlaying) Icons.Filled.Pause else Icons.Filled.PlayArrow,
                    contentDescription = stringResource(R.string.action_play_pause),
                    onClick = onPlayPause,
                    selected = true,
                    tileSize = 34.dp,
                    iconSize = 18.dp,
                    modifier = Modifier.testTag("mini_player_play_pause")
                )

                GlassIconButton(
                    icon = Icons.Filled.Close,
                    contentDescription = stringResource(R.string.action_close),
                    onClick = onClose,
                    tileSize = 34.dp,
                    iconSize = 18.dp,
                    modifier = Modifier.testTag("mini_player_close_button")
                )
            }
        }
    }
}
