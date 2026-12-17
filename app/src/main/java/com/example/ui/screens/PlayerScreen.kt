package com.example.ui.screens

import android.content.Intent
import androidx.activity.compose.BackHandler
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
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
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
    onRefreshLiveChat: () -> Unit = {}
) {
    val video = playerState.activeVideo ?: return
    val isSaved = video.id in savedVideoIds
    val context = LocalContext.current

    var shortcutBubbleExpanded by remember { mutableStateOf(false) }

    BackHandler(enabled = playerState.isExpanded) {
        when {
            shortcutBubbleExpanded -> shortcutBubbleExpanded = false
            playerState.isFullscreen -> onToggleFullscreen()
            else -> onMinimize()
        }
    }

    val latestOnMinimize by rememberUpdatedState(onMinimize)

    Surface(
        modifier = Modifier
            .fillMaxSize()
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
            // Slim top swipe-down drag zone so video starts cleanly near top without hard-to-reach buttons
            Box(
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
                    .padding(top = 6.dp, bottom = 6.dp),
                contentAlignment = Alignment.Center
            ) {
                Box(
                    modifier = Modifier
                        .size(width = 38.dp, height = 4.dp)
                        .clip(RoundedCornerShape(50))
                        .background(MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.35f))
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
                        modifier = viewportModifier.background(Color.Black)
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
                                            Box(
                                                modifier = Modifier
                                                    .size(38.dp)
                                                    .clip(RoundedCornerShape(12.dp))
                                                    .background(
                                                        Brush.linearGradient(
                                                            listOf(
                                                                CobaltBevelBright.copy(alpha = 0.34f),
                                                                CobaltBevelMid.copy(alpha = 0.20f)
                                                            )
                                                        )
                                                    )
                                                    .border(
                                                        1.dp,
                                                        FrostedSkyLight.copy(alpha = 0.45f),
                                                        RoundedCornerShape(12.dp)
                                                    ),
                                                contentAlignment = Alignment.Center
                                            ) {
                                                Text(
                                                    text = video.channelName.take(1).uppercase(),
                                                    style = MaterialTheme.typography.titleMedium,
                                                    color = MaterialTheme.colorScheme.primary
                                                )
                                            }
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

    Surface(
        modifier = modifier
            .fillMaxWidth()
            .pointerInput(Unit) {
                var totalDragY = 0f
                detectVerticalDragGestures(
                    onDragStart = { totalDragY = 0f },
                    onVerticalDrag = { _, dragAmount -> totalDragY += dragAmount },
                    onDragEnd = {
                        if (totalDragY < -60f) {
                            latestOnExpand()
                        } else if (totalDragY > 90f) {
                            latestOnClose()
                        }
                    }
                )
            }
            .clickable(onClick = onExpand)
            .testTag("mini_player_bar"),
        color = MaterialTheme.colorScheme.surfaceContainer,
        tonalElevation = 4.dp
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(2.dp)
                    .background(
                        Brush.horizontalGradient(
                            listOf(
                                CobaltBevelDeep,
                                CobaltBevelBright,
                                MaterialTheme.colorScheme.secondary
                            )
                        )
                    )
            )
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(62.dp)
                    .padding(end = 4.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    modifier = Modifier
                        .padding(start = 8.dp, top = 5.dp, bottom = 5.dp)
                        .width(92.dp)
                        .height(52.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(Color(0xFF060C18))
                        .border(1.dp, FrostedSkyLight.copy(alpha = 0.35f), RoundedCornerShape(10.dp)),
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
