package com.example.data.model

import androidx.compose.runtime.Immutable

enum class PlayerPanelTab {
    UP_NEXT,
    COMMENTS,
    LIVE_CHAT
}

enum class CommentSortMode {
    TOP,
    NEWEST
}

enum class ChatAuthorBadge {
    NONE,
    OWNER,
    MODERATOR,
    VERIFIED,
    MEMBER
}

@Immutable
data class VideoComment(
    val id: String,
    val authorName: String,
    val authorAvatarUrl: String = "",
    val text: String,
    val publishedTimeText: String = "",
    val likeCountText: String = "",
    val replyCountText: String = "",
    val isPinned: Boolean = false,
    val isChannelOwner: Boolean = false,
    val isHearted: Boolean = false,
    val repliesContinuationToken: String? = null,
    val replies: List<VideoComment> = emptyList(),
    val isLoadingReplies: Boolean = false,
    val repliesExpanded: Boolean = false
)

@Immutable
data class LiveChatMessage(
    val id: String,
    val authorName: String,
    val authorAvatarUrl: String = "",
    val message: String,
    val timestampText: String = "",
    val badge: ChatAuthorBadge = ChatAuthorBadge.NONE,
    val isSuperChat: Boolean = false,
    val superChatAmount: String = "",
    val accentColorArgb: Long? = null,
    val isMembership: Boolean = false
)

@Immutable
data class CommentsUiState(
    val videoId: String = "",
    val comments: List<VideoComment> = emptyList(),
    val totalCountText: String = "",
    val sortMode: CommentSortMode = CommentSortMode.TOP,
    val topContinuation: String? = null,
    val newestContinuation: String? = null,
    val nextContinuation: String? = null,
    val isLoading: Boolean = false,
    val isLoadingMore: Boolean = false,
    val hasLoadedOnce: Boolean = false,
    val commentsDisabled: Boolean = false,
    val errorMessage: String? = null
)

@Immutable
data class LiveChatUiState(
    val videoId: String = "",
    val messages: List<LiveChatMessage> = emptyList(),
    val isAvailable: Boolean = false,
    val isReplay: Boolean = false,
    val isLivePolling: Boolean = false,
    val isPaused: Boolean = false,
    val isLoading: Boolean = false,
    val hasCheckedAvailability: Boolean = false,
    val continuationToken: String? = null,
    val initialContinuationToken: String? = null,
    val pollIntervalMs: Long = 4_000L,
    val errorMessage: String? = null
) {
    val isActiveLiveStream: Boolean
        get() = isAvailable && !isReplay
}
