package com.example.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccountCircle
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Bedtime
import androidx.compose.material.icons.filled.CloudOff
import androidx.compose.material.icons.filled.DarkMode
import androidx.compose.material.icons.filled.Language
import androidx.compose.material.icons.filled.LightMode
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.example.R
import com.example.data.model.VideoCategories
import com.example.data.model.VideoCategory
import com.example.data.model.VideoItem
import com.example.data.model.YouTubeUserProfile
import com.example.data.prefs.ShieldSettings
import com.example.data.prefs.ThemeMode
import com.example.ui.FeedUiState
import com.example.ui.components.CinemaVideoCard
import com.example.ui.components.GlassIconButton
import com.example.ui.components.GlassIconTile
import com.example.ui.components.GlassPill
import com.example.ui.components.NonePlayGlassLogo
import com.example.util.DevicePerformanceProfile
import androidx.compose.foundation.border
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DiscoverScreen(
    feedState: FeedUiState,
    isRefreshing: Boolean,
    selectedCategory: VideoCategory,
    shieldSettings: ShieldSettings,
    sessionBlockedCount: Int,
    sleepTimerRemainingSeconds: Int?,
    userProfile: YouTubeUserProfile?,
    savedVideoIds: Set<String>,
    onSelectCategory: (VideoCategory) -> Unit,
    onRefresh: () -> Unit,
    onToggleQuickTheme: (Boolean) -> Unit,
    onOpenSearch: () -> Unit,
    onOpenSleepTimer: () -> Unit,
    onOpenPasteLink: () -> Unit,
    onOpenWebTab: () -> Unit,
    onOpenYouTab: () -> Unit,
    onVideoClick: (VideoItem) -> Unit,
    onToggleSave: (VideoItem) -> Unit,
    modifier: Modifier = Modifier
) {
    val isDark = when (shieldSettings.themeMode) {
        ThemeMode.DARK -> true
        ThemeMode.LIGHT -> false
        ThemeMode.SYSTEM -> isSystemInDarkTheme()
    }

    // Hide ONLY the top logo bar on downward scroll while keeping the category strip pinned
    var logoBarVisible by remember { mutableStateOf(true) }
    var scrollAcc by remember { mutableFloatStateOf(0f) }
    val headerScrollConnection = remember {
        object : NestedScrollConnection {
            override fun onPreScroll(available: Offset, source: NestedScrollSource): Offset {
                val dy = available.y
                if (dy < 0f) {
                    // Scrolling down
                    if (scrollAcc > 0f) scrollAcc = 0f
                    scrollAcc += dy
                    if (scrollAcc < -28f) {
                        logoBarVisible = false
                        scrollAcc = 0f
                    }
                } else if (dy > 0f) {
                    // Scrolling up
                    if (scrollAcc < 0f) scrollAcc = 0f
                    scrollAcc += dy
                    if (scrollAcc > 14f) {
                        logoBarVisible = true
                        scrollAcc = 0f
                    }
                }
                return Offset.Zero
            }
        }
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            .nestedScroll(headerScrollConnection)
            .testTag("discover_screen")
    ) {
        // Scroll-reactive Top Logo Bar (auto-hides smoothly on downward scroll; category strip below stays pinned)
        AnimatedVisibility(
            visible = logoBarVisible,
            enter = expandVertically(expandFrom = Alignment.Top) + fadeIn(tween(180)),
            exit = shrinkVertically(shrinkTowards = Alignment.Top) + fadeOut(tween(150))
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(start = 14.dp, end = 6.dp, top = 6.dp, bottom = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(9.dp),
                    modifier = Modifier
                        .weight(1f, fill = false)
                        .clip(RoundedCornerShape(12.dp))
                        .clickable(onClick = onRefresh)
                        .padding(vertical = 2.dp, horizontal = 2.dp)
                ) {
                    NonePlayGlassLogo(
                        size = 34.dp,
                        contentDescriptionText = stringResource(R.string.cd_app_icon)
                    )
                    Text(
                        text = stringResource(R.string.app_name),
                        style = MaterialTheme.typography.titleLarge,
                        color = MaterialTheme.colorScheme.onBackground,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                Row(verticalAlignment = Alignment.CenterVertically) {
                    GlassIconButton(
                        icon = Icons.Filled.Search,
                        contentDescription = stringResource(R.string.nav_search),
                        onClick = onOpenSearch,
                        accentColor = MaterialTheme.colorScheme.primary,
                        tileSize = 36.dp,
                        iconSize = 20.dp,
                        modifier = Modifier.testTag("home_search_button")
                    )

                    GlassIconButton(
                        icon = if (isDark) Icons.Filled.LightMode else Icons.Filled.DarkMode,
                        contentDescription = stringResource(R.string.action_toggle_theme),
                        onClick = { onToggleQuickTheme(isDark) },
                        accentColor = MaterialTheme.colorScheme.secondary,
                        tileSize = 36.dp,
                        iconSize = 19.dp,
                        modifier = Modifier.testTag("home_theme_toggle_button")
                    )

                    if (!userProfile?.avatarUrl.isNullOrBlank()) {
                        IconButton(
                            onClick = onOpenYouTab,
                            modifier = Modifier.testTag("home_account_button")
                        ) {
                            AsyncImage(
                                model = userProfile.avatarUrl,
                                contentDescription = stringResource(R.string.cd_user_avatar),
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .size(34.dp)
                                    .clip(CircleShape)
                                    .border(
                                        1.2.dp,
                                        MaterialTheme.colorScheme.primary.copy(alpha = 0.65f),
                                        CircleShape
                                    )
                            )
                        }
                    } else {
                        GlassIconButton(
                            icon = Icons.Filled.AccountCircle,
                            contentDescription = stringResource(R.string.nav_you),
                            onClick = onOpenYouTab,
                            accentColor = MaterialTheme.colorScheme.tertiary,
                            tileSize = 36.dp,
                            iconSize = 20.dp,
                            modifier = Modifier.testTag("home_account_button")
                        )
                    }
                }
            }
        }

        // Clean '+' quick paste-link pill + Horizontal Category Filter Strip
        LazyRow(
            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.fillMaxWidth()
        ) {
            item(key = "quick_paste_plus") {
                Box(
                    modifier = Modifier
                        .size(34.dp)
                        .clip(CircleShape)
                        .background(MaterialTheme.colorScheme.surfaceContainerHigh)
                        .border(
                            1.dp,
                            MaterialTheme.colorScheme.outline.copy(alpha = 0.45f),
                            CircleShape
                        )
                        .clickable(onClick = onOpenPasteLink)
                        .testTag("discover_paste_link_button"),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Filled.Add,
                        contentDescription = stringResource(R.string.action_paste_link),
                        tint = MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.size(19.dp)
                    )
                }
            }
            items(VideoCategories.all, key = { it.id }) { category ->
                val selected = category.id == selectedCategory.id
                GlassPill(
                    label = stringResource(category.labelRes),
                    selected = selected,
                    onClick = { onSelectCategory(category) },
                    cornerRadius = 18.dp,
                    modifier = Modifier.testTag("category_chip_${category.id}")
                )
            }
        }

        // Active Sleep Timer Banner
        if (sleepTimerRemainingSeconds != null) {
            val formatted = String.format(
                Locale.US,
                "%02d:%02d",
                sleepTimerRemainingSeconds / 60,
                sleepTimerRemainingSeconds % 60
            )
            Surface(
                color = MaterialTheme.colorScheme.tertiaryContainer,
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 2.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .clickable(onClick = onOpenSleepTimer)
                    .testTag("home_sleep_timer_pill")
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(
                        imageVector = Icons.Filled.Bedtime,
                        contentDescription = stringResource(R.string.player_sleep_timer),
                        tint = MaterialTheme.colorScheme.tertiary,
                        modifier = Modifier.size(16.dp)
                    )
                    Text(
                        text = stringResource(R.string.timer_active_desc, formatted),
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onTertiaryContainer
                    )
                }
            }
        }

        HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.22f))

        BoxWithConstraints(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth()
        ) {
            val isWide = maxWidth >= 600.dp

            when (feedState) {
                is FeedUiState.Loading -> {
                    val allowShimmer = !shieldSettings.ecoModeEnabled &&
                        DevicePerformanceProfile.current().enableShimmerAnimations
                    LazyColumn(
                        contentPadding = PaddingValues(vertical = 4.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        items(4) {
                            VideoFeedSkeleton(animateShimmer = allowShimmer)
                        }
                    }
                }

                is FeedUiState.Error -> {
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(32.dp),
                        verticalArrangement = Arrangement.Center,
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        GlassIconTile(
                            icon = Icons.Filled.CloudOff,
                            contentDescription = null,
                            selected = true,
                            tileSize = 62.dp,
                            iconSize = 30.dp,
                            cornerRadius = 20.dp
                        )
                        Spacer(modifier = Modifier.height(16.dp))
                        Text(
                            text = stringResource(R.string.error_load_feed),
                            style = MaterialTheme.typography.bodyLarge,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            textAlign = TextAlign.Center
                        )
                        Spacer(modifier = Modifier.height(20.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            Button(
                                onClick = onRefresh,
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier.testTag("discover_retry_button")
                            ) {
                                Text(stringResource(R.string.action_retry))
                            }
                            OutlinedButton(
                                onClick = onOpenWebTab,
                                shape = RoundedCornerShape(12.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.Language,
                                    contentDescription = null,
                                    modifier = Modifier.size(16.dp)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(stringResource(R.string.nav_web))
                            }
                        }
                    }
                }

                is FeedUiState.Success -> {
                    PullToRefreshBox(
                        isRefreshing = isRefreshing,
                        onRefresh = onRefresh,
                        modifier = Modifier.fillMaxSize()
                    ) {
                        val gridColumns = when {
                            maxWidth >= 980.dp -> 3
                            maxWidth >= 600.dp -> 2
                            else -> 1
                        }
                        if (isWide) {
                            LazyVerticalGrid(
                                columns = GridCells.Fixed(gridColumns),
                                contentPadding = PaddingValues(
                                    start = 16.dp,
                                    end = 16.dp,
                                    top = 12.dp,
                                    bottom = 24.dp
                                ),
                                horizontalArrangement = Arrangement.spacedBy(16.dp),
                                verticalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                items(
                                    items = feedState.videos,
                                    key = { it.id },
                                    contentType = { "video_card" }
                                ) { video ->
                                    CinemaVideoCard(
                                        video = video,
                                        isSaved = video.id in savedVideoIds,
                                        roundedCorners = true,
                                        onClick = { onVideoClick(video) },
                                        onToggleSave = { onToggleSave(video) }
                                    )
                                }
                            }
                        } else {
                            LazyColumn(
                                contentPadding = PaddingValues(bottom = 24.dp)
                            ) {
                                items(
                                    items = feedState.videos,
                                    key = { it.id },
                                    contentType = { "video_card" }
                                ) { video ->
                                    CinemaVideoCard(
                                        video = video,
                                        isSaved = video.id in savedVideoIds,
                                        roundedCorners = false,
                                        onClick = { onVideoClick(video) },
                                        onToggleSave = { onToggleSave(video) }
                                    )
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
private fun VideoFeedSkeleton(animateShimmer: Boolean) {
    val shimmerAlpha = if (animateShimmer) {
        val transition = rememberInfiniteTransition(label = "skeleton_shimmer")
        val animated by transition.animateFloat(
            initialValue = 0.55f,
            targetValue = 1.0f,
            animationSpec = infiniteRepeatable(
                animation = tween(durationMillis = 850),
                repeatMode = RepeatMode.Reverse
            ),
            label = "skeleton_alpha"
        )
        animated
    } else {
        0.85f
    }
    val placeholderColor = MaterialTheme.colorScheme.surfaceContainerHigh.copy(alpha = shimmerAlpha)

    Column(modifier = Modifier.fillMaxWidth()) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(16f / 9f)
                .background(placeholderColor)
        )
        Row(
            modifier = Modifier.padding(12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                modifier = Modifier
                    .size(38.dp)
                    .clip(CircleShape)
                    .background(placeholderColor)
            )
            Spacer(modifier = Modifier.width(12.dp))
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth(0.82f)
                        .height(14.dp)
                        .clip(RoundedCornerShape(6.dp))
                        .background(placeholderColor)
                )
                Box(
                    modifier = Modifier
                        .fillMaxWidth(0.48f)
                        .height(11.dp)
                        .clip(RoundedCornerShape(6.dp))
                        .background(placeholderColor)
                )
            }
        }
    }
}
