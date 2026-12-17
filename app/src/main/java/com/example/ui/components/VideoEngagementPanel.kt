package com.example.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.PlaylistPlay
import androidx.compose.material.icons.filled.ChatBubbleOutline
import androidx.compose.material.icons.filled.CommentsDisabled
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Forum
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.PushPin
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.ThumbUp
import androidx.compose.material.icons.filled.Verified
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.example.R
import com.example.data.model.ChatAuthorBadge
import com.example.data.model.CommentSortMode
import com.example.data.model.CommentsUiState
import com.example.data.model.LiveChatMessage
import com.example.data.model.LiveChatUiState
import com.example.data.model.PlayerPanelTab
import com.example.data.model.VideoComment
import com.example.ui.theme.CobaltBevelBright
import com.example.ui.theme.CobaltBevelDeep
import com.example.ui.theme.CobaltBevelMid
import com.example.ui.theme.FrostedSkyLight
import kotlinx.coroutines.launch

private val LivePulseRed = Color(0xFFFF4B5C)
private val SuperChatGold = Color(0xFFFFB300)
private val MemberEmerald = Color(0xFF10B981)

@Composable
fun PlayerPanelTabBar(
    activeTab: PlayerPanelTab,
    commentsCountText: String,
    isLiveChatAvailable: Boolean,
    isLiveChatReplay: Boolean,
    onSelectTab: (PlayerPanelTab) -> Unit,
    modifier: Modifier = Modifier
) {
    val showLiveChatTab = isLiveChatAvailable && !isLiveChatReplay
    Surface(
        color = MaterialTheme.colorScheme.background,
        modifier = modifier.fillMaxWidth()
    ) {
        GlassSurfaceCard(
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 8.dp)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(4.dp),
                horizontalArrangement = Arrangement.spacedBy(4.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                PlayerTabSegment(
                    label = stringResource(R.string.player_tab_up_next),
                    icon = Icons.AutoMirrored.Filled.PlaylistPlay,
                    selected = activeTab == PlayerPanelTab.UP_NEXT || (!showLiveChatTab && activeTab == PlayerPanelTab.LIVE_CHAT),
                    badgeText = null,
                    showLiveDot = false,
                    liveDotColor = LivePulseRed,
                    onClick = { onSelectTab(PlayerPanelTab.UP_NEXT) },
                    modifier = Modifier
                        .weight(1f)
                        .testTag("player_tab_up_next")
                )
                PlayerTabSegment(
                    label = stringResource(R.string.player_tab_comments),
                    icon = Icons.Filled.ChatBubbleOutline,
                    selected = activeTab == PlayerPanelTab.COMMENTS,
                    badgeText = commentsCountText.takeIf { it.isNotBlank() && it.length <= 7 },
                    showLiveDot = false,
                    liveDotColor = LivePulseRed,
                    onClick = { onSelectTab(PlayerPanelTab.COMMENTS) },
                    modifier = Modifier
                        .weight(1f)
                        .testTag("player_tab_comments")
                )
                if (showLiveChatTab) {
                    PlayerTabSegment(
                        label = stringResource(R.string.player_tab_live_chat),
                        icon = Icons.Filled.Forum,
                        selected = activeTab == PlayerPanelTab.LIVE_CHAT,
                        badgeText = null,
                        showLiveDot = true,
                        liveDotColor = LivePulseRed,
                        onClick = { onSelectTab(PlayerPanelTab.LIVE_CHAT) },
                        modifier = Modifier
                            .weight(1f)
                            .testTag("player_tab_live_chat")
                    )
                }
            }
        }
    }
}

@Composable
private fun PlayerTabSegment(
    label: String,
    icon: ImageVector,
    selected: Boolean,
    badgeText: String?,
    showLiveDot: Boolean,
    liveDotColor: Color,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val segShape = RoundedCornerShape(10.dp)
    Box(
        modifier = modifier
            .defaultMinSize(minHeight = 48.dp)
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
            .clickable(role = Role.Tab, onClick = onClick)
            .padding(horizontal = 6.dp, vertical = 8.dp),
        contentAlignment = Alignment.Center
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Box(contentAlignment = Alignment.TopEnd) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    modifier = Modifier.size(16.dp),
                    tint = if (selected) Color.White else MaterialTheme.colorScheme.onSurfaceVariant
                )
                if (showLiveDot) {
                    Box(
                        modifier = Modifier
                            .size(7.dp)
                            .clip(CircleShape)
                            .background(liveDotColor)
                            .border(1.dp, MaterialTheme.colorScheme.surface, CircleShape)
                    )
                }
            }
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                maxLines = 1,
                softWrap = false,
                overflow = TextOverflow.Ellipsis,
                color = if (selected) Color.White else MaterialTheme.colorScheme.onSurfaceVariant
            )
            if (!badgeText.isNullOrBlank()) {
                Text(
                    text = badgeText,
                    style = MaterialTheme.typography.labelSmall,
                    maxLines = 1,
                    softWrap = false,
                    color = if (selected) Color.White.copy(alpha = 0.88f) else MaterialTheme.colorScheme.primary
                )
            }
        }
    }
}

@Composable
fun CommentsHeaderControls(
    commentsState: CommentsUiState,
    onSelectSort: (CommentSortMode) -> Unit,
    onRefresh: () -> Unit,
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 14.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            GlassPill(
                label = stringResource(R.string.comments_sort_top),
                selected = commentsState.sortMode == CommentSortMode.TOP,
                onClick = { onSelectSort(CommentSortMode.TOP) },
                modifier = Modifier
                    .defaultMinSize(minHeight = 48.dp)
                    .testTag("comments_sort_top")
            )
            if (commentsState.newestContinuation != null || commentsState.sortMode == CommentSortMode.NEWEST) {
                GlassPill(
                    label = stringResource(R.string.comments_sort_newest),
                    selected = commentsState.sortMode == CommentSortMode.NEWEST,
                    onClick = { onSelectSort(CommentSortMode.NEWEST) },
                    modifier = Modifier
                        .defaultMinSize(minHeight = 48.dp)
                        .testTag("comments_sort_newest")
                )
            }
        }

        GlassIconButton(
            icon = Icons.Filled.Refresh,
            contentDescription = stringResource(R.string.action_refresh),
            onClick = onRefresh,
            tileSize = 36.dp,
            iconSize = 19.dp,
            modifier = Modifier.testTag("comments_refresh_button")
        )
    }
}

@Composable
fun CommentItemCard(
    comment: VideoComment,
    onToggleReplies: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    var textExpanded by rememberSaveable(comment.id) { mutableStateOf(false) }
    var hasOverflow by remember(comment.id) { mutableStateOf(false) }

    GlassSurfaceCard(
        shape = RoundedCornerShape(16.dp),
        highlighted = comment.isPinned,
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 14.dp, vertical = 5.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(12.dp)
        ) {
            if (comment.isPinned) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                    modifier = Modifier.padding(bottom = 6.dp)
                ) {
                    Icon(
                        imageVector = Icons.Filled.PushPin,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(13.dp)
                    )
                    Text(
                        text = stringResource(R.string.comments_pinned_badge),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.primary,
                        fontWeight = FontWeight.SemiBold
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.Top,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                AuthorAvatarCircle(
                    avatarUrl = comment.authorAvatarUrl,
                    authorName = comment.authorName,
                    contentDescription = stringResource(R.string.cd_comment_author_avatar),
                    size = 34.dp
                )

                Column(modifier = Modifier.weight(1f)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        if (comment.isChannelOwner) {
                            Surface(
                                color = MaterialTheme.colorScheme.primaryContainer,
                                shape = RoundedCornerShape(50)
                            ) {
                                Text(
                                    text = comment.authorName,
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.SemiBold,
                                    color = MaterialTheme.colorScheme.onPrimaryContainer,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                                )
                            }
                        } else {
                            Text(
                                text = comment.authorName,
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.SemiBold,
                                color = MaterialTheme.colorScheme.onSurface,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f, fill = false)
                            )
                        }

                        if (comment.publishedTimeText.isNotBlank()) {
                            Text(
                                text = comment.publishedTimeText,
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(5.dp))

                    Text(
                        text = comment.text,
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = if (textExpanded) Int.MAX_VALUE else 4,
                        overflow = TextOverflow.Ellipsis,
                        onTextLayout = { layoutResult ->
                            if (!textExpanded) {
                                hasOverflow = layoutResult.hasVisualOverflow
                            }
                        }
                    )

                    if (hasOverflow || textExpanded) {
                        Box(
                            modifier = Modifier
                                .defaultMinSize(minWidth = 48.dp, minHeight = 48.dp)
                                .clip(RoundedCornerShape(8.dp))
                                .clickable { textExpanded = !textExpanded }
                                .padding(horizontal = 4.dp, vertical = 4.dp),
                            contentAlignment = Alignment.CenterStart
                        ) {
                            Text(
                                text = stringResource(
                                    if (textExpanded) R.string.comments_read_less else R.string.comments_read_more
                                ),
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.SemiBold,
                                color = MaterialTheme.colorScheme.primary
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(6.dp))

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        if (comment.likeCountText.isNotBlank()) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.ThumbUp,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.size(14.dp)
                                )
                                Text(
                                    text = comment.likeCountText,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }

                        if (comment.isHearted) {
                            Icon(
                                imageVector = Icons.Filled.Favorite,
                                contentDescription = stringResource(R.string.comments_hearted_cd),
                                tint = LivePulseRed,
                                modifier = Modifier.size(15.dp)
                            )
                        }

                        if (comment.repliesContinuationToken != null || comment.replies.isNotEmpty()) {
                            val replyCountDisplay = comment.replyCountText.ifBlank {
                                if (comment.replies.isNotEmpty()) comment.replies.size.toString() else ""
                            }
                            Row(
                                modifier = Modifier
                                    .defaultMinSize(minWidth = 48.dp, minHeight = 48.dp)
                                    .clip(RoundedCornerShape(10.dp))
                                    .clickable { onToggleReplies(comment.id) }
                                    .padding(horizontal = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Icon(
                                    imageVector = if (comment.repliesExpanded) {
                                        Icons.Filled.ExpandLess
                                    } else {
                                        Icons.Filled.ExpandMore
                                    },
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(16.dp)
                                )
                                Text(
                                    text = if (comment.repliesExpanded) {
                                        stringResource(R.string.comments_hide_replies)
                                    } else if (replyCountDisplay.isNotBlank()) {
                                        stringResource(R.string.comments_view_replies, replyCountDisplay)
                                    } else {
                                        stringResource(R.string.comments_view_replies, "")
                                    }.trim(),
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.SemiBold,
                                    color = MaterialTheme.colorScheme.primary,
                                    maxLines = 1
                                )
                            }
                        }
                    }

                    if (comment.repliesExpanded) {
                        Spacer(modifier = Modifier.height(6.dp))
                        if (comment.isLoadingReplies) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                modifier = Modifier.padding(vertical = 6.dp)
                            ) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(16.dp),
                                    strokeWidth = 2.dp
                                )
                                Text(
                                    text = stringResource(R.string.comments_loading_replies),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        } else if (comment.replies.isNotEmpty()) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(top = 4.dp)
                                    .border(
                                        width = 1.dp,
                                        color = MaterialTheme.colorScheme.outline.copy(alpha = 0.25f),
                                        shape = RoundedCornerShape(12.dp)
                                    )
                                    .background(
                                        MaterialTheme.colorScheme.surfaceContainerLowest.copy(alpha = 0.55f),
                                        RoundedCornerShape(12.dp)
                                    )
                                    .padding(10.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                comment.replies.forEach { reply ->
                                    ReplyItemRow(reply = reply)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ReplyItemRow(reply: VideoComment) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.Top,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        AuthorAvatarCircle(
            avatarUrl = reply.authorAvatarUrl,
            authorName = reply.authorName,
            contentDescription = stringResource(R.string.cd_comment_author_avatar),
            size = 24.dp
        )
        Column(modifier = Modifier.weight(1f)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text(
                    text = reply.authorName,
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.SemiBold,
                    color = if (reply.isChannelOwner) {
                        MaterialTheme.colorScheme.primary
                    } else {
                        MaterialTheme.colorScheme.onSurface
                    },
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false)
                )
                if (reply.publishedTimeText.isNotBlank()) {
                    Text(
                        text = reply.publishedTimeText,
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1
                    )
                }
            }
            Spacer(modifier = Modifier.height(2.dp))
            Text(
                text = reply.text,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurface
            )
            if (reply.likeCountText.isNotBlank()) {
                Spacer(modifier = Modifier.height(3.dp))
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Icon(
                        imageVector = Icons.Filled.ThumbUp,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(12.dp)
                    )
                    Text(
                        text = reply.likeCountText,
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }
    }
}

@Composable
fun CommentsStatusSection(
    commentsState: CommentsUiState,
    onRetry: () -> Unit,
    onLoadMore: () -> Unit,
    modifier: Modifier = Modifier
) {
    when {
        commentsState.isLoading && commentsState.comments.isEmpty() -> {
            Column(
                modifier = modifier
                    .fillMaxWidth()
                    .padding(horizontal = 24.dp, vertical = 32.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                CircularProgressIndicator(
                    modifier = Modifier.size(28.dp),
                    strokeWidth = 2.5.dp,
                    color = MaterialTheme.colorScheme.primary
                )
                Text(
                    text = stringResource(R.string.comments_loading),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }

        commentsState.commentsDisabled -> {
            EngagementEmptyCard(
                icon = Icons.Filled.CommentsDisabled,
                title = stringResource(R.string.comments_disabled_title),
                subtitle = stringResource(R.string.comments_disabled_subtitle),
                modifier = modifier
            )
        }

        commentsState.errorMessage != null && commentsState.comments.isEmpty() -> {
            EngagementEmptyCard(
                icon = Icons.Filled.ChatBubbleOutline,
                title = commentsState.errorMessage,
                subtitle = stringResource(R.string.error_network),
                actionLabel = stringResource(R.string.action_retry),
                actionTag = "comments_retry_button",
                onAction = onRetry,
                modifier = modifier
            )
        }

        commentsState.hasLoadedOnce && commentsState.comments.isEmpty() -> {
            EngagementEmptyCard(
                icon = Icons.Filled.ChatBubbleOutline,
                title = stringResource(R.string.comments_empty_title),
                subtitle = stringResource(R.string.comments_empty_subtitle),
                modifier = modifier
            )
        }

        commentsState.isLoadingMore -> {
            Box(
                modifier = modifier
                    .fillMaxWidth()
                    .padding(vertical = 18.dp),
                contentAlignment = Alignment.Center
            ) {
                CircularProgressIndicator(
                    modifier = Modifier.size(24.dp),
                    strokeWidth = 2.5.dp,
                    color = MaterialTheme.colorScheme.primary
                )
            }
        }

        commentsState.nextContinuation != null -> {
            // Auto-load the next batch smoothly as the user scrolls to the bottom of comments
            LaunchedEffect(commentsState.nextContinuation) {
                onLoadMore()
            }
            Box(
                modifier = modifier
                    .fillMaxWidth()
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                contentAlignment = Alignment.Center
            ) {
                OutlinedButton(
                    onClick = onLoadMore,
                    modifier = Modifier
                        .defaultMinSize(minHeight = 48.dp)
                        .testTag("comments_load_more_button")
                ) {
                    Text(text = stringResource(R.string.comments_load_more))
                }
            }
        }
    }
}

@Composable
fun LiveChatPanel(
    liveChatState: LiveChatUiState,
    onTogglePause: () -> Unit,
    onRefresh: () -> Unit,
    onSwitchToComments: () -> Unit,
    modifier: Modifier = Modifier
) {
    val listState = rememberLazyListState()
    val coroutineScope = rememberCoroutineScope()

    val isNearBottom by remember {
        derivedStateOf {
            val total = listState.layoutInfo.totalItemsCount
            if (total == 0) true
            else {
                val lastVisible = listState.layoutInfo.visibleItemsInfo.lastOrNull()?.index ?: 0
                lastVisible >= total - 3
            }
        }
    }

    val latestMessageId = liveChatState.messages.lastOrNull()?.id
    LaunchedEffect(latestMessageId, liveChatState.messages.size) {
        if (liveChatState.messages.isNotEmpty() && isNearBottom && !liveChatState.isPaused) {
            listState.animateScrollToItem(liveChatState.messages.lastIndex)
        }
    }

    Column(modifier = modifier.fillMaxSize()) {
        // Pinned Live Chat Status & Control Strip
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            LiveStatusBadge(
                isAvailable = liveChatState.isAvailable,
                isReplay = liveChatState.isReplay,
                isPaused = liveChatState.isPaused,
                isLivePolling = liveChatState.isLivePolling
            )

            Row(verticalAlignment = Alignment.CenterVertically) {
                if (liveChatState.isAvailable) {
                    GlassIconButton(
                        icon = if (liveChatState.isPaused) Icons.Filled.PlayArrow else Icons.Filled.Pause,
                        contentDescription = stringResource(
                            if (liveChatState.isPaused) R.string.live_chat_resume else R.string.live_chat_pause
                        ),
                        onClick = onTogglePause,
                        selected = !liveChatState.isPaused,
                        tileSize = 36.dp,
                        iconSize = 19.dp,
                        modifier = Modifier.testTag("live_chat_pause_button")
                    )
                }
                GlassIconButton(
                    icon = Icons.Filled.Refresh,
                    contentDescription = stringResource(R.string.action_refresh),
                    onClick = onRefresh,
                    tileSize = 36.dp,
                    iconSize = 19.dp,
                    modifier = Modifier.testTag("live_chat_refresh_button")
                )
            }
        }

        Box(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth()
        ) {
            when {
                !liveChatState.hasCheckedAvailability ||
                    (liveChatState.isLoading && liveChatState.messages.isEmpty()) -> {
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center
                    ) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(28.dp),
                            strokeWidth = 2.5.dp,
                            color = MaterialTheme.colorScheme.primary
                        )
                        Spacer(modifier = Modifier.height(12.dp))
                        Text(
                            text = stringResource(R.string.live_chat_loading),
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            textAlign = TextAlign.Center
                        )
                    }
                }

                !liveChatState.isAvailable -> {
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(vertical = 12.dp),
                        contentAlignment = Alignment.TopCenter
                    ) {
                        EngagementEmptyCard(
                            icon = Icons.Filled.Forum,
                            title = stringResource(R.string.live_chat_unavailable_title),
                            subtitle = stringResource(R.string.live_chat_unavailable_subtitle),
                            actionLabel = stringResource(R.string.live_chat_switch_to_comments),
                            actionTag = "live_chat_switch_comments_button",
                            onAction = onSwitchToComments
                        )
                    }
                }

                liveChatState.errorMessage != null && liveChatState.messages.isEmpty() -> {
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(vertical = 12.dp),
                        contentAlignment = Alignment.TopCenter
                    ) {
                        EngagementEmptyCard(
                            icon = Icons.Filled.Forum,
                            title = liveChatState.errorMessage,
                            subtitle = stringResource(R.string.error_network),
                            actionLabel = stringResource(R.string.action_retry),
                            actionTag = "live_chat_retry_button",
                            onAction = onRefresh
                        )
                    }
                }

                liveChatState.messages.isEmpty() -> {
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Forum,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary.copy(alpha = 0.7f),
                            modifier = Modifier.size(32.dp)
                        )
                        Spacer(modifier = Modifier.height(10.dp))
                        Text(
                            text = stringResource(R.string.live_chat_waiting),
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            textAlign = TextAlign.Center
                        )
                    }
                }

                else -> {
                    LazyColumn(
                        state = listState,
                        modifier = Modifier
                            .fillMaxSize()
                            .testTag("live_chat_list"),
                        contentPadding = PaddingValues(
                            start = 12.dp,
                            end = 12.dp,
                            top = 4.dp,
                            bottom = 76.dp
                        ),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        items(
                            items = liveChatState.messages,
                            key = { it.id },
                            contentType = {
                                when {
                                    it.isSuperChat -> "super_chat"
                                    it.isMembership -> "membership"
                                    else -> "chat_text"
                                }
                            }
                        ) { msg ->
                            LiveChatMessageRow(message = msg)
                        }
                    }

                    // Floating "Jump to Latest" pill when user scrolls up to read earlier messages
                    androidx.compose.animation.AnimatedVisibility(
                        visible = !isNearBottom && liveChatState.messages.isNotEmpty(),
                        enter = fadeIn(),
                        exit = fadeOut(),
                        modifier = Modifier
                            .align(Alignment.BottomCenter)
                            .padding(bottom = 14.dp)
                    ) {
                        Surface(
                            color = CobaltBevelMid,
                            contentColor = Color.White,
                            shape = RoundedCornerShape(50),
                            border = BorderStroke(1.dp, FrostedSkyLight.copy(alpha = 0.7f)),
                            shadowElevation = 6.dp,
                            modifier = Modifier
                                .defaultMinSize(minHeight = 48.dp)
                                .clip(RoundedCornerShape(50))
                                .clickable {
                                    coroutineScope.launch {
                                        val lastIdx = liveChatState.messages.lastIndex
                                        if (lastIdx >= 0) {
                                            listState.animateScrollToItem(lastIdx)
                                        }
                                    }
                                }
                                .testTag("live_chat_jump_latest_button")
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.KeyboardArrowDown,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
                                Text(
                                    text = stringResource(R.string.live_chat_jump_latest),
                                    style = MaterialTheme.typography.labelLarge,
                                    fontWeight = FontWeight.SemiBold
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun LiveStatusBadge(
    isAvailable: Boolean,
    isReplay: Boolean,
    isPaused: Boolean,
    isLivePolling: Boolean
) {
    val infiniteTransition = rememberInfiniteTransition(label = "live_dot_pulse")
    val pulseAlpha by infiniteTransition.animateFloat(
        initialValue = 1f,
        targetValue = 0.25f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 850),
            repeatMode = RepeatMode.Reverse
        ),
        label = "live_dot_alpha"
    )

    val dotColor = when {
        !isAvailable -> MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.45f)
        isPaused -> MaterialTheme.colorScheme.tertiary
        isReplay -> FrostedSkyLight
        else -> LivePulseRed
    }
    val labelText = when {
        !isAvailable -> stringResource(R.string.player_tab_live_chat)
        isPaused -> stringResource(R.string.live_chat_paused_badge)
        isReplay -> stringResource(R.string.live_chat_replay_badge)
        else -> stringResource(R.string.live_chat_live_badge)
    }

    Surface(
        color = MaterialTheme.colorScheme.surfaceContainerHigh,
        shape = RoundedCornerShape(50),
        border = BorderStroke(1.dp, dotColor.copy(alpha = 0.45f))
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(8.dp)
                    .alpha(if (isLivePolling && !isPaused && !isReplay) pulseAlpha else 1f)
                    .clip(CircleShape)
                    .background(dotColor)
            )
            Text(
                text = labelText,
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.onSurface
            )
        }
    }
}

@Composable
private fun LiveChatMessageRow(message: LiveChatMessage) {
    when {
        message.isSuperChat -> {
            val accent = message.accentColorArgb
                ?.let { Color((it or 0xFF000000L).toInt()) }
                ?: SuperChatGold
            GlassSurfaceCard(
                shape = RoundedCornerShape(14.dp),
                highlighted = true,
                accentColor = accent,
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(10.dp)
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        AuthorAvatarCircle(
                            avatarUrl = message.authorAvatarUrl,
                            authorName = message.authorName,
                            contentDescription = stringResource(R.string.cd_chat_author_avatar),
                            size = 26.dp
                        )
                        Text(
                            text = message.authorName,
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f)
                        )
                        Surface(
                            color = accent.copy(alpha = 0.9f),
                            shape = RoundedCornerShape(50)
                        ) {
                            Text(
                                text = message.superChatAmount.ifBlank {
                                    stringResource(R.string.live_chat_super_chat)
                                },
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = Color.White,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                            )
                        }
                    }
                    if (message.message.isNotBlank()) {
                        Spacer(modifier = Modifier.height(6.dp))
                        Text(
                            text = message.message,
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                    }
                }
            }
        }

        message.isMembership -> {
            GlassSurfaceCard(
                shape = RoundedCornerShape(14.dp),
                highlighted = true,
                accentColor = MemberEmerald,
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    AuthorAvatarCircle(
                        avatarUrl = message.authorAvatarUrl,
                        authorName = message.authorName,
                        contentDescription = stringResource(R.string.cd_chat_author_avatar),
                        size = 26.dp
                    )
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = message.authorName,
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.Bold,
                            color = MemberEmerald
                        )
                        Text(
                            text = message.message,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                    }
                }
            }
        }

        else -> {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .background(MaterialTheme.colorScheme.surfaceContainerLow.copy(alpha = 0.65f))
                    .padding(horizontal = 10.dp, vertical = 7.dp),
                verticalAlignment = Alignment.Top,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                AuthorAvatarCircle(
                    avatarUrl = message.authorAvatarUrl,
                    authorName = message.authorName,
                    contentDescription = stringResource(R.string.cd_chat_author_avatar),
                    size = 24.dp
                )

                Column(modifier = Modifier.weight(1f)) {
                    val authorColor = when (message.badge) {
                        ChatAuthorBadge.OWNER -> SuperChatGold
                        ChatAuthorBadge.MODERATOR -> CobaltBevelBright
                        ChatAuthorBadge.MEMBER -> MemberEmerald
                        ChatAuthorBadge.VERIFIED -> MaterialTheme.colorScheme.primary
                        ChatAuthorBadge.NONE -> MaterialTheme.colorScheme.onSurfaceVariant
                    }

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        if (message.badge != ChatAuthorBadge.NONE) {
                            ChatRoleBadgeIcon(badge = message.badge)
                        }
                        if (message.timestampText.isNotBlank()) {
                            Text(
                                text = message.timestampText,
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.72f)
                            )
                        }
                    }

                    Text(
                        text = buildAnnotatedString {
                            withStyle(
                                SpanStyle(
                                    color = authorColor,
                                    fontWeight = FontWeight.SemiBold
                                )
                            ) {
                                append(message.authorName)
                                append("  ")
                            }
                            withStyle(
                                SpanStyle(color = MaterialTheme.colorScheme.onSurface)
                            ) {
                                append(message.message)
                            }
                        },
                        style = MaterialTheme.typography.bodySmall
                    )
                }
            }
        }
    }
}

@Composable
private fun ChatRoleBadgeIcon(badge: ChatAuthorBadge) {
    val (icon, tint, labelRes) = when (badge) {
        ChatAuthorBadge.OWNER -> Triple(Icons.Filled.Star, SuperChatGold, R.string.live_chat_badge_owner)
        ChatAuthorBadge.MODERATOR -> Triple(Icons.Filled.Shield, CobaltBevelBright, R.string.live_chat_badge_mod)
        ChatAuthorBadge.VERIFIED -> Triple(Icons.Filled.Verified, MaterialTheme.colorScheme.primary, R.string.live_chat_badge_verified)
        ChatAuthorBadge.MEMBER -> Triple(Icons.Filled.Star, MemberEmerald, R.string.live_chat_badge_member)
        ChatAuthorBadge.NONE -> return
    }
    Icon(
        imageVector = icon,
        contentDescription = stringResource(labelRes),
        tint = tint,
        modifier = Modifier.size(13.dp)
    )
}

@Composable
private fun AuthorAvatarCircle(
    avatarUrl: String,
    authorName: String,
    contentDescription: String,
    size: Dp
) {
    Box(
        modifier = Modifier
            .size(size)
            .clip(CircleShape)
            .background(
                Brush.linearGradient(
                    listOf(
                        CobaltBevelBright.copy(alpha = 0.30f),
                        CobaltBevelDeep.copy(alpha = 0.45f)
                    )
                )
            )
            .border(1.dp, FrostedSkyLight.copy(alpha = 0.35f), CircleShape),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = authorName.trim().take(1).uppercase().ifBlank { "?" },
            style = MaterialTheme.typography.labelMedium,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.primary
        )
        if (avatarUrl.isNotBlank()) {
            AsyncImage(
                model = avatarUrl,
                contentDescription = contentDescription,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize()
            )
        }
    }
}

@Composable
private fun EngagementEmptyCard(
    icon: ImageVector,
    title: String,
    subtitle: String,
    modifier: Modifier = Modifier,
    actionLabel: String? = null,
    actionTag: String? = null,
    onAction: (() -> Unit)? = null
) {
    GlassSurfaceCard(
        shape = RoundedCornerShape(18.dp),
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 14.dp, vertical = 14.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp, vertical = 22.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(30.dp)
            )
            Text(
                text = title,
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.onSurface,
                textAlign = TextAlign.Center
            )
            Text(
                text = subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center
            )
            if (actionLabel != null && onAction != null) {
                Spacer(modifier = Modifier.height(4.dp))
                Button(
                    onClick = onAction,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MaterialTheme.colorScheme.primary,
                        contentColor = Color.White
                    ),
                    modifier = Modifier
                        .defaultMinSize(minHeight = 48.dp)
                        .then(if (actionTag != null) Modifier.testTag(actionTag) else Modifier)
                ) {
                    Text(text = actionLabel)
                }
            }
        }
    }
}
