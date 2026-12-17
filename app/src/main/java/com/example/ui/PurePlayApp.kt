package com.example.ui

import android.Manifest
import android.app.Activity
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.os.Build
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.WebChromeClient
import android.widget.FrameLayout
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.displayCutoutPadding
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccountCircle
import androidx.compose.material.icons.filled.CenterFocusStrong
import androidx.compose.material.icons.filled.CloudOff
import androidx.compose.material.icons.filled.FullscreenExit
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Language
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Subscriptions
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material.icons.outlined.AccountCircle
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Language
import androidx.compose.material.icons.outlined.Subscriptions
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.ripple
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.movableContentOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.R
import com.example.auth.GoogleYouTubeAuthManager
import com.example.auth.YouTubeAuthStepResult
import com.example.data.prefs.AppLanguage
import com.example.ui.components.AudioEqualizerSheet
import com.example.ui.components.FullScreenAuthBrowserOverlay
import com.example.ui.components.GlassIconButton
import com.example.ui.components.GlassNavTabIcon
import com.example.ui.components.PasteLinkDialog
import com.example.ui.components.PlayerQuickSettingsSheet
import com.example.ui.components.PureFocusFullscreenChrome
import com.example.ui.components.ShieldedVideoWebView
import com.example.ui.components.SleepTimerSheet
import androidx.compose.material3.NavigationRailItemDefaults
import androidx.compose.ui.graphics.Brush
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import com.example.ui.theme.FrostedSkyLight
import com.example.ui.screens.DiscoverScreen
import com.example.ui.screens.LibraryScreen
import com.example.ui.screens.MiniPlayerBar
import com.example.ui.screens.PlayerScreenOverlay
import com.example.ui.screens.SearchScreen
import com.example.ui.screens.SubscriptionsScreen
import com.example.ui.screens.WebYouTubeScreen
import com.example.ui.theme.PurePlayTheme
import com.example.util.DisplayOptimizationHelper
import kotlinx.coroutines.launch
import java.util.Locale

private data class NavDestination(
    val tab: MainTab,
    val labelRes: Int,
    val selectedIcon: ImageVector,
    val unselectedIcon: ImageVector,
    val testTag: String
)

private val navDestinations = listOf(
    NavDestination(
        tab = MainTab.HOME,
        labelRes = R.string.nav_home,
        selectedIcon = Icons.Filled.Home,
        unselectedIcon = Icons.Outlined.Home,
        testTag = "nav_home"
    ),
    NavDestination(
        tab = MainTab.SUBSCRIPTIONS,
        labelRes = R.string.nav_subscriptions,
        selectedIcon = Icons.Filled.Subscriptions,
        unselectedIcon = Icons.Outlined.Subscriptions,
        testTag = "nav_subscriptions"
    ),
    NavDestination(
        tab = MainTab.WEB_YT,
        labelRes = R.string.nav_web,
        selectedIcon = Icons.Filled.Language,
        unselectedIcon = Icons.Outlined.Language,
        testTag = "nav_web"
    ),
    NavDestination(
        tab = MainTab.YOU,
        labelRes = R.string.nav_you,
        selectedIcon = Icons.Filled.AccountCircle,
        unselectedIcon = Icons.Outlined.AccountCircle,
        testTag = "nav_you"
    )
)

@Composable
private fun LocalizedAppContent(
    language: AppLanguage,
    content: @Composable () -> Unit
) {
    val baseContext = LocalContext.current
    val baseConfig = LocalConfiguration.current

    val localizedState = remember(language, baseConfig) {
        val locale = Locale.forLanguageTag(language.code)
        Locale.setDefault(locale)
        val config = Configuration(baseConfig).apply {
            setLocale(locale)
        }
        val localizedContext = baseContext.createConfigurationContext(config)
        Pair(localizedContext, config)
    }

    CompositionLocalProvider(
        LocalContext provides localizedState.first,
        LocalConfiguration provides localizedState.second
    ) {
        content()
    }
}

@Composable
fun PurePlayApp(
    viewModel: PurePlayViewModel,
    isInPipMode: Boolean = false,
    onRequestEnterPip: () -> Unit = {},
    onUpdateAutoPip: (Boolean) -> Unit = {}
) {
    val shieldSettings by viewModel.shieldSettings.collectAsStateWithLifecycle()
    val selectedTab by viewModel.selectedTab.collectAsStateWithLifecycle()
    val isSearchOpen by viewModel.isSearchOpen.collectAsStateWithLifecycle()
    val selectedCategory by viewModel.selectedCategory.collectAsStateWithLifecycle()
    val feedState by viewModel.feedState.collectAsStateWithLifecycle()
    val isRefreshingFeed by viewModel.isRefreshingFeed.collectAsStateWithLifecycle()
    val searchState by viewModel.searchState.collectAsStateWithLifecycle()
    val recentSearches by viewModel.recentSearches.collectAsStateWithLifecycle()
    val savedVideos by viewModel.savedVideos.collectAsStateWithLifecycle()
    val watchHistory by viewModel.watchHistory.collectAsStateWithLifecycle()
    val playerState by viewModel.playerState.collectAsStateWithLifecycle()
    val accountState by viewModel.accountState.collectAsStateWithLifecycle()
    val cacheState by viewModel.cacheState.collectAsStateWithLifecycle()
    val sessionBlocked by viewModel.sessionBlockedCount.collectAsStateWithLifecycle()
    val showPasteDialog by viewModel.showPasteDialog.collectAsStateWithLifecycle()
    val pasteError by viewModel.pasteError.collectAsStateWithLifecycle()
    val showSleepTimerSheet by viewModel.showSleepTimerSheet.collectAsStateWithLifecycle()
    val showEqSheet by viewModel.showEqSheet.collectAsStateWithLifecycle()
    val showQuickSettingsSheet by viewModel.showQuickSettingsSheet.collectAsStateWithLifecycle()
    val fullScreenAuthUrl by viewModel.fullScreenAuthUrl.collectAsStateWithLifecycle()
    val webReloadCounter by viewModel.webReloadCounter.collectAsStateWithLifecycle()
    val networkStatus by viewModel.networkStatus.collectAsStateWithLifecycle()
    val diagnosticsState by viewModel.diagnosticsState.collectAsStateWithLifecycle()

    val savedIds = remember(savedVideos) { savedVideos.map { it.id }.toSet() }
    val coroutineScope = rememberCoroutineScope()
    val hostContext = LocalContext.current
    val activity = hostContext as? Activity

    // Runtime notification permission request for Android 13+ background playback notification
    val notifPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { /* Service degrades gracefully if denied */ }

    LaunchedEffect(playerState.activeVideo != null, shieldSettings.backgroundPlayEnabled) {
        val hasActiveVideo = playerState.activeVideo != null
        onUpdateAutoPip(hasActiveVideo)
        if (!hasActiveVideo) {
            // Reset per-window brightness back to system auto when player is closed
            activity?.let { act ->
                runCatching {
                    val lp = act.window.attributes
                    if (lp.screenBrightness != WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE) {
                        lp.screenBrightness = WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE
                        act.window.attributes = lp
                    }
                }
            }
        }
        if (hasActiveVideo && shieldSettings.backgroundPlayEnabled && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                hostContext,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                notifPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
    }

    // Dynamically unlock 90Hz/120Hz/144Hz & Wide Color Gamut on flagship screens, or save battery at 60Hz in Eco Mode
    LaunchedEffect(activity, shieldSettings.ecoModeEnabled) {
        activity?.let { act ->
            DisplayOptimizationHelper.applyOptimalDisplaySettings(
                activity = act,
                ecoModeEnabled = shieldSettings.ecoModeEnabled
            )
        }
    }

    // OAuth Consent IntentSender Launcher for Google Identity AuthorizationClient
    val youtubeConsentLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartIntentSenderForResult()
    ) { activityResult ->
        if (activityResult.resultCode != Activity.RESULT_OK) {
            viewModel.setAuthLoading(false)
            return@rememberLauncherForActivityResult
        }
        GoogleYouTubeAuthManager.extractTokenFromIntent(hostContext, activityResult.data)
            .onSuccess { token -> viewModel.onYouTubeTokenAcquired(token) }
            .onFailure { err ->
                when {
                    GoogleYouTubeAuthManager.isCancellationError(err) -> {
                        viewModel.setAuthLoading(false)
                    }
                    GoogleYouTubeAuthManager.isApiConsoleUnregisteredError(err) -> {
                        viewModel.setAuthLoading(false)
                        viewModel.openFullScreenAuthBrowser()
                    }
                    else -> {
                        viewModel.onAuthError(
                            GoogleYouTubeAuthManager.toUserFriendlyAuthError(err, shieldSettings.language.code)
                        )
                    }
                }
            }
    }

    fun requestYouTubeAuthorization() {
        val act = activity ?: return
        if (accountState.isAuthorizing) return
        if (!GoogleYouTubeAuthManager.isNativeOAuthConfigured()) {
            viewModel.setAuthLoading(false)
            viewModel.openFullScreenAuthBrowser()
            return
        }
        coroutineScope.launch {
            viewModel.setAuthLoading(true)
            GoogleYouTubeAuthManager.authorizeYouTubeReadOnly(act)
                .onSuccess { step ->
                    when (step) {
                        is YouTubeAuthStepResult.Authorized -> {
                            viewModel.onYouTubeTokenAcquired(step.accessToken)
                        }
                        is YouTubeAuthStepResult.NeedsConsent -> {
                            youtubeConsentLauncher.launch(
                                IntentSenderRequest.Builder(step.pendingIntent.intentSender).build()
                            )
                        }
                    }
                }
                .onFailure { err ->
                    when {
                        GoogleYouTubeAuthManager.isCancellationError(err) -> {
                            viewModel.setAuthLoading(false)
                        }
                        GoogleYouTubeAuthManager.isApiConsoleUnregisteredError(err) -> {
                            viewModel.setAuthLoading(false)
                            viewModel.openFullScreenAuthBrowser()
                        }
                        else -> {
                            viewModel.onAuthError(
                                GoogleYouTubeAuthManager.toUserFriendlyAuthError(err, shieldSettings.language.code)
                            )
                        }
                    }
                }
        }
    }

    fun startFullGoogleYouTubeSignIn() {
        // Single unified sign-in flow: NEVER trigger both CredentialManager AND AuthorizationClient
        // back-to-back (which previously popped "Choose an account" twice!).
        // If native OAuth is not configured or fails registration, smoothly open the built-in
        // full-screen Google/YouTube Sign-In browser which syncs profile, subscriptions, liked videos, and playlists.
        requestYouTubeAuthorization()
    }

    fun performSignOut() {
        coroutineScope.launch {
            GoogleYouTubeAuthManager.signOut(hostContext)
            viewModel.signOutAccount()
        }
    }

    var customFullscreenView by remember { mutableStateOf<View?>(null) }
    var customFullscreenCallback by remember { mutableStateOf<WebChromeClient.CustomViewCallback?>(null) }
    val isInAnyFullscreen = customFullscreenView != null || playerState.isFullscreen || playerState.isPureFocusMode

    fun exitFullscreenCompletely() {
        customFullscreenCallback?.onCustomViewHidden()
        customFullscreenView = null
        customFullscreenCallback = null
        viewModel.exitPureFocusMode()
    }

    LaunchedEffect(isInAnyFullscreen, isInPipMode) {
        val act = activity ?: return@LaunchedEffect
        val controller = WindowCompat.getInsetsController(act.window, act.window.decorView)
        if (isInAnyFullscreen && !isInPipMode) {
            controller.systemBarsBehavior =
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            controller.hide(WindowInsetsCompat.Type.systemBars())
            act.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        } else {
            controller.show(WindowInsetsCompat.Type.systemBars())
            act.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
        }
    }

    DisposableEffect(Unit) {
        onDispose {
            activity?.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
        }
    }

    BackHandler(enabled = selectedTab != MainTab.HOME && !isSearchOpen && !playerState.isExpanded && !isInAnyFullscreen) {
        viewModel.selectTab(MainTab.HOME)
    }

    BackHandler(enabled = isInAnyFullscreen) {
        exitFullscreenCompletely()
    }

    LocalizedAppContent(language = shieldSettings.language) {
        PurePlayTheme(themeMode = shieldSettings.themeMode) {
            // Persistent Movable Video WebView Surface across Expanded, Minimized, Fullscreen, and PiP!
            val movablePlayerSurface = remember {
                movableContentOf<Modifier> { surfaceModifier ->
                    val currentPlayer by viewModel.playerState.collectAsStateWithLifecycle()
                    val currentShield by viewModel.shieldSettings.collectAsStateWithLifecycle()
                    val currentNet by viewModel.networkStatus.collectAsStateWithLifecycle()
                    val currentVid = currentPlayer.activeVideo
                    if (currentVid != null) {
                        ShieldedVideoWebView(
                            videoId = currentVid.id,
                            mode = currentPlayer.mode,
                            shieldSettings = currentShield,
                            playbackSpeed = currentPlayer.playbackSpeed,
                            isLooping = currentPlayer.isLooping,
                            audioOnlyMode = currentPlayer.audioOnlyMode,
                            isFullscreen = currentPlayer.isFullscreen || currentPlayer.isPureFocusMode,
                            pureFocusMode = currentPlayer.isPureFocusMode,
                            gesturesEnabled = !isInPipMode,
                            pauseSignalCounter = currentPlayer.pauseSignalCounter,
                            playPauseToggleCounter = currentPlayer.playPauseToggleCounter,
                            reloadSignalCounter = currentPlayer.reloadSignalCounter,
                            seekCommand = currentPlayer.seekCommand,
                            isOnline = currentNet.isOnline,
                            onAdBlocked = viewModel::onAdBlocked,
                            onVideoEnded = viewModel::onVideoEnded,
                            onPlaybackStateChanged = viewModel::onPlaybackStateChanged,
                            onOpenFullScreenAuthBrowser = viewModel::openFullScreenAuthBrowser,
                            onAutoSwitchToCleanWeb = { viewModel.switchPlayerMode(PlayerMode.CLEAN_WEB) },
                            onAutoFallbackToEmbed = { viewModel.switchPlayerMode(PlayerMode.CLEAN_EMBED) },
                            onGestureSeekSeconds = viewModel::seekBySeconds,
                            onSwipeUpFullscreen = {
                                if (!currentPlayer.isFullscreen && !currentPlayer.isPureFocusMode) {
                                    viewModel.setFullscreen(true)
                                }
                            },
                            onSwipeDownShrink = {
                                if (currentPlayer.isFullscreen || currentPlayer.isPureFocusMode || customFullscreenView != null) {
                                    exitFullscreenCompletely()
                                } else {
                                    viewModel.minimizePlayer()
                                }
                            },
                            onEnterFullscreen = { view, cb ->
                                customFullscreenView = view
                                customFullscreenCallback = cb
                            },
                            onExitFullscreen = { exitFullscreenCompletely() },
                            modifier = surfaceModifier
                        )
                    }
                }
            }

            // Clean Picture-in-Picture Minimal Viewport
            if (isInPipMode && playerState.activeVideo != null) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(Color.Black)
                ) {
                    movablePlayerSurface(Modifier.fillMaxSize())
                }
                return@PurePlayTheme
            }

            BoxWithConstraints(
                modifier = Modifier
                    .fillMaxSize()
                    .background(MaterialTheme.colorScheme.background)
            ) {
                val useNavigationRail = maxWidth >= 700.dp

                // Strict single-active-WebView policy:
                // Keep minimized player WebView at a valid 16:9 size BEHIND the opaque Scaffold
                // (never wrapped in .alpha(0f), which forces an offscreen FBO compositing layer
                // that crashes Chromium's renderer with code -1), and yield whenever WebYouTube
                // or FullScreenAuthBrowserOverlay owns the shared sandboxed renderer process.
                val canHostMinimizedPlayer = playerState.activeVideo != null &&
                    !playerState.isExpanded &&
                    !playerState.isFullscreen &&
                    !playerState.isPureFocusMode &&
                    customFullscreenView == null &&
                    selectedTab != MainTab.WEB_YT &&
                    fullScreenAuthUrl == null
                if (canHostMinimizedPlayer) {
                    Box(
                        modifier = Modifier.size(width = 160.dp, height = 90.dp)
                    ) {
                        movablePlayerSurface(Modifier.fillMaxSize())
                    }
                }

                Row(modifier = Modifier.fillMaxSize()) {
                    if (useNavigationRail && !isInAnyFullscreen) {
                        NavigationRail(
                            containerColor = MaterialTheme.colorScheme.surface,
                            modifier = Modifier.statusBarsPadding()
                        ) {
                            navDestinations.forEach { dest ->
                                val isSelected = selectedTab == dest.tab && !isSearchOpen
                                NavigationRailItem(
                                    selected = isSelected,
                                    onClick = { viewModel.selectTab(dest.tab) },
                                    icon = {
                                        GlassNavTabIcon(
                                            icon = if (isSelected) dest.selectedIcon else dest.unselectedIcon,
                                            contentDescription = stringResource(dest.labelRes),
                                            selected = isSelected,
                                            tileSize = 42.dp,
                                            iconSize = 22.dp,
                                            cornerRadius = 13.dp
                                        )
                                    },
                                    label = { Text(stringResource(dest.labelRes)) },
                                    colors = NavigationRailItemDefaults.colors(
                                        selectedIconColor = Color.White,
                                        selectedTextColor = MaterialTheme.colorScheme.primary,
                                        indicatorColor = Color.Transparent,
                                        unselectedIconColor = MaterialTheme.colorScheme.onSurfaceVariant,
                                        unselectedTextColor = MaterialTheme.colorScheme.onSurfaceVariant
                                    ),
                                    modifier = Modifier.testTag(dest.testTag)
                                )
                            }
                        }
                    }

                    Scaffold(
                        modifier = Modifier.fillMaxSize(),
                        contentWindowInsets = WindowInsets.safeDrawing,
                        containerColor = MaterialTheme.colorScheme.background,
                        bottomBar = {
                            if (!useNavigationRail && !isInAnyFullscreen) {
                                Column {
                                    val activeVid = playerState.activeVideo
                                    AnimatedVisibility(
                                        visible = activeVid != null && !playerState.isExpanded,
                                        enter = slideInVertically { it } + fadeIn(),
                                        exit = slideOutVertically { it } + fadeOut()
                                    ) {
                                        if (activeVid != null) {
                                            MiniPlayerBar(
                                                video = activeVid,
                                                isPlaying = playerState.isPlaying,
                                                onExpand = { viewModel.expandPlayer() },
                                                onPlayPause = { viewModel.togglePlayPause() },
                                                onClose = { viewModel.closePlayer() }
                                            )
                                        }
                                    }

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
                                    Surface(
                                        color = MaterialTheme.colorScheme.surface,
                                        tonalElevation = 0.dp,
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .navigationBarsPadding()
                                                .selectableGroup()
                                                .padding(horizontal = 10.dp, vertical = 8.dp),
                                            horizontalArrangement = Arrangement.SpaceEvenly,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            navDestinations.forEach { dest ->
                                                val isSelected = selectedTab == dest.tab && !isSearchOpen
                                                val labelText = stringResource(dest.labelRes)
                                                val interactionSource = remember { MutableInteractionSource() }
                                                Column(
                                                    modifier = Modifier
                                                        .weight(1f)
                                                        .defaultMinSize(minHeight = 68.dp)
                                                        .clip(RoundedCornerShape(16.dp))
                                                        .selectable(
                                                            selected = isSelected,
                                                            onClick = { viewModel.selectTab(dest.tab) },
                                                            role = Role.Tab,
                                                            interactionSource = interactionSource,
                                                            indication = ripple(bounded = true)
                                                        )
                                                        .padding(vertical = 4.dp)
                                                        .testTag(dest.testTag),
                                                    horizontalAlignment = Alignment.CenterHorizontally,
                                                    verticalArrangement = Arrangement.Center
                                                ) {
                                                    GlassNavTabIcon(
                                                        icon = if (isSelected) dest.selectedIcon else dest.unselectedIcon,
                                                        contentDescription = labelText,
                                                        selected = isSelected,
                                                        tileSize = 46.dp,
                                                        iconSize = 24.dp,
                                                        cornerRadius = 14.dp
                                                    )
                                                    Spacer(modifier = Modifier.height(5.dp))
                                                    Text(
                                                        text = labelText,
                                                        style = MaterialTheme.typography.labelMedium,
                                                        fontWeight = if (isSelected) FontWeight.SemiBold else FontWeight.Medium,
                                                        color = if (isSelected) {
                                                            MaterialTheme.colorScheme.primary
                                                        } else {
                                                            MaterialTheme.colorScheme.onSurfaceVariant
                                                        },
                                                        maxLines = 1,
                                                        softWrap = false,
                                                        overflow = TextOverflow.Ellipsis
                                                    )
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    ) { innerPadding ->
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .padding(innerPadding)
                        ) {
                            Column(modifier = Modifier.fillMaxSize()) {
                                AnimatedVisibility(visible = !networkStatus.isOnline) {
                                    Surface(
                                        color = MaterialTheme.colorScheme.errorContainer,
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .testTag("network_offline_banner")
                                    ) {
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .padding(horizontal = 14.dp, vertical = 6.dp),
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Icon(
                                                imageVector = Icons.Filled.CloudOff,
                                                contentDescription = null,
                                                tint = MaterialTheme.colorScheme.onErrorContainer,
                                                modifier = Modifier.size(18.dp)
                                            )
                                            Text(
                                                text = stringResource(R.string.network_offline_banner),
                                                style = MaterialTheme.typography.labelMedium,
                                                color = MaterialTheme.colorScheme.onErrorContainer,
                                                modifier = Modifier
                                                    .weight(1f)
                                                    .padding(horizontal = 10.dp)
                                            )
                                            TextButton(
                                                onClick = viewModel::retryAfterNetworkCheck,
                                                modifier = Modifier.testTag("offline_retry_button")
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Filled.Refresh,
                                                    contentDescription = null,
                                                    modifier = Modifier.size(15.dp)
                                                )
                                                Text(
                                                    text = stringResource(R.string.action_retry),
                                                    style = MaterialTheme.typography.labelMedium,
                                                    modifier = Modifier.padding(start = 4.dp)
                                                )
                                            }
                                        }
                                    }
                                }
                                Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                            if (isSearchOpen) {
                                SearchScreen(
                                    searchState = searchState,
                                    recentSearches = recentSearches,
                                    savedVideoIds = savedIds,
                                    onBack = viewModel::closeSearch,
                                    onQueryChange = viewModel::onSearchQueryChanged,
                                    onSubmitSearch = viewModel::submitSearch,
                                    onClearInput = viewModel::clearSearchInput,
                                    onDeleteRecent = viewModel::deleteSearchQuery,
                                    onClearHistory = viewModel::clearSearchHistory,
                                    onOpenPasteLink = viewModel::openPasteDialog,
                                    onVideoClick = viewModel::playVideo,
                                    onToggleSave = viewModel::toggleSaved
                                )
                            } else {
                                when (selectedTab) {
                                    MainTab.HOME -> {
                                        DiscoverScreen(
                                            feedState = feedState,
                                            isRefreshing = isRefreshingFeed,
                                            selectedCategory = selectedCategory,
                                            shieldSettings = shieldSettings,
                                            sessionBlockedCount = sessionBlocked,
                                            sleepTimerRemainingSeconds = playerState.sleepTimerRemainingSeconds,
                                            userProfile = accountState.profile,
                                            savedVideoIds = savedIds,
                                            onSelectCategory = viewModel::selectCategory,
                                            onRefresh = viewModel::refreshFeed,
                                            onToggleQuickTheme = viewModel::toggleQuickLightDark,
                                            onOpenSearch = viewModel::openSearch,
                                            onOpenSleepTimer = viewModel::openSleepTimerSheet,
                                            onOpenPasteLink = viewModel::openPasteDialog,
                                            onOpenWebTab = { viewModel.selectTab(MainTab.WEB_YT) },
                                            onOpenYouTab = { viewModel.selectTab(MainTab.YOU) },
                                            onVideoClick = viewModel::playVideo,
                                            onToggleSave = viewModel::toggleSaved
                                        )
                                    }

                                    MainTab.SUBSCRIPTIONS -> {
                                        SubscriptionsScreen(
                                            accountState = accountState,
                                            savedVideoIds = savedIds,
                                            onSignInClick = ::startFullGoogleYouTubeSignIn,
                                            onWebSignInClick = { viewModel.openFullScreenAuthBrowser() },
                                            onAuthorizeYouTubeClick = ::requestYouTubeAuthorization,
                                            onRefresh = viewModel::refreshAccountData,
                                            onSelectChannel = viewModel::selectSubscribedChannel,
                                            onSelectFilter = viewModel::selectSubscriptionFilter,
                                            onOpenPlaylist = viewModel::openPlaylist,
                                            onClosePlaylist = viewModel::closePlaylist,
                                            onOpenWebTab = { viewModel.selectTab(MainTab.WEB_YT) },
                                            onVideoClick = viewModel::playVideo,
                                            onToggleSave = viewModel::toggleSaved
                                        )
                                    }

                                    MainTab.WEB_YT -> {
                                        // Single-active heavy WebView policy: avoid running two concurrent m.youtube.com
                                        // SPAs in Android's shared Chromium renderer process to prevent OOM crash (code -1).
                                        if (!playerState.isExpanded && fullScreenAuthUrl == null) {
                                            WebYouTubeScreen(
                                                shieldSettings = shieldSettings,
                                                sessionBlockedCount = sessionBlocked,
                                                reloadSignalCounter = webReloadCounter,
                                                isActive = true,
                                                isOnline = networkStatus.isOnline,
                                                onAdBlocked = viewModel::onAdBlocked,
                                                onOpenFullScreenAuthBrowser = viewModel::openFullScreenAuthBrowser,
                                                onOpenInCleanPlayer = { videoId ->
                                                    viewModel.playVideoById(videoId)
                                                },
                                                onEnterFullscreen = { view, cb ->
                                                    customFullscreenView = view
                                                    customFullscreenCallback = cb
                                                },
                                                onExitFullscreen = { exitFullscreenCompletely() }
                                            )
                                        } else {
                                            Box(
                                                modifier = Modifier
                                                    .fillMaxSize()
                                                    .background(MaterialTheme.colorScheme.background)
                                            )
                                        }
                                    }

                                    MainTab.YOU -> {
                                        LibraryScreen(
                                            accountState = accountState,
                                            cacheState = cacheState,
                                            networkStatus = networkStatus,
                                            diagnosticsReport = diagnosticsState,
                                            sleepTimerRemainingSeconds = playerState.sleepTimerRemainingSeconds,
                                            savedVideos = savedVideos,
                                            watchHistory = watchHistory,
                                            shieldSettings = shieldSettings,
                                            sessionBlockedCount = sessionBlocked,
                                            onSignInClick = ::startFullGoogleYouTubeSignIn,
                                            onWebSignInClick = { viewModel.openFullScreenAuthBrowser() },
                                            onSignOutClick = ::performSignOut,
                                            onRefreshAccount = viewModel::refreshAccountData,
                                            onRunDiagnostics = viewModel::runConnectionDiagnostics,
                                            onOpenEq = viewModel::openEqSheet,
                                            onOpenSleepTimer = viewModel::openSleepTimerSheet,
                                            onClearCache = viewModel::clearAppCache,
                                            onVideoClick = viewModel::playVideo,
                                            onClearHistory = viewModel::clearWatchHistory,
                                            onSetAdBlocker = viewModel::setAdBlockerEnabled,
                                            onSetCosmeticFilter = viewModel::setCosmeticFilterEnabled,
                                            onSetHideShorts = viewModel::setHideShorts,
                                            onSetFocusMode = viewModel::setFocusMode,
                                            onSetPreferWeb = viewModel::setPreferWebPlayer,
                                            onSetBackgroundPlay = viewModel::setBackgroundPlayEnabled,
                                            onSetAutoplayNext = viewModel::setAutoplayNextEnabled,
                                            onSetEcoMode = viewModel::setEcoModeEnabled,
                                            onSetThemeMode = viewModel::setThemeMode,
                                            onSetLanguage = viewModel::setLanguage,
                                            onSetShortcutBubbleOpacity = viewModel::setShortcutBubbleOpacityPercent
                                        )
                                    }
                                }
                            }
                                }
                            }

                            val activeVid = playerState.activeVideo
                            if (useNavigationRail && activeVid != null && !playerState.isExpanded) {
                                MiniPlayerBar(
                                    video = activeVid,
                                    isPlaying = playerState.isPlaying,
                                    onExpand = { viewModel.expandPlayer() },
                                    onPlayPause = { viewModel.togglePlayPause() },
                                    onClose = { viewModel.closePlayer() },
                                    modifier = Modifier.align(Alignment.BottomCenter)
                                )
                            }
                        }
                    }
                }

                // Active Video Player Overlay / Fullscreen / Minimized Audio Host
                if (playerState.activeVideo != null) {
                    val playerSurface: @Composable (Modifier) -> Unit = { surfaceModifier ->
                        // Yield the shared Chromium renderer process while FullScreenAuthBrowserOverlay is open
                        if (fullScreenAuthUrl == null) {
                            movablePlayerSurface(surfaceModifier)
                        } else {
                            Box(modifier = surfaceModifier.background(Color.Black))
                        }
                    }

                    if ((playerState.isFullscreen || playerState.isPureFocusMode) && customFullscreenView == null) {
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .background(Color.Black)
                                .testTag(
                                    if (playerState.isPureFocusMode) "pure_focus_fullscreen_screen"
                                    else "fullscreen_screen"
                                )
                        ) {
                            playerSurface(Modifier.fillMaxSize())
                            if (playerState.isPureFocusMode) {
                                PureFocusFullscreenChrome(
                                    onExitPureFocus = { exitFullscreenCompletely() }
                                )
                            } else {
                                Row(
                                    modifier = Modifier
                                        .align(Alignment.BottomEnd)
                                        .navigationBarsPadding()
                                        .displayCutoutPadding()
                                        .padding(14.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    GlassIconButton(
                                        icon = Icons.Filled.CenterFocusStrong,
                                        contentDescription = stringResource(R.string.player_pure_focus_mode),
                                        onClick = viewModel::enterPureFocusMode,
                                        selected = false,
                                        tileSize = 40.dp,
                                        iconSize = 20.dp,
                                        modifier = Modifier
                                            .padding(end = 6.dp)
                                            .testTag("fullscreen_pure_focus_button")
                                    )
                                    GlassIconButton(
                                        icon = Icons.Filled.Tune,
                                        contentDescription = stringResource(R.string.quick_settings_title),
                                        onClick = viewModel::openQuickSettingsSheet,
                                        selected = true,
                                        tileSize = 40.dp,
                                        iconSize = 20.dp,
                                        modifier = Modifier
                                            .padding(end = 6.dp)
                                            .testTag("fullscreen_quick_settings_button")
                                    )
                                    GlassIconButton(
                                        icon = Icons.Filled.FullscreenExit,
                                        contentDescription = stringResource(R.string.action_exit_fullscreen),
                                        onClick = { exitFullscreenCompletely() },
                                        selected = false,
                                        tileSize = 40.dp,
                                        iconSize = 20.dp,
                                        modifier = Modifier.testTag("exit_fullscreen_button")
                                    )
                                }
                            }
                        }
                    } else if (playerState.isExpanded) {
                        val activePanelTab by viewModel.activePlayerPanelTab.collectAsStateWithLifecycle()
                        val commentsState by viewModel.commentsState.collectAsStateWithLifecycle()
                        val liveChatState by viewModel.liveChatState.collectAsStateWithLifecycle()
                        PlayerScreenOverlay(
                            playerState = playerState,
                            shieldSettings = shieldSettings,
                            sessionBlockedCount = sessionBlocked,
                            savedVideoIds = savedIds,
                            videoSurfaceContent = playerSurface,
                            onMinimize = viewModel::minimizePlayer,
                            onClose = viewModel::closePlayer,
                            onEnterPip = onRequestEnterPip,
                            onToggleSave = viewModel::toggleSaved,
                            onSwitchMode = viewModel::switchPlayerMode,
                            onSelectSpeed = viewModel::setPlaybackSpeed,
                            onToggleLoop = viewModel::toggleLoop,
                            onToggleAudioOnly = viewModel::toggleAudioOnlyMode,
                            onToggleAutoplay = viewModel::setAutoplayNextEnabled,
                            onSeekBy = viewModel::seekBySeconds,
                            onTogglePlayPause = viewModel::togglePlayPause,
                            onPlayPrevious = viewModel::playPreviousVideo,
                            onPlayNext = viewModel::playNextRelatedVideo,
                            onOpenQuickSettings = viewModel::openQuickSettingsSheet,
                            onOpenEq = viewModel::openEqSheet,
                            onOpenSleepTimer = viewModel::openSleepTimerSheet,
                            onToggleFullscreen = { viewModel.setFullscreen(!playerState.isFullscreen) },
                            onEnterPureFocusMode = viewModel::enterPureFocusMode,
                            onSelectRelated = viewModel::playVideo,
                            activePanelTab = activePanelTab,
                            commentsState = commentsState,
                            liveChatState = liveChatState,
                            onSelectPanelTab = viewModel::selectPlayerPanelTab,
                            onSelectCommentSort = viewModel::selectCommentSort,
                            onRefreshComments = viewModel::refreshComments,
                            onLoadMoreComments = viewModel::loadMoreComments,
                            onToggleCommentReplies = viewModel::toggleCommentReplies,
                            onToggleLiveChatPause = viewModel::toggleLiveChatPause,
                            onRefreshLiveChat = viewModel::refreshLiveChat
                        )
                    }
                }

                // Native WebChromeClient Custom Fullscreen View Overlay
                val fsView = customFullscreenView
                if (fsView != null) {
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .background(Color.Black)
                            .testTag(
                                if (playerState.isPureFocusMode) "pure_focus_fullscreen_screen"
                                else "custom_fullscreen_screen"
                            )
                    ) {
                        AndroidView(
                            modifier = Modifier.fillMaxSize(),
                            factory = { ctx ->
                                FrameLayout(ctx).apply {
                                    (fsView.parent as? ViewGroup)?.removeView(fsView)
                                    addView(
                                        fsView,
                                        FrameLayout.LayoutParams(
                                            ViewGroup.LayoutParams.MATCH_PARENT,
                                            ViewGroup.LayoutParams.MATCH_PARENT
                                        )
                                    )
                                }
                            }
                        )
                        if (playerState.isPureFocusMode) {
                            PureFocusFullscreenChrome(
                                onExitPureFocus = { exitFullscreenCompletely() }
                            )
                        } else {
                            Row(
                                modifier = Modifier
                                    .align(Alignment.BottomEnd)
                                    .navigationBarsPadding()
                                    .displayCutoutPadding()
                                    .padding(14.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                GlassIconButton(
                                    icon = Icons.Filled.CenterFocusStrong,
                                    contentDescription = stringResource(R.string.player_pure_focus_mode),
                                    onClick = viewModel::enterPureFocusMode,
                                    selected = false,
                                    tileSize = 40.dp,
                                    iconSize = 20.dp,
                                    modifier = Modifier
                                        .padding(end = 6.dp)
                                        .testTag("custom_fullscreen_pure_focus_button")
                                )
                                GlassIconButton(
                                    icon = Icons.Filled.Tune,
                                    contentDescription = stringResource(R.string.quick_settings_title),
                                    onClick = viewModel::openQuickSettingsSheet,
                                    selected = true,
                                    tileSize = 40.dp,
                                    iconSize = 20.dp,
                                    modifier = Modifier
                                        .padding(end = 6.dp)
                                        .testTag("custom_fullscreen_quick_settings_button")
                                )
                                GlassIconButton(
                                    icon = Icons.Filled.FullscreenExit,
                                    contentDescription = stringResource(R.string.action_exit_fullscreen),
                                    onClick = { exitFullscreenCompletely() },
                                    selected = false,
                                    tileSize = 40.dp,
                                    iconSize = 20.dp,
                                    modifier = Modifier.testTag("custom_exit_fullscreen_button")
                                )
                            }
                        }
                    }
                }

                if (showPasteDialog) {
                    PasteLinkDialog(
                        errorMessage = pasteError,
                        onClearError = viewModel::clearPasteError,
                        onDismiss = viewModel::dismissPasteDialog,
                        onSubmit = viewModel::submitPastedLink
                    )
                }

                if (showSleepTimerSheet) {
                    SleepTimerSheet(
                        remainingSeconds = playerState.sleepTimerRemainingSeconds,
                        onSelectMinutes = viewModel::setSleepTimerMinutes,
                        onAddFiveMinutes = viewModel::addFiveMinutesToSleepTimer,
                        onDismiss = viewModel::dismissSleepTimerSheet
                    )
                }

                if (showEqSheet) {
                    AudioEqualizerSheet(
                        eqSettings = shieldSettings.audioEq,
                        onSetEnabled = viewModel::setEqEnabled,
                        onSelectPreset = viewModel::selectEqPreset,
                        onBandChange = viewModel::updateEqBand,
                        onBassBoostChange = viewModel::updateBassBoost,
                        onLoudnessChange = viewModel::updateLoudnessBoost,
                        onReset = viewModel::resetEq,
                        onDismiss = viewModel::dismissEqSheet
                    )
                }

                if (showQuickSettingsSheet) {
                    PlayerQuickSettingsSheet(
                        activity = activity,
                        eqEnabled = shieldSettings.audioEq.enabled,
                        sleepTimerActive = playerState.sleepTimerRemainingSeconds != null,
                        ecoModeEnabled = shieldSettings.ecoModeEnabled,
                        onOpenEq = viewModel::openEqSheet,
                        onOpenSleepTimer = viewModel::openSleepTimerSheet,
                        onToggleEcoMode = viewModel::setEcoModeEnabled,
                        onDismiss = viewModel::dismissQuickSettingsSheet
                    )
                }

                // Full-Screen Web Browser Sign-In Overlay (covers player, tabs & nav cleanly)
                val authBrowserUrl = fullScreenAuthUrl
                if (authBrowserUrl != null) {
                    FullScreenAuthBrowserOverlay(
                        initialUrl = authBrowserUrl,
                        onClose = { reload -> viewModel.closeFullScreenAuthBrowser(reload) }
                    )
                }
            }
        }
    }
}
