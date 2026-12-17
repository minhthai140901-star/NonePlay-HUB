package com.example.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.PlaylistPlay
import androidx.compose.material.icons.filled.AccountCircle
import androidx.compose.material.icons.filled.Language
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Subscriptions
import androidx.compose.material.icons.filled.ThumbUp
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.example.R
import com.example.data.model.SubscribedChannel
import com.example.data.model.VideoItem
import com.example.data.model.YouTubePlaylist
import com.example.ui.AccountUiState
import com.example.ui.SubscriptionFilter
import com.example.ui.components.CinemaVideoCard
import com.example.ui.components.GlassIconButton
import com.example.ui.components.GlassIconTile
import com.example.ui.components.GlassPill
import com.example.ui.components.GlassSurfaceCard
import com.example.ui.theme.FrostedSkyLight

@Composable
fun SubscriptionsScreen(
    accountState: AccountUiState,
    savedVideoIds: Set<String>,
    onSignInClick: () -> Unit,
    onWebSignInClick: () -> Unit,
    onAuthorizeYouTubeClick: () -> Unit,
    onRefresh: () -> Unit,
    onSelectChannel: (String?) -> Unit,
    onSelectFilter: (SubscriptionFilter) -> Unit,
    onOpenPlaylist: (YouTubePlaylist) -> Unit,
    onClosePlaylist: () -> Unit,
    onOpenWebTab: () -> Unit,
    onVideoClick: (VideoItem) -> Unit,
    onToggleSave: (VideoItem) -> Unit,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier
            .fillMaxSize()
            .testTag("subscriptions_screen")
    ) {
        // Header Bar
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                if (accountState.selectedPlaylist != null) {
                    GlassIconButton(
                        icon = Icons.AutoMirrored.Filled.ArrowBack,
                        contentDescription = stringResource(R.string.action_back),
                        onClick = onClosePlaylist,
                        tileSize = 34.dp,
                        iconSize = 18.dp
                    )
                } else {
                    GlassIconTile(
                        icon = Icons.Filled.Subscriptions,
                        contentDescription = null,
                        selected = true,
                        tileSize = 34.dp,
                        iconSize = 18.dp,
                        cornerRadius = 11.dp
                    )
                }
                Text(
                    text = accountState.selectedPlaylist?.title
                        ?: stringResource(R.string.nav_subscriptions),
                    style = MaterialTheme.typography.headlineSmall,
                    color = MaterialTheme.colorScheme.onBackground,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            if (accountState.isSignedIn || accountState.hasYouTubeAccess || accountState.hasWebYouTubeSession) {
                GlassIconButton(
                    icon = Icons.Filled.Refresh,
                    contentDescription = stringResource(R.string.action_refresh),
                    onClick = onRefresh,
                    tileSize = 34.dp,
                    iconSize = 18.dp,
                    modifier = Modifier.testTag("subscriptions_refresh_button")
                )
            }
        }

        // Loading indicator first so signing in or hydrating web session never flashes the guest prompt
        if (accountState.isLoadingData) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(32.dp)
                    .testTag("subscriptions_loading_state"),
                verticalArrangement = Arrangement.Center,
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
                Spacer(modifier = Modifier.height(14.dp))
                Text(
                    text = stringResource(R.string.account_loading),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            return
        }

        // Not signed in or missing YouTube scope
        if (!accountState.isSignedIn || !accountState.hasYouTubeAccess) {
            AccountSignInPrompt(
                accountState = accountState,
                onSignInClick = onSignInClick,
                onWebSignInClick = onWebSignInClick,
                onAuthorizeYouTubeClick = onAuthorizeYouTubeClick,
                onOpenWebTab = onOpenWebTab
            )
            return
        }

        // Playlist detail view
        if (accountState.selectedPlaylist != null) {
            if (accountState.isLoadingPlaylistVideos) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
                }
            } else {
                LazyColumn(
                    contentPadding = PaddingValues(bottom = 96.dp)
                ) {
                    items(accountState.playlistVideos, key = { it.id }) { video ->
                        CinemaVideoCard(
                            video = video,
                            isSaved = video.id in savedVideoIds,
                            onClick = { onVideoClick(video) },
                            onToggleSave = { onToggleSave(video) }
                        )
                    }
                }
            }
            return
        }

        // Connected Account Identity Strip
        val signedInProfile = accountState.profile
        if (signedInProfile != null) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 2.dp)
                    .testTag("subscriptions_account_strip"),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                if (signedInProfile.avatarUrl.isNotBlank()) {
                    AsyncImage(
                        model = signedInProfile.avatarUrl,
                        contentDescription = stringResource(R.string.cd_user_avatar),
                        contentScale = ContentScale.Crop,
                        modifier = Modifier
                            .size(28.dp)
                            .clip(CircleShape)
                    )
                } else {
                    Icon(
                        imageVector = Icons.Filled.AccountCircle,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(26.dp)
                    )
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = signedInProfile.channelTitle.ifBlank { signedInProfile.displayName },
                        style = MaterialTheme.typography.labelLarge,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    if (signedInProfile.email.isNotBlank()) {
                        Text(
                            text = signedInProfile.email,
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }
        }

        // Subscribed Channels Avatar Rail (YouTube Subscriptions style)
        if (accountState.subscriptions.isNotEmpty()) {
            LazyRow(
                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(14.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                item {
                    ChannelAvatarChip(
                        title = stringResource(R.string.account_all_channels),
                        thumbnailUrl = null,
                        selected = accountState.selectedChannelId == null &&
                            accountState.selectedFilter == SubscriptionFilter.FEED,
                        onClick = { onSelectChannel(null) }
                    )
                }
                items(accountState.subscriptions, key = { it.channelId }) { channel ->
                    ChannelAvatarChip(
                        title = channel.title,
                        thumbnailUrl = channel.thumbnailUrl,
                        selected = accountState.selectedChannelId == channel.channelId &&
                            accountState.selectedFilter == SubscriptionFilter.FEED,
                        onClick = { onSelectChannel(channel.channelId) }
                    )
                }
            }
            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.3f))
        }

        // Filter Chips Strip (Subscriptions Feed / Liked Videos / Playlists)
        LazyRow(
            contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            item {
                AccountFilterPill(
                    label = stringResource(R.string.account_subscriptions_title),
                    selected = accountState.selectedFilter == SubscriptionFilter.FEED,
                    onClick = { onSelectFilter(SubscriptionFilter.FEED) },
                    testTag = "sub_filter_feed"
                )
            }
            item {
                AccountFilterPill(
                    label = stringResource(R.string.account_liked_videos_title),
                    selected = accountState.selectedFilter == SubscriptionFilter.LIKED,
                    onClick = { onSelectFilter(SubscriptionFilter.LIKED) },
                    testTag = "sub_filter_liked"
                )
            }
            item {
                AccountFilterPill(
                    label = stringResource(R.string.account_playlists_title),
                    selected = accountState.selectedFilter == SubscriptionFilter.PLAYLISTS,
                    onClick = { onSelectFilter(SubscriptionFilter.PLAYLISTS) },
                    testTag = "sub_filter_playlists"
                )
            }
        }

        if (accountState.errorMessage != null) {
            Surface(
                color = MaterialTheme.colorScheme.errorContainer,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 6.dp)
            ) {
                Column(
                    modifier = Modifier.padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = accountState.errorMessage,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onErrorContainer
                    )
                    if (!accountState.hasWebYouTubeSession) {
                        OutlinedButton(
                            onClick = onWebSignInClick,
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.testTag("subscriptions_sync_web_button")
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Language,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp)
                            )
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(text = stringResource(R.string.account_sync_web_action))
                        }
                    }
                }
            }
        }

        when (accountState.selectedFilter) {
            SubscriptionFilter.FEED -> {
                if (accountState.isLoadingChannelFeed) {
                    LinearProgressIndicator(
                        modifier = Modifier.fillMaxWidth(),
                        color = MaterialTheme.colorScheme.primary
                    )
                }
                if (accountState.channelFeedVideos.isEmpty() && !accountState.isLoadingChannelFeed) {
                    CenteredEmptyMessage(
                        text = stringResource(R.string.account_no_subscriptions),
                        actionLabel = stringResource(
                            if (accountState.hasWebYouTubeSession) R.string.account_open_web_youtube
                            else R.string.account_sync_web_action
                        ),
                        onActionClick = if (accountState.hasWebYouTubeSession) onOpenWebTab else onWebSignInClick,
                        actionTestTag = "subscriptions_empty_action_button"
                    )
                } else {
                    LazyColumn(contentPadding = PaddingValues(bottom = 96.dp)) {
                        items(accountState.channelFeedVideos, key = { it.id }) { video ->
                            CinemaVideoCard(
                                video = video,
                                isSaved = video.id in savedVideoIds,
                                onClick = { onVideoClick(video) },
                                onToggleSave = { onToggleSave(video) }
                            )
                        }
                    }
                }
            }

            SubscriptionFilter.LIKED -> {
                if (accountState.likedVideos.isEmpty()) {
                    CenteredEmptyMessage(
                        text = stringResource(R.string.account_no_liked),
                        actionLabel = stringResource(R.string.action_refresh),
                        onActionClick = onRefresh,
                        actionTestTag = "liked_empty_refresh_button"
                    )
                } else {
                    LazyColumn(contentPadding = PaddingValues(bottom = 96.dp)) {
                        items(accountState.likedVideos, key = { it.id }) { video ->
                            CinemaVideoCard(
                                video = video,
                                isSaved = video.id in savedVideoIds,
                                onClick = { onVideoClick(video) },
                                onToggleSave = { onToggleSave(video) }
                            )
                        }
                    }
                }
            }

            SubscriptionFilter.PLAYLISTS -> {
                if (accountState.playlists.isEmpty()) {
                    CenteredEmptyMessage(
                        text = stringResource(R.string.account_no_playlists),
                        actionLabel = stringResource(R.string.action_refresh),
                        onActionClick = onRefresh,
                        actionTestTag = "playlists_empty_refresh_button"
                    )
                } else {
                    LazyColumn(
                        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 96.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        items(accountState.playlists, key = { it.playlistId }) { playlist ->
                            PlaylistRowCard(
                                playlist = playlist,
                                onClick = { onOpenPlaylist(playlist) }
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun AccountSignInPrompt(
    accountState: AccountUiState,
    onSignInClick: () -> Unit,
    onWebSignInClick: () -> Unit,
    onAuthorizeYouTubeClick: () -> Unit,
    onOpenWebTab: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 24.dp, vertical = 20.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Image(
            painter = painterResource(id = R.drawable.img_sapphire_empty_state_1797310473072),
            contentDescription = stringResource(R.string.cd_empty_illustration),
            contentScale = ContentScale.Crop,
            modifier = Modifier
                .size(width = 224.dp, height = 166.dp)
                .clip(RoundedCornerShape(24.dp))
                .border(1.2.dp, FrostedSkyLight.copy(alpha = 0.45f), RoundedCornerShape(24.dp))
        )
        Spacer(modifier = Modifier.height(20.dp))
        Text(
            text = stringResource(R.string.account_guest_title),
            style = MaterialTheme.typography.headlineSmall,
            color = MaterialTheme.colorScheme.onBackground,
            textAlign = TextAlign.Center
        )
        Spacer(modifier = Modifier.height(8.dp))
        Text(
            text = stringResource(R.string.account_guest_subtitle),
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center
        )

        if (accountState.errorMessage != null) {
            Spacer(modifier = Modifier.height(12.dp))
            Surface(
                color = MaterialTheme.colorScheme.errorContainer,
                shape = RoundedCornerShape(12.dp)
            ) {
                Text(
                    text = accountState.errorMessage,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onErrorContainer,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.padding(12.dp)
                )
            }
        }

        Spacer(modifier = Modifier.height(22.dp))

        if (accountState.isAuthorizing) {
            CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
        } else {
            Button(
                onClick = if (accountState.isSignedIn) onAuthorizeYouTubeClick else onSignInClick,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp)
                    .testTag("google_youtube_signin_button")
            ) {
                Icon(
                    imageVector = Icons.Filled.AccountCircle,
                    contentDescription = null,
                    modifier = Modifier.size(20.dp)
                )
                Spacer(modifier = Modifier.width(8.dp))
                Text(
                    text = stringResource(
                        if (accountState.isSignedIn) R.string.account_authorize_youtube
                        else R.string.account_sign_in_google
                    ),
                    style = MaterialTheme.typography.labelLarge
                )
            }

            Spacer(modifier = Modifier.height(10.dp))

            OutlinedButton(
                onClick = onWebSignInClick,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(48.dp)
                    .testTag("web_browser_signin_button")
            ) {
                Icon(
                    imageVector = Icons.Filled.Language,
                    contentDescription = null,
                    modifier = Modifier.size(18.dp)
                )
                Spacer(modifier = Modifier.width(8.dp))
                Text(stringResource(R.string.account_sign_in_web))
            }
        }
    }
}

@Composable
private fun ChannelAvatarChip(
    title: String,
    thumbnailUrl: String?,
    selected: Boolean,
    onClick: () -> Unit
) {
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        modifier = Modifier
            .width(64.dp)
            .clip(RoundedCornerShape(12.dp))
            .clickable(onClick = onClick)
            .padding(vertical = 4.dp)
    ) {
        Box(
            modifier = Modifier
                .size(52.dp)
                .clip(CircleShape)
                .background(MaterialTheme.colorScheme.surfaceContainerHigh)
                .then(
                    if (selected) {
                        Modifier.border(2.dp, MaterialTheme.colorScheme.primary, CircleShape)
                    } else Modifier
                ),
            contentAlignment = Alignment.Center
        ) {
            if (!thumbnailUrl.isNullOrBlank()) {
                AsyncImage(
                    model = thumbnailUrl,
                    contentDescription = title,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize()
                )
            } else {
                Icon(
                    imageVector = Icons.Filled.Subscriptions,
                    contentDescription = title,
                    tint = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.size(24.dp)
                )
            }
        }
        Spacer(modifier = Modifier.height(5.dp))
        Text(
            text = title,
            style = MaterialTheme.typography.labelSmall,
            color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            textAlign = TextAlign.Center
        )
    }
}

@Composable
private fun AccountFilterPill(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    testTag: String
) {
    GlassPill(
        label = label,
        selected = selected,
        onClick = onClick,
        cornerRadius = 12.dp,
        modifier = Modifier.testTag(testTag)
    )
}

@Composable
private fun PlaylistRowCard(
    playlist: YouTubePlaylist,
    onClick: () -> Unit
) {
    GlassSurfaceCard(
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .clickable(onClick = onClick)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                modifier = Modifier
                    .width(136.dp)
                    .aspectRatio(16f / 9f)
                    .clip(RoundedCornerShape(8.dp))
                    .background(Color.Black)
            ) {
                if (playlist.thumbnailUrl.isNotBlank()) {
                    AsyncImage(
                        model = playlist.thumbnailUrl,
                        contentDescription = playlist.title,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize()
                    )
                }
                Surface(
                    color = Color.Black.copy(alpha = 0.8f),
                    shape = RoundedCornerShape(4.dp),
                    modifier = Modifier
                        .align(Alignment.BottomEnd)
                        .padding(5.dp)
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 5.dp, vertical = 2.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(3.dp)
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.PlaylistPlay,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(13.dp)
                        )
                        Text(
                            text = playlist.itemCount.toString(),
                            style = MaterialTheme.typography.labelSmall,
                            color = Color.White
                        )
                    }
                }
            }
            Spacer(modifier = Modifier.width(12.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = playlist.title,
                    style = MaterialTheme.typography.titleSmall,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    text = stringResource(R.string.account_playlist_count, playlist.itemCount),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }
}

@Composable
private fun CenteredEmptyMessage(
    text: String,
    actionLabel: String? = null,
    onActionClick: (() -> Unit)? = null,
    actionTestTag: String? = null
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(32.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(
            text = text,
            style = MaterialTheme.typography.bodyLarge,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center
        )
        if (!actionLabel.isNullOrBlank() && onActionClick != null) {
            Spacer(modifier = Modifier.height(14.dp))
            OutlinedButton(
                onClick = onActionClick,
                shape = RoundedCornerShape(12.dp),
                modifier = if (actionTestTag != null) Modifier.testTag(actionTestTag) else Modifier
            ) {
                Text(text = actionLabel)
            }
        }
    }
}
