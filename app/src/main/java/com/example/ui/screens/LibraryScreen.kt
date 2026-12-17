package com.example.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.AccountCircle
import androidx.compose.material.icons.filled.Apps
import androidx.compose.material.icons.filled.Bedtime
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.CleaningServices
import androidx.compose.material.icons.filled.Equalizer
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.Translate
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import java.util.Locale
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlin.math.roundToInt
import coil.compose.AsyncImage
import com.example.R
import com.example.data.local.CacheManager
import com.example.data.model.VideoItem
import com.example.data.prefs.AppLanguage
import com.example.data.prefs.EqPreset
import com.example.data.prefs.ShieldSettings
import com.example.data.prefs.ThemeMode
import com.example.data.remote.ConnectionDiagnosticsReport
import com.example.ui.AccountUiState
import com.example.ui.CacheUiState
import com.example.ui.components.GlassIconTile
import com.example.ui.components.GlassPill
import com.example.ui.components.GlassSurfaceCard
import com.example.ui.components.HorizontalShelfVideoCard
import com.example.ui.theme.CobaltBevelBright
import com.example.ui.theme.CobaltBevelDeep
import com.example.ui.theme.CobaltBevelMid
import com.example.ui.theme.FrostedSkyLight
import com.example.util.NetworkStatus
import androidx.compose.foundation.border

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun LibraryScreen(
    accountState: AccountUiState,
    cacheState: CacheUiState,
    networkStatus: NetworkStatus = NetworkStatus(),
    diagnosticsReport: ConnectionDiagnosticsReport = ConnectionDiagnosticsReport(),
    sleepTimerRemainingSeconds: Int?,
    savedVideos: List<VideoItem>,
    watchHistory: List<VideoItem>,
    shieldSettings: ShieldSettings,
    sessionBlockedCount: Int,
    onSignInClick: () -> Unit,
    onWebSignInClick: () -> Unit,
    onSignOutClick: () -> Unit,
    onRefreshAccount: () -> Unit = {},
    onRunDiagnostics: () -> Unit = {},
    onOpenEq: () -> Unit,
    onOpenSleepTimer: () -> Unit,
    onClearCache: () -> Unit,
    onVideoClick: (VideoItem) -> Unit,
    onClearHistory: () -> Unit,
    onSetAdBlocker: (Boolean) -> Unit,
    onSetCosmeticFilter: (Boolean) -> Unit,
    onSetHideShorts: (Boolean) -> Unit,
    onSetFocusMode: (Boolean) -> Unit,
    onSetPreferWeb: (Boolean) -> Unit,
    onSetBackgroundPlay: (Boolean) -> Unit,
    onSetAutoplayNext: (Boolean) -> Unit,
    onSetEcoMode: (Boolean) -> Unit,
    onSetThemeMode: (ThemeMode) -> Unit,
    onSetLanguage: (AppLanguage) -> Unit,
    onSetShortcutBubbleOpacity: (Int) -> Unit = {},
    modifier: Modifier = Modifier
) {
    var showClearHistoryConfirm by remember { mutableStateOf(false) }

    val estimatedMinutesSaved = ((shieldSettings.totalAdsBlocked * 12L) / 60L).coerceAtLeast(0L)
    val timeSavedLabel = if (estimatedMinutesSaved >= 60) {
        "${estimatedMinutesSaved / 60}h ${estimatedMinutesSaved % 60}m"
    } else {
        "${estimatedMinutesSaved}m"
    }

    if (showClearHistoryConfirm) {
        AlertDialog(
            onDismissRequest = { showClearHistoryConfirm = false },
            title = {
                Text(
                    text = stringResource(R.string.library_clear_history_confirm),
                    style = MaterialTheme.typography.titleLarge
                )
            },
            text = {
                Text(
                    text = stringResource(R.string.library_clear_history_message),
                    style = MaterialTheme.typography.bodyMedium
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        showClearHistoryConfirm = false
                        onClearHistory()
                    },
                    modifier = Modifier.testTag("confirm_clear_watch_history_button")
                ) {
                    Text(stringResource(R.string.action_clear))
                }
            },
            dismissButton = {
                TextButton(
                    onClick = { showClearHistoryConfirm = false },
                    modifier = Modifier.testTag("cancel_clear_watch_history_button")
                ) {
                    Text(stringResource(R.string.action_cancel))
                }
            }
        )
    }

    LazyColumn(
        modifier = modifier
            .fillMaxSize()
            .testTag("library_screen"),
        contentPadding = PaddingValues(bottom = 96.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        // 1. Account Profile Header (Frosted Sapphire Glass Card)
        item {
            GlassSurfaceCard(
                shape = RoundedCornerShape(22.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 8.dp)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(16.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    val profile = accountState.profile
                    if (!profile?.avatarUrl.isNullOrBlank()) {
                        AsyncImage(
                            model = profile.avatarUrl,
                            contentDescription = stringResource(R.string.cd_user_avatar),
                            contentScale = ContentScale.Crop,
                            modifier = Modifier
                                .size(54.dp)
                                .clip(RoundedCornerShape(16.dp))
                                .border(
                                    1.5.dp,
                                    FrostedSkyLight.copy(alpha = 0.55f),
                                    RoundedCornerShape(16.dp)
                                )
                        )
                    } else {
                        GlassIconTile(
                            icon = Icons.Filled.AccountCircle,
                            contentDescription = null,
                            selected = true,
                            tileSize = 54.dp,
                            iconSize = 30.dp,
                            cornerRadius = 17.dp
                        )
                    }

                    Spacer(modifier = Modifier.width(14.dp))

                    Column(modifier = Modifier.weight(1f)) {
                        if (accountState.isLoadingData && profile == null) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                modifier = Modifier
                                    .padding(vertical = 8.dp)
                                    .testTag("you_account_loading")
                            ) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(18.dp),
                                    strokeWidth = 2.dp,
                                    color = MaterialTheme.colorScheme.primary
                                )
                                Text(
                                    text = stringResource(R.string.account_loading),
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                            }
                        } else if (accountState.isSignedIn || profile != null) {
                            val resolvedTitle = profile?.channelTitle?.ifBlank { profile.displayName }
                                ?.ifBlank { stringResource(R.string.account_web_session_active) }
                                ?: stringResource(R.string.account_web_session_active)
                            val resolvedSubtitle = profile?.email?.ifBlank {
                                profile.subscriberCountText.ifBlank {
                                    stringResource(R.string.account_signed_in_as)
                                }
                            } ?: stringResource(R.string.account_signed_in_as)

                            Text(
                                text = resolvedTitle,
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onSurface,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.testTag("you_account_name")
                            )
                            Text(
                                text = resolvedSubtitle,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.testTag("you_account_subtitle")
                            )
                            if (accountState.subscriptions.isNotEmpty() || accountState.playlists.isNotEmpty()) {
                                Spacer(modifier = Modifier.height(6.dp))
                                Surface(
                                    color = MaterialTheme.colorScheme.secondary.copy(alpha = 0.16f),
                                    shape = RoundedCornerShape(8.dp)
                                ) {
                                    Text(
                                        text = stringResource(
                                            R.string.account_sync_summary,
                                            accountState.subscriptions.size,
                                            accountState.playlists.size
                                        ),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.secondary,
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                                    )
                                }
                            }
                            if (!accountState.errorMessage.isNullOrBlank()) {
                                Spacer(modifier = Modifier.height(6.dp))
                                Surface(
                                    color = MaterialTheme.colorScheme.errorContainer,
                                    shape = RoundedCornerShape(8.dp)
                                ) {
                                    Text(
                                        text = accountState.errorMessage,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onErrorContainer,
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                    )
                                }
                            }
                            Spacer(modifier = Modifier.height(8.dp))
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                OutlinedButton(
                                    onClick = onRefreshAccount,
                                    enabled = !accountState.isLoadingData,
                                    shape = RoundedCornerShape(10.dp),
                                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                                    modifier = Modifier.testTag("you_refresh_account_button")
                                ) {
                                    if (accountState.isLoadingData) {
                                        CircularProgressIndicator(
                                            modifier = Modifier.size(14.dp),
                                            strokeWidth = 2.dp
                                        )
                                    } else {
                                        Icon(
                                            imageVector = Icons.Filled.Refresh,
                                            contentDescription = null,
                                            modifier = Modifier.size(15.dp)
                                        )
                                    }
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text(
                                        text = stringResource(R.string.action_refresh),
                                        style = MaterialTheme.typography.labelMedium
                                    )
                                }
                                OutlinedButton(
                                    onClick = onSignOutClick,
                                    shape = RoundedCornerShape(10.dp),
                                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                                    modifier = Modifier.testTag("you_sign_out_button")
                                ) {
                                    Icon(
                                        imageVector = Icons.AutoMirrored.Filled.Logout,
                                        contentDescription = null,
                                        modifier = Modifier.size(15.dp)
                                    )
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text(
                                        text = stringResource(R.string.account_sign_out),
                                        style = MaterialTheme.typography.labelMedium
                                    )
                                }
                            }
                        } else {
                            Text(
                                text = stringResource(R.string.account_guest_title),
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Spacer(modifier = Modifier.height(2.dp))
                            Text(
                                text = stringResource(R.string.account_guest_subtitle),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 2
                            )
                            if (accountState.hasWebYouTubeSession) {
                                Spacer(modifier = Modifier.height(6.dp))
                                Surface(
                                    color = MaterialTheme.colorScheme.secondary.copy(alpha = 0.16f),
                                    shape = RoundedCornerShape(8.dp)
                                ) {
                                    Text(
                                        text = stringResource(R.string.account_web_session_active),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.secondary,
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                                    )
                                }
                            }
                            if (!accountState.errorMessage.isNullOrBlank()) {
                                Spacer(modifier = Modifier.height(6.dp))
                                Surface(
                                    color = MaterialTheme.colorScheme.errorContainer,
                                    shape = RoundedCornerShape(8.dp)
                                ) {
                                    Text(
                                        text = accountState.errorMessage,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onErrorContainer,
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                    )
                                }
                            }
                            Spacer(modifier = Modifier.height(10.dp))
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Button(
                                    onClick = onSignInClick,
                                    enabled = !accountState.isAuthorizing,
                                    shape = RoundedCornerShape(10.dp),
                                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                                    modifier = Modifier.testTag("you_sign_in_button")
                                ) {
                                    if (accountState.isAuthorizing) {
                                        CircularProgressIndicator(
                                            modifier = Modifier.size(16.dp),
                                            strokeWidth = 2.dp,
                                            color = MaterialTheme.colorScheme.onPrimary
                                        )
                                    } else {
                                        Text(
                                            text = stringResource(R.string.account_sign_in_google),
                                            style = MaterialTheme.typography.labelMedium,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                }
                                OutlinedButton(
                                    onClick = onWebSignInClick,
                                    shape = RoundedCornerShape(10.dp),
                                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                                    modifier = Modifier.testTag("you_web_sign_in_button")
                                ) {
                                    Text(
                                        text = stringResource(R.string.account_sign_in_web_short),
                                        style = MaterialTheme.typography.labelMedium,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        // 2. Quick Utility Cards: Audio EQ + Sleep Timer + Clear Cache
        item {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                // Full-width Audio EQ Feature Card
                GlassSurfaceCard(
                    shape = RoundedCornerShape(20.dp),
                    highlighted = shieldSettings.audioEq.enabled,
                    accentColor = MaterialTheme.colorScheme.secondary,
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(20.dp))
                        .clickable(onClick = onOpenEq)
                        .testTag("you_audio_eq_card")
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            GlassIconTile(
                                icon = Icons.Filled.Equalizer,
                                contentDescription = null,
                                selected = shieldSettings.audioEq.enabled,
                                accentColor = MaterialTheme.colorScheme.secondary,
                                tileSize = 42.dp,
                                iconSize = 22.dp,
                                cornerRadius = 13.dp
                            )
                            Column {
                                Text(
                                    text = stringResource(R.string.eq_title),
                                    style = MaterialTheme.typography.titleSmall,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = stringResource(R.string.eq_subtitle),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                        Surface(
                            color = if (shieldSettings.audioEq.enabled) {
                                MaterialTheme.colorScheme.secondary
                            } else {
                                MaterialTheme.colorScheme.surfaceContainerHigh
                            },
                            shape = RoundedCornerShape(50)
                        ) {
                            val eqPresetLabelRes = when (shieldSettings.audioEq.preset) {
                                EqPreset.FLAT -> R.string.eq_preset_flat
                                EqPreset.BASS_BOOST -> R.string.eq_preset_bass
                                EqPreset.VOCAL -> R.string.eq_preset_vocal
                                EqPreset.POP -> R.string.eq_preset_pop
                                EqPreset.ROCK -> R.string.eq_preset_rock
                                EqPreset.CINEMA -> R.string.eq_preset_cinema
                                EqPreset.CUSTOM -> R.string.eq_preset_custom
                            }
                            Text(
                                text = if (shieldSettings.audioEq.enabled) {
                                    stringResource(eqPresetLabelRes)
                                } else {
                                    stringResource(R.string.eq_off_badge)
                                },
                                style = MaterialTheme.typography.labelSmall,
                                color = if (shieldSettings.audioEq.enabled) {
                                    MaterialTheme.colorScheme.onSecondary
                                } else {
                                    MaterialTheme.colorScheme.onSurfaceVariant
                                },
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                            )
                        }
                    }
                }

                // Side-by-side Sleep Timer + Clear Cache
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    val timerText = if (sleepTimerRemainingSeconds != null) {
                        val formatted = String.format(
                            Locale.US,
                            "%02d:%02d",
                            sleepTimerRemainingSeconds / 60,
                            sleepTimerRemainingSeconds % 60
                        )
                        stringResource(R.string.timer_active_desc, formatted)
                    } else {
                        stringResource(R.string.timer_inactive_desc)
                    }

                    GlassSurfaceCard(
                        shape = RoundedCornerShape(20.dp),
                        highlighted = sleepTimerRemainingSeconds != null,
                        accentColor = MaterialTheme.colorScheme.tertiary,
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(20.dp))
                            .clickable(onClick = onOpenSleepTimer)
                            .testTag("you_sleep_timer_card")
                    ) {
                        Column(modifier = Modifier.padding(14.dp)) {
                            GlassIconTile(
                                icon = Icons.Filled.Bedtime,
                                contentDescription = null,
                                selected = sleepTimerRemainingSeconds != null,
                                accentColor = MaterialTheme.colorScheme.tertiary,
                                tileSize = 38.dp,
                                iconSize = 20.dp,
                                cornerRadius = 12.dp
                            )
                            Spacer(modifier = Modifier.height(10.dp))
                            Text(
                                text = stringResource(R.string.timer_sheet_title),
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Spacer(modifier = Modifier.height(2.dp))
                            Text(
                                text = timerText,
                                style = MaterialTheme.typography.bodySmall,
                                color = if (sleepTimerRemainingSeconds != null) {
                                    MaterialTheme.colorScheme.tertiary
                                } else {
                                    MaterialTheme.colorScheme.onSurfaceVariant
                                },
                                maxLines = 2
                            )
                        }
                    }

                    GlassSurfaceCard(
                        shape = RoundedCornerShape(20.dp),
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(20.dp))
                            .clickable(enabled = !cacheState.isClearing, onClick = onClearCache)
                            .testTag("you_clear_cache_card")
                    ) {
                        Column(modifier = Modifier.padding(14.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                GlassIconTile(
                                    icon = Icons.Filled.CleaningServices,
                                    contentDescription = null,
                                    selected = false,
                                    accentColor = MaterialTheme.colorScheme.primary,
                                    tileSize = 38.dp,
                                    iconSize = 20.dp,
                                    cornerRadius = 12.dp
                                )
                                if (cacheState.isClearing) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(16.dp),
                                        strokeWidth = 2.dp
                                    )
                                }
                            }
                            Spacer(modifier = Modifier.height(10.dp))
                            Text(
                                text = stringResource(R.string.cache_clear_button),
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Spacer(modifier = Modifier.height(2.dp))
                            val cacheSubtitleText = when {
                                cacheState.didClear && cacheState.lastFreedBytes > 0L -> stringResource(
                                    R.string.cache_cleared_toast,
                                    CacheManager.formatBytes(cacheState.lastFreedBytes)
                                )
                                cacheState.didClear -> stringResource(R.string.cache_already_clean)
                                else -> stringResource(
                                    R.string.cache_size_label,
                                    CacheManager.formatBytes(cacheState.cacheBytes)
                                )
                            }
                            Text(
                                text = cacheSubtitleText,
                                style = MaterialTheme.typography.bodySmall,
                                color = if (cacheState.didClear) {
                                    MaterialTheme.colorScheme.secondary
                                } else {
                                    MaterialTheme.colorScheme.onSurfaceVariant
                                },
                                maxLines = 2
                            )
                        }
                    }
                }
            }
        }

        // 3. Horizontal Watch History Shelf
        item {
            Column(modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        GlassIconTile(
                            icon = Icons.Filled.History,
                            contentDescription = null,
                            tileSize = 30.dp,
                            iconSize = 16.dp,
                            cornerRadius = 9.dp
                        )
                        Text(
                            text = stringResource(R.string.library_tab_history),
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onBackground
                        )
                    }
                    if (watchHistory.isNotEmpty()) {
                        TextButton(
                            onClick = { showClearHistoryConfirm = true },
                            modifier = Modifier.testTag("clear_watch_history_button")
                        ) {
                            Text(
                                text = stringResource(R.string.action_clear),
                                style = MaterialTheme.typography.labelLarge
                            )
                        }
                    }
                }

                if (watchHistory.isEmpty()) {
                    Text(
                        text = stringResource(R.string.library_empty_history_subtitle),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp)
                    )
                } else {
                    Spacer(modifier = Modifier.height(6.dp))
                    LazyRow(
                        contentPadding = PaddingValues(horizontal = 16.dp),
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        items(watchHistory.take(15), key = { it.id }) { video ->
                            HorizontalShelfVideoCard(
                                video = video,
                                onClick = { onVideoClick(video) }
                            )
                        }
                    }
                }
            }
        }

        // 4. Horizontal Saved / Watch Later Shelf
        item {
            Column(modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    GlassIconTile(
                        icon = Icons.Filled.Bookmark,
                        contentDescription = null,
                        selected = true,
                        tileSize = 30.dp,
                        iconSize = 16.dp,
                        cornerRadius = 9.dp
                    )
                    Text(
                        text = stringResource(R.string.library_tab_saved),
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onBackground
                    )
                }

                if (savedVideos.isEmpty()) {
                    Text(
                        text = stringResource(R.string.library_empty_saved_subtitle),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp)
                    )
                } else {
                    Spacer(modifier = Modifier.height(8.dp))
                    LazyRow(
                        contentPadding = PaddingValues(horizontal = 16.dp),
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        items(savedVideos, key = { it.id }) { video ->
                            HorizontalShelfVideoCard(
                                video = video,
                                onClick = { onVideoClick(video) }
                            )
                        }
                    }
                }
            }
        }

        // 5. Language + Theme Card (Frosted Sapphire Glass Card)
        item {
            GlassSurfaceCard(
                shape = RoundedCornerShape(22.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp)
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        GlassIconTile(
                            icon = Icons.Filled.Translate,
                            contentDescription = null,
                            selected = true,
                            tileSize = 30.dp,
                            iconSize = 16.dp,
                            cornerRadius = 9.dp
                        )
                        Text(
                            text = stringResource(R.string.setting_language_title),
                            style = MaterialTheme.typography.titleSmall,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                    }
                    Spacer(modifier = Modifier.height(10.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OptionPill(
                            label = stringResource(R.string.lang_vietnamese),
                            selected = shieldSettings.language == AppLanguage.VI,
                            onClick = { onSetLanguage(AppLanguage.VI) },
                            modifier = Modifier
                                .weight(1f)
                                .testTag("lang_vi_button")
                        )
                        OptionPill(
                            label = stringResource(R.string.lang_english),
                            selected = shieldSettings.language == AppLanguage.EN,
                            onClick = { onSetLanguage(AppLanguage.EN) },
                            modifier = Modifier
                                .weight(1f)
                                .testTag("lang_en_button")
                        )
                    }

                    HorizontalDivider(
                        color = MaterialTheme.colorScheme.outline.copy(alpha = 0.3f),
                        modifier = Modifier.padding(vertical = 14.dp)
                    )

                    Text(
                        text = stringResource(R.string.setting_theme_title),
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Spacer(modifier = Modifier.height(10.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OptionPill(
                            label = stringResource(R.string.setting_theme_dark),
                            selected = shieldSettings.themeMode == ThemeMode.DARK,
                            onClick = { onSetThemeMode(ThemeMode.DARK) },
                            modifier = Modifier
                                .weight(1f)
                                .testTag("theme_dark_button")
                        )
                        OptionPill(
                            label = stringResource(R.string.setting_theme_light),
                            selected = shieldSettings.themeMode == ThemeMode.LIGHT,
                            onClick = { onSetThemeMode(ThemeMode.LIGHT) },
                            modifier = Modifier
                                .weight(1f)
                                .testTag("theme_light_button")
                        )
                        OptionPill(
                            label = stringResource(R.string.setting_theme_system),
                            selected = shieldSettings.themeMode == ThemeMode.SYSTEM,
                            onClick = { onSetThemeMode(ThemeMode.SYSTEM) },
                            modifier = Modifier
                                .weight(1f)
                                .testTag("theme_system_button")
                        )
                    }

                    HorizontalDivider(
                        color = MaterialTheme.colorScheme.outline.copy(alpha = 0.3f),
                        modifier = Modifier.padding(vertical = 14.dp)
                    )

                    ShortcutBubbleOpacitySection(
                        opacityPercent = shieldSettings.shortcutBubbleOpacityPercent,
                        onOpacityChange = onSetShortcutBubbleOpacity
                    )
                }
            }
        }

        // 6. Ad-Shield Hero Stats Banner (3D Frosted Sapphire Glass Artwork)
        item {
            Surface(
                shape = RoundedCornerShape(24.dp),
                border = BorderStroke(
                    1.2.dp,
                    FrostedSkyLight.copy(alpha = 0.48f)
                ),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp)
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(178.dp)
                ) {
                    Image(
                        painter = painterResource(id = R.drawable.img_sapphire_shield_banner_1797310472009),
                        contentDescription = stringResource(R.string.cd_shield_banner),
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize()
                    )
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .background(
                                Brush.verticalGradient(
                                    listOf(Color(0x70060F24), Color(0xDC060E21))
                                )
                            )
                    )
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(16.dp),
                        verticalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            GlassIconTile(
                                icon = Icons.Filled.Shield,
                                contentDescription = null,
                                selected = true,
                                accentColor = MaterialTheme.colorScheme.secondary,
                                tileSize = 32.dp,
                                iconSize = 18.dp,
                                cornerRadius = 10.dp
                            )
                            Text(
                                text = stringResource(R.string.shield_dashboard_title),
                                style = MaterialTheme.typography.titleMedium,
                                color = Color.White
                            )
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            ShieldMetricBox(
                                value = shieldSettings.totalAdsBlocked.toString(),
                                label = stringResource(R.string.shield_total_blocked),
                                accent = Color(0xFF6BE2FF),
                                modifier = Modifier.weight(1f)
                            )
                            ShieldMetricBox(
                                value = sessionBlockedCount.toString(),
                                label = stringResource(R.string.shield_session_label),
                                accent = FrostedSkyLight,
                                modifier = Modifier.weight(1f)
                            )
                            ShieldMetricBox(
                                value = timeSavedLabel,
                                label = stringResource(R.string.shield_time_saved),
                                accent = Color(0xFFB3C3FF),
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                }
            }
        }

        // 7. Playback & Ad-Shield Toggles (Frosted Sapphire Glass Card)
        item {
            GlassSurfaceCard(
                shape = RoundedCornerShape(22.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp)
            ) {
                Column(modifier = Modifier.fillMaxWidth()) {
                    ShieldToggleRow(
                        title = stringResource(R.string.eco_mode_title),
                        subtitle = stringResource(R.string.eco_mode_desc),
                        checked = shieldSettings.ecoModeEnabled,
                        onCheckedChange = onSetEcoMode,
                        testTag = "toggle_eco_mode"
                    )
                    HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.3f))
                    ShieldToggleRow(
                        title = stringResource(R.string.bg_play_title),
                        subtitle = stringResource(R.string.bg_play_desc),
                        checked = shieldSettings.backgroundPlayEnabled,
                        onCheckedChange = onSetBackgroundPlay,
                        testTag = "toggle_background_play"
                    )
                    HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.3f))
                    ShieldToggleRow(
                        title = stringResource(R.string.autoplay_title),
                        subtitle = stringResource(R.string.autoplay_desc),
                        checked = shieldSettings.autoplayNextEnabled,
                        onCheckedChange = onSetAutoplayNext,
                        testTag = "toggle_autoplay_next"
                    )
                    HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.3f))
                    ShieldToggleRow(
                        title = stringResource(R.string.setting_ad_block_title),
                        subtitle = stringResource(R.string.setting_ad_block_desc),
                        checked = shieldSettings.adBlockerEnabled,
                        onCheckedChange = onSetAdBlocker,
                        testTag = "toggle_ad_blocker"
                    )
                    HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.3f))
                    ShieldToggleRow(
                        title = stringResource(R.string.setting_cosmetic_title),
                        subtitle = stringResource(R.string.setting_cosmetic_desc),
                        checked = shieldSettings.cosmeticFilterEnabled,
                        onCheckedChange = onSetCosmeticFilter,
                        testTag = "toggle_cosmetic_filter"
                    )
                    HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.3f))
                    ShieldToggleRow(
                        title = stringResource(R.string.setting_hide_shorts_title),
                        subtitle = stringResource(R.string.setting_hide_shorts_desc),
                        checked = shieldSettings.hideShorts,
                        onCheckedChange = onSetHideShorts,
                        testTag = "toggle_hide_shorts"
                    )
                    HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.3f))
                    ShieldToggleRow(
                        title = stringResource(R.string.setting_focus_mode_title),
                        subtitle = stringResource(R.string.setting_focus_mode_desc),
                        checked = shieldSettings.focusMode,
                        onCheckedChange = onSetFocusMode,
                        testTag = "toggle_focus_mode"
                    )
                    HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.3f))
                    ShieldToggleRow(
                        title = stringResource(R.string.setting_default_web_title),
                        subtitle = stringResource(R.string.setting_default_web_desc),
                        checked = shieldSettings.preferWebPlayer,
                        onCheckedChange = onSetPreferWeb,
                        testTag = "toggle_prefer_web"
                    )
                }
            }
        }
    }
}

@Composable
private fun ShieldMetricBox(
    value: String,
    label: String,
    accent: Color,
    modifier: Modifier = Modifier
) {
    Surface(
        color = Color(0x550F264C),
        shape = RoundedCornerShape(14.dp),
        border = BorderStroke(1.dp, FrostedSkyLight.copy(alpha = 0.28f)),
        modifier = modifier
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 9.dp),
            horizontalAlignment = Alignment.Start
        ) {
            Text(
                text = value,
                style = MaterialTheme.typography.titleLarge,
                color = accent,
                maxLines = 1
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                color = Color.White.copy(alpha = 0.78f),
                maxLines = 1
            )
        }
    }
}

@Composable
private fun ShieldToggleRow(
    title: String,
    subtitle: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
    testTag: String
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onCheckedChange(!checked) }
            .padding(horizontal = 16.dp, vertical = 14.dp)
            .testTag(testTag),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = title,
                style = MaterialTheme.typography.titleSmall,
                color = MaterialTheme.colorScheme.onSurface
            )
            Spacer(modifier = Modifier.height(2.dp))
            Text(
                text = subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        Spacer(modifier = Modifier.width(12.dp))
        Switch(
            checked = checked,
            onCheckedChange = onCheckedChange,
            colors = SwitchDefaults.colors(
                checkedThumbColor = MaterialTheme.colorScheme.onSecondary,
                checkedTrackColor = MaterialTheme.colorScheme.secondary
            )
        )
    }
}

@Composable
private fun OptionPill(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    GlassPill(
        label = label,
        selected = selected,
        onClick = onClick,
        cornerRadius = 12.dp,
        modifier = modifier.heightIn(min = 42.dp)
    )
}

@Composable
private fun ShortcutBubbleOpacitySection(
    opacityPercent: Int,
    onOpacityChange: (Int) -> Unit
) {
    val clampedExternal = opacityPercent.coerceIn(0, 100)
    var sliderValue by remember(clampedExternal) {
        mutableFloatStateOf(clampedExternal.toFloat())
    }
    val displayPercent = sliderValue.roundToInt().coerceIn(0, 100)
    val previewAlpha = displayPercent / 100f
    val presets = remember { listOf(0, 30, 60, 100) }

    Column(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            GlassIconTile(
                icon = Icons.Filled.Apps,
                contentDescription = null,
                selected = true,
                accentColor = MaterialTheme.colorScheme.secondary,
                tileSize = 34.dp,
                iconSize = 18.dp,
                cornerRadius = 10.dp
            )
            Text(
                text = stringResource(R.string.setting_bubble_opacity_title),
                style = MaterialTheme.typography.titleSmall,
                color = MaterialTheme.colorScheme.onSurface,
                modifier = Modifier.weight(1f)
            )
            Surface(
                color = MaterialTheme.colorScheme.secondary.copy(alpha = 0.16f),
                shape = RoundedCornerShape(10.dp),
                border = BorderStroke(
                    1.dp,
                    MaterialTheme.colorScheme.secondary.copy(alpha = 0.42f)
                ),
                modifier = Modifier.testTag("bubble_opacity_value_badge")
            ) {
                Text(
                    text = if (displayPercent == 0) {
                        stringResource(R.string.setting_bubble_opacity_hidden_badge)
                    } else {
                        "$displayPercent%"
                    },
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.secondary,
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                )
            }
        }

        Spacer(modifier = Modifier.height(6.dp))

        Text(
            text = stringResource(R.string.setting_bubble_opacity_desc),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )

        Spacer(modifier = Modifier.height(12.dp))

        // Live mini video-screen preview showing the floating shortcut bubble opacity
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(72.dp)
                .clip(RoundedCornerShape(16.dp))
                .background(
                    Brush.horizontalGradient(
                        colors = listOf(
                            Color(0xFF071022),
                            Color(0xFF10203D),
                            Color(0xFF09142A)
                        )
                    )
                )
                .border(
                    width = 1.dp,
                    color = FrostedSkyLight.copy(alpha = 0.24f),
                    shape = RoundedCornerShape(16.dp)
                )
                .padding(horizontal = 14.dp)
        ) {
            // Subtle center play indicator to evoke the video playback canvas
            Box(
                modifier = Modifier
                    .align(Alignment.Center)
                    .size(32.dp)
                    .clip(CircleShape)
                    .background(Color.White.copy(alpha = 0.08f))
                    .border(1.dp, Color.White.copy(alpha = 0.14f), CircleShape),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.Filled.PlayArrow,
                    contentDescription = null,
                    tint = Color.White.copy(alpha = 0.45f),
                    modifier = Modifier.size(18.dp)
                )
            }

            // Right-edge floating shortcut orb preview
            Box(
                modifier = Modifier
                    .align(Alignment.CenterEnd)
                    .size(44.dp),
                contentAlignment = Alignment.Center
            ) {
                // Subtle guide ring visible only near 0% so users know the touch zone remains active
                if (displayPercent <= 15) {
                    Box(
                        modifier = Modifier
                            .size(42.dp)
                            .clip(CircleShape)
                            .border(
                                width = 1.dp,
                                color = FrostedSkyLight.copy(alpha = 0.26f),
                                shape = CircleShape
                            )
                    )
                }

                val dynamicElevation = (8f * previewAlpha).dp
                Box(
                    modifier = Modifier
                        .size(42.dp)
                        .graphicsLayer { alpha = previewAlpha }
                        .shadow(
                            elevation = dynamicElevation,
                            shape = CircleShape,
                            ambientColor = CobaltBevelBright.copy(alpha = 0.55f * previewAlpha),
                            spotColor = CobaltBevelBright.copy(alpha = 0.65f * previewAlpha)
                        )
                        .clip(CircleShape)
                        .background(
                            Brush.linearGradient(
                                colors = listOf(
                                    CobaltBevelBright,
                                    CobaltBevelMid,
                                    CobaltBevelDeep
                                )
                            )
                        )
                        .border(
                            width = 1.dp,
                            color = FrostedSkyLight.copy(alpha = 0.65f),
                            shape = CircleShape
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Filled.Apps,
                        contentDescription = stringResource(
                            R.string.setting_bubble_opacity_preview_cd,
                            displayPercent
                        ),
                        tint = Color.White,
                        modifier = Modifier.size(20.dp)
                    )
                }
            }
        }

        Spacer(modifier = Modifier.height(6.dp))

        Slider(
            value = sliderValue,
            onValueChange = { raw ->
                sliderValue = raw.coerceIn(0f, 100f)
            },
            onValueChangeFinished = {
                onOpacityChange(sliderValue.roundToInt().coerceIn(0, 100))
            },
            valueRange = 0f..100f,
            colors = SliderDefaults.colors(
                thumbColor = MaterialTheme.colorScheme.secondary,
                activeTrackColor = MaterialTheme.colorScheme.secondary,
                inactiveTrackColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f)
            ),
            modifier = Modifier
                .fillMaxWidth()
                .testTag("bubble_opacity_slider")
        )

        Spacer(modifier = Modifier.height(4.dp))

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            presets.forEach { preset ->
                OptionPill(
                    label = "$preset%",
                    selected = displayPercent == preset,
                    onClick = {
                        sliderValue = preset.toFloat()
                        onOpacityChange(preset)
                    },
                    modifier = Modifier
                        .weight(1f)
                        .testTag("bubble_opacity_preset_$preset")
                )
            }
        }
    }
}

