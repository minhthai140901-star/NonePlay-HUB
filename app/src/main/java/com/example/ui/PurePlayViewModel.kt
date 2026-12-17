package com.example.ui

import android.app.Application
import android.util.LruCache
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.PurePlayRepository
import com.example.data.local.CacheManager
import com.example.data.local.PurePlayDatabase
import com.example.data.model.CommentSortMode
import com.example.data.model.CommentsUiState
import com.example.data.model.LiveChatUiState
import com.example.data.model.PlayerPanelTab
import com.example.data.model.SubscribedChannel
import com.example.data.model.VideoCategories
import com.example.data.model.VideoCategory
import com.example.data.model.VideoItem
import com.example.data.model.YouTubePlaylist
import com.example.data.model.YouTubeUserProfile
import com.example.data.prefs.AppLanguage
import com.example.data.prefs.AudioEqSettings
import com.example.data.prefs.EqPreset
import com.example.data.prefs.EqProfileStore
import com.example.data.prefs.ShieldPreferencesRepository
import com.example.data.prefs.ShieldSettings
import com.example.data.prefs.ThemeMode
import com.example.auth.GoogleYouTubeAuthManager
import com.example.data.remote.ConnectionDiagnosticsReport
import com.example.data.remote.ConnectionDiagnosticsService
import com.example.data.remote.YouTubeAccountApiRepository
import com.example.data.remote.YouTubeDiscoveryRepository
import com.example.data.remote.YouTubeEngagementRepository
import com.example.data.remote.YouTubeTokenExpiredException
import com.example.player.AppAudioEqualizerManager
import com.example.player.BackgroundPlaybackService
import com.example.player.YouTubeUrlParser
import com.example.ui.components.AuthUrlMatcher
import com.example.util.DevicePerformanceProfile
import com.example.util.NetworkConnectivityMonitor
import com.example.util.NetworkStatus
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.util.concurrent.atomic.AtomicLong
import kotlin.math.roundToInt

enum class MainTab {
    HOME,
    SUBSCRIPTIONS,
    WEB_YT,
    YOU
}

enum class PlayerMode {
    CLEAN_EMBED,
    CLEAN_WEB
}

enum class SubscriptionFilter {
    FEED,
    LIKED,
    PLAYLISTS
}

sealed interface FeedUiState {
    data object Loading : FeedUiState
    data class Success(val videos: List<VideoItem>) : FeedUiState
    data class Error(val message: String) : FeedUiState
}

data class SeekCommand(
    val id: Long = 0L,
    val deltaSeconds: Int = 0
)

data class PlayerUiState(
    val activeVideo: VideoItem? = null,
    val isExpanded: Boolean = false,
    val isFullscreen: Boolean = false,
    val isPureFocusMode: Boolean = false,
    val videoFillMode: Boolean = false,
    val isPlaying: Boolean = true,
    val mode: PlayerMode = PlayerMode.CLEAN_WEB,
    val playbackSpeed: Float = 1.0f,
    val isLooping: Boolean = false,
    val audioOnlyMode: Boolean = false,
    val sleepTimerRemainingSeconds: Int? = null,
    val pauseSignalCounter: Int = 0,
    val playPauseToggleCounter: Int = 0,
    val reloadSignalCounter: Int = 0,
    val seekCommand: SeekCommand = SeekCommand(),
    val previousVideos: List<VideoItem> = emptyList(),
    val relatedVideos: List<VideoItem> = emptyList(),
    val isLoadingRelated: Boolean = false
) {
    val canPlayPrevious: Boolean get() = previousVideos.isNotEmpty()
}

data class SearchUiState(
    val query: String = "",
    val suggestions: List<String> = emptyList(),
    val isLoading: Boolean = false,
    val hasSearched: Boolean = false,
    val results: List<VideoItem> = emptyList(),
    val errorMessage: String? = null
)

data class AccountUiState(
    val isSignedIn: Boolean = false,
    val hasYouTubeAccess: Boolean = false,
    val hasWebYouTubeSession: Boolean = false,
    val isAuthorizing: Boolean = false,
    val isLoadingData: Boolean = false,
    val profile: YouTubeUserProfile? = null,
    val subscriptions: List<SubscribedChannel> = emptyList(),
    val selectedChannelId: String? = null,
    val selectedFilter: SubscriptionFilter = SubscriptionFilter.FEED,
    val channelFeedVideos: List<VideoItem> = emptyList(),
    val isLoadingChannelFeed: Boolean = false,
    val likedVideos: List<VideoItem> = emptyList(),
    val playlists: List<YouTubePlaylist> = emptyList(),
    val selectedPlaylist: YouTubePlaylist? = null,
    val playlistVideos: List<VideoItem> = emptyList(),
    val isLoadingPlaylistVideos: Boolean = false,
    val errorMessage: String? = null
)

data class CacheUiState(
    val cacheBytes: Long = 0L,
    val isClearing: Boolean = false,
    val didClear: Boolean = false,
    val lastFreedBytes: Long = 0L
)

class PurePlayViewModel(application: Application) : AndroidViewModel(application) {

    private val appContext = application.applicationContext
    private val discoveryRepository = YouTubeDiscoveryRepository()
    private val engagementRepository = YouTubeEngagementRepository()
    private val repository = PurePlayRepository(
        database = PurePlayDatabase.getInstance(application),
        shieldPrefs = ShieldPreferencesRepository(application),
        discovery = discoveryRepository
    )
    private val accountApi = YouTubeAccountApiRepository()
    private val diagnosticsService = ConnectionDiagnosticsService(discoveryRepository, accountApi)
    private val networkMonitor = NetworkConnectivityMonitor(application)
    val networkStatus: StateFlow<NetworkStatus> = networkMonitor.status

    // Short-lived OAuth access token kept strictly in memory (never persisted to disk or logged)
    private var youtubeAccessToken: String? = null

    val shieldSettings: StateFlow<ShieldSettings> = repository.shieldSettings.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = ShieldSettings(audioEq = EqProfileStore.init(application))
    )

    val watchHistory: StateFlow<List<VideoItem>> = repository.watchHistory.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = emptyList()
    )

    val savedVideos: StateFlow<List<VideoItem>> = repository.savedVideos.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = emptyList()
    )

    val recentSearches: StateFlow<List<String>> = repository.recentSearches.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = emptyList()
    )

    private val _selectedTab = MutableStateFlow(MainTab.HOME)
    val selectedTab: StateFlow<MainTab> = _selectedTab.asStateFlow()

    private val _isSearchOpen = MutableStateFlow(false)
    val isSearchOpen: StateFlow<Boolean> = _isSearchOpen.asStateFlow()

    private val _selectedCategory = MutableStateFlow(VideoCategories.all.first())
    val selectedCategory: StateFlow<VideoCategory> = _selectedCategory.asStateFlow()

    private val _feedState = MutableStateFlow<FeedUiState>(FeedUiState.Loading)
    val feedState: StateFlow<FeedUiState> = _feedState.asStateFlow()

    private val _isRefreshingFeed = MutableStateFlow(false)
    val isRefreshingFeed: StateFlow<Boolean> = _isRefreshingFeed.asStateFlow()

    private val _searchState = MutableStateFlow(SearchUiState())
    val searchState: StateFlow<SearchUiState> = _searchState.asStateFlow()

    private val _playerState = MutableStateFlow(PlayerUiState())
    val playerState: StateFlow<PlayerUiState> = _playerState.asStateFlow()

    private val _activePlayerPanelTab = MutableStateFlow(PlayerPanelTab.UP_NEXT)
    val activePlayerPanelTab: StateFlow<PlayerPanelTab> = _activePlayerPanelTab.asStateFlow()

    private val _commentsState = MutableStateFlow(CommentsUiState())
    val commentsState: StateFlow<CommentsUiState> = _commentsState.asStateFlow()

    private val _liveChatState = MutableStateFlow(LiveChatUiState())
    val liveChatState: StateFlow<LiveChatUiState> = _liveChatState.asStateFlow()

    private val _accountState = MutableStateFlow(AccountUiState())
    val accountState: StateFlow<AccountUiState> = _accountState.asStateFlow()

    private val _cacheState = MutableStateFlow(CacheUiState())
    val cacheState: StateFlow<CacheUiState> = _cacheState.asStateFlow()

    private val _sessionBlockedCount = MutableStateFlow(0)
    val sessionBlockedCount: StateFlow<Int> = _sessionBlockedCount.asStateFlow()

    private val _showPasteDialog = MutableStateFlow(false)
    val showPasteDialog: StateFlow<Boolean> = _showPasteDialog.asStateFlow()

    private val _pasteError = MutableStateFlow<String?>(null)
    val pasteError: StateFlow<String?> = _pasteError.asStateFlow()

    private val _showSleepTimerSheet = MutableStateFlow(false)
    val showSleepTimerSheet: StateFlow<Boolean> = _showSleepTimerSheet.asStateFlow()

    private val _showEqSheet = MutableStateFlow(false)
    val showEqSheet: StateFlow<Boolean> = _showEqSheet.asStateFlow()

    private val _showQuickSettingsSheet = MutableStateFlow(false)
    val showQuickSettingsSheet: StateFlow<Boolean> = _showQuickSettingsSheet.asStateFlow()

    private val _fullScreenAuthUrl = MutableStateFlow<String?>(null)
    val fullScreenAuthUrl: StateFlow<String?> = _fullScreenAuthUrl.asStateFlow()

    private val _webReloadCounter = MutableStateFlow(0)
    val webReloadCounter: StateFlow<Int> = _webReloadCounter.asStateFlow()

    private val _diagnosticsState = MutableStateFlow(ConnectionDiagnosticsReport())
    val diagnosticsState: StateFlow<ConnectionDiagnosticsReport> = _diagnosticsState.asStateFlow()

    private val deviceProfile = DevicePerformanceProfile.init(application)

    // Bounded LRU caches dynamically sized per phone RAM tier to prevent heap pressure
    private val categoryCache = LruCache<String, List<VideoItem>>(deviceProfile.categoryLruSize)
    private val channelFeedCache = LruCache<String, List<VideoItem>>(deviceProfile.channelFeedLruSize)
    private val pendingAdsBlocked = AtomicLong(0L)
    private val pendingSessionBlocked = AtomicLong(0L)
    private var sessionUiFlushJob: Job? = null
    private var adFlushJob: Job? = null
    private var eqMirrorJob: Job? = null
    private var feedJob: Job? = null
    private var suggestionJob: Job? = null
    private var searchJob: Job? = null
    private var relatedJob: Job? = null
    private var engagementBootstrapJob: Job? = null
    private var commentsJob: Job? = null
    private var liveChatPollJob: Job? = null
    private var sleepTimerJob: Job? = null
    private var accountJob: Job? = null
    private var channelFeedJob: Job? = null
    private var playlistJob: Job? = null
    private var diagnosticsJob: Job? = null

    init {
        networkMonitor.start()
        refreshWebSessionStatus(autoLoadAccount = true)
        loadCategory(VideoCategories.all.first(), forceRefresh = false)
        refreshCacheSize()
        // Auto-recover failed feeds & related videos when real phone transitions Offline -> Online
        viewModelScope.launch {
            var wasOffline = !networkMonitor.status.value.isOnline
            networkMonitor.status.collect { status ->
                if (wasOffline && status.isOnline) {
                    if (_feedState.value is FeedUiState.Error) {
                        loadCategory(_selectedCategory.value, forceRefresh = true)
                    }
                    val activeVid = _playerState.value.activeVideo
                    if (activeVid != null && _playerState.value.relatedVideos.isEmpty() && !_playerState.value.isLoadingRelated) {
                        fetchRelatedFor(activeVid)
                    }
                }
                wasOffline = !status.isOnline
            }
        }
        // Keep process-wide EQ aware of background playback state
        viewModelScope.launch {
            combine(
                repository.shieldSettings.map { it.backgroundPlayEnabled }.distinctUntilChanged(),
                _playerState.map { it.activeVideo != null }.distinctUntilChanged()
            ) { bgEnabled, isPlaybackActive -> bgEnabled && isPlaybackActive }
                .collect { keepRunningInBg ->
                    AppAudioEqualizerManager.setBackgroundPlaybackActive(appContext, keepRunningInBg)
                }
        }
    }

    override fun onCleared() {
        networkMonitor.stop()
        val remaining = pendingAdsBlocked.getAndSet(0L)
        if (remaining > 0L) {
            CoroutineScope(Dispatchers.IO).launch {
                runCatching { repository.incrementAdsBlocked(remaining) }
            }
        }
        AppAudioEqualizerManager.setBackgroundPlaybackActive(appContext, false)
        BackgroundPlaybackService.stop(appContext)
        super.onCleared()
    }

    fun retryAfterNetworkCheck() {
        val current = networkMonitor.refresh()
        if (current.isOnline || _feedState.value is FeedUiState.Error) {
            loadCategory(_selectedCategory.value, forceRefresh = true)
        } else {
            // Re-probe live reachability in case ConnectivityManager on an emulator/VPN is stale
            viewModelScope.launch {
                val lang = shieldSettings.value.language.code
                val report = diagnosticsService.runFullLiveProbe(languageCode = lang)
                if (report.passedCount > 0) {
                    networkMonitor.markVerifiedOnline()
                }
            }
        }
        if (_searchState.value.errorMessage != null && _searchState.value.query.isNotBlank()) {
            submitSearch(_searchState.value.query)
        }
    }

    fun runConnectionDiagnostics() {
        if (_diagnosticsState.value.isRunning) return
        diagnosticsJob?.cancel()
        networkMonitor.refresh()
        _diagnosticsState.update { it.copy(isRunning = true) }
        diagnosticsJob = viewModelScope.launch {
            val lang = shieldSettings.value.language.code
            val report = diagnosticsService.runFullLiveProbe(languageCode = lang)
            _diagnosticsState.value = report
        }
    }

    fun refreshWebSessionStatus(autoLoadAccount: Boolean = false) {
        val active = GoogleYouTubeAuthManager.hasActiveWebYouTubeSession()
        _accountState.update { current ->
            if (current.hasWebYouTubeSession == active) current
            else current.copy(hasWebYouTubeSession = active)
        }
        if (autoLoadAccount && active && youtubeAccessToken == null && !_accountState.value.isLoadingData) {
            val state = _accountState.value
            if (!state.isSignedIn || state.profile == null ||
                (state.subscriptions.isEmpty() && state.channelFeedVideos.isEmpty() && state.playlists.isEmpty())
            ) {
                refreshWebSessionAccountData()
            }
        }
    }

    fun trimMemoryCaches() {
        categoryCache.evictAll()
        channelFeedCache.evictAll()
        com.example.util.WebViewStabilityHelper.reclaimMemoryForRenderer(appContext)
    }

    fun selectTab(tab: MainTab) {
        _isSearchOpen.value = false
        _selectedTab.value = tab
        if (tab == MainTab.YOU) {
            refreshCacheSize()
            refreshWebSessionStatus(autoLoadAccount = true)
        } else if (tab == MainTab.SUBSCRIPTIONS) {
            refreshWebSessionStatus(autoLoadAccount = true)
        }
    }

    fun openSearch() {
        _isSearchOpen.value = true
    }

    fun closeSearch() {
        _isSearchOpen.value = false
    }

    fun selectCategory(category: VideoCategory) {
        if (_selectedCategory.value.id == category.id && _feedState.value is FeedUiState.Success) {
            return
        }
        _selectedCategory.value = category
        loadCategory(category, forceRefresh = false)
    }

    fun refreshFeed() {
        loadCategory(_selectedCategory.value, forceRefresh = true)
    }

    private fun loadCategory(category: VideoCategory, forceRefresh: Boolean) {
        // Always cancel any in-flight category fetch first so slow responses never overwrite a cached selection
        feedJob?.cancel()
        if (!forceRefresh) {
            val cached = categoryCache.get(category.id)
            if (!cached.isNullOrEmpty()) {
                _isRefreshingFeed.value = false
                _feedState.value = FeedUiState.Success(cached)
                return
            }
        }
        feedJob = viewModelScope.launch {
            val hasExistingFeed = _feedState.value is FeedUiState.Success
            if (forceRefresh && hasExistingFeed) {
                _isRefreshingFeed.value = true
            } else {
                _feedState.value = FeedUiState.Loading
            }
            val currentSettings = shieldSettings.value
            val limit = if (currentSettings.ecoModeEnabled) {
                deviceProfile.ecoFeedLimit
            } else {
                deviceProfile.defaultFeedLimit
            }
            val isEn = currentSettings.language == AppLanguage.EN
            repository.searchVideos(
                query = category.query,
                limit = limit,
                languageCode = currentSettings.language.code
            )
                .onSuccess { rawVideos ->
                    val videos = rawVideos.distinctBy { it.id }
                    _isRefreshingFeed.value = false
                    if (videos.isNotEmpty()) {
                        networkMonitor.markVerifiedOnline()
                        categoryCache.put(category.id, videos)
                        _feedState.value = FeedUiState.Success(videos)
                    } else if (!hasExistingFeed) {
                        _feedState.value = FeedUiState.Error(
                            if (isEn) "No videos found." else "Không tìm thấy video phù hợp."
                        )
                    }
                }
                .onFailure { err ->
                    _isRefreshingFeed.value = false
                    if (!hasExistingFeed) {
                        _feedState.value = FeedUiState.Error(
                            err.localizedMessage ?: if (isEn) {
                                "Network error. Please try again."
                            } else {
                                "Lỗi kết nối mạng. Vui lòng thử lại."
                            }
                        )
                    }
                }
        }
    }

    // --- Account & YouTube OAuth ---
    fun setAuthLoading(loading: Boolean) {
        _accountState.update { it.copy(isAuthorizing = loading, errorMessage = null) }
    }

    fun onGoogleProfileSignedIn(profile: YouTubeUserProfile) {
        _accountState.update {
            it.copy(
                isSignedIn = true,
                profile = profile,
                errorMessage = null
            )
        }
    }

    fun onYouTubeTokenAcquired(token: String) {
        youtubeAccessToken = token
        _accountState.update {
            it.copy(
                isSignedIn = true,
                hasYouTubeAccess = true,
                isAuthorizing = false,
                errorMessage = null
            )
        }
        refreshAccountData()
    }

    fun onAuthError(message: String) {
        _accountState.update {
            it.copy(
                isAuthorizing = false,
                errorMessage = message
            )
        }
    }

    fun refreshAccountData() {
        val token = youtubeAccessToken
        if (token == null) {
            if (GoogleYouTubeAuthManager.hasActiveWebYouTubeSession()) {
                refreshWebSessionAccountData()
            }
            return
        }
        accountJob?.cancel()
        accountJob = viewModelScope.launch {
            _accountState.update { it.copy(isLoadingData = true, errorMessage = null) }
            val currentProfile = _accountState.value.profile
                ?: YouTubeUserProfile(displayName = "YouTube")

            val userInfoDeferred = async { accountApi.fetchGoogleUserInfo(token, currentProfile) }
            val channelDeferred = async { accountApi.fetchMyChannel(token, currentProfile) }
            val subsDeferred = async { accountApi.fetchSubscriptions(token) }
            val likedDeferred = async { accountApi.fetchLikedVideos(token) }
            val playlistsDeferred = async { accountApi.fetchMyPlaylists(token) }

            val userInfoRes = userInfoDeferred.await()
            val channelRes = channelDeferred.await()
            val subsRes = subsDeferred.await()
            val likedRes = likedDeferred.await()
            val playlistsRes = playlistsDeferred.await()

            val tokenExpired = listOf(userInfoRes, channelRes, subsRes, likedRes, playlistsRes)
                .any { it.exceptionOrNull() is YouTubeTokenExpiredException }

            if (tokenExpired) {
                youtubeAccessToken = null
                if (GoogleYouTubeAuthManager.hasActiveWebYouTubeSession()) {
                    refreshWebSessionAccountData()
                    return@launch
                }
                _accountState.update {
                    it.copy(
                        isLoadingData = false,
                        hasYouTubeAccess = false,
                        errorMessage = "Phiên đăng nhập YouTube đã hết hạn. Vui lòng đăng nhập lại."
                    )
                }
                return@launch
            }

            val baseProfile = userInfoRes.getOrDefault(currentProfile)
            val mergedProfile = channelRes.getOrNull()?.let { ch ->
                baseProfile.copy(
                    displayName = ch.displayName.ifBlank { baseProfile.displayName },
                    email = baseProfile.email.ifBlank { ch.email },
                    avatarUrl = ch.avatarUrl.ifBlank { baseProfile.avatarUrl },
                    channelId = ch.channelId.ifBlank { baseProfile.channelId },
                    channelTitle = ch.channelTitle.ifBlank { baseProfile.displayName },
                    subscriberCountText = ch.subscriberCountText.ifBlank { baseProfile.subscriberCountText }
                )
            } ?: baseProfile

            var subs = subsRes.getOrDefault(emptyList()).distinctBy { it.channelId }
            var liked = likedRes.getOrDefault(emptyList()).distinctBy { it.id }
            var playlists = playlistsRes.getOrDefault(emptyList()).distinctBy { it.playlistId }
            var feedVideos = emptyList<VideoItem>()

            // If YouTube Data API v3 returned 403/empty but WebView holds a signed-in YouTube session,
            // seamlessly hydrate subscriptions, liked videos, and playlists via authenticated web session!
            if (subs.isEmpty() && liked.isEmpty() && playlists.isEmpty()) {
                val webCreds = GoogleYouTubeAuthManager.extractWebYouTubeSessionCredentials()
                if (webCreds != null) {
                    val lang = shieldSettings.value.language.code
                    val webSubsDef = async { accountApi.fetchWebSessionSubscriptions(webCreds, lang) }
                    val webFeedDef = async { accountApi.fetchWebSessionSubscriptionsFeed(webCreds, lang) }
                    val webLikedDef = async { accountApi.fetchWebSessionLikedVideos(webCreds, lang) }
                    val webPlaylistsDef = async { accountApi.fetchWebSessionPlaylists(webCreds, lang) }
                    subs = webSubsDef.await().getOrDefault(emptyList()).distinctBy { it.channelId }
                    feedVideos = webFeedDef.await().getOrDefault(emptyList()).distinctBy { it.id }
                    liked = webLikedDef.await().getOrDefault(emptyList()).distinctBy { it.id }
                    playlists = webPlaylistsDef.await().getOrDefault(emptyList()).distinctBy { it.playlistId }
                }
            }

            val firstError = listOf(subsRes, likedRes, playlistsRes)
                .firstOrNull { it.isFailure }
                ?.exceptionOrNull()
                ?.localizedMessage

            _accountState.update {
                it.copy(
                    isSignedIn = true,
                    hasYouTubeAccess = true,
                    isLoadingData = false,
                    profile = mergedProfile,
                    subscriptions = subs,
                    channelFeedVideos = feedVideos.ifEmpty { it.channelFeedVideos },
                    likedVideos = liked,
                    playlists = playlists,
                    errorMessage = if (subs.isEmpty() && feedVideos.isEmpty() && liked.isEmpty() && playlists.isEmpty()) firstError else null
                )
            }

            if (feedVideos.isEmpty() && subs.isNotEmpty()) {
                loadSubscribedChannelsFeed(subs, selectedChannelId = _accountState.value.selectedChannelId)
            }
        }
    }

    fun refreshWebSessionAccountData(retryDelayMs: Long = 0L) {
        accountJob?.cancel()
        accountJob = viewModelScope.launch {
            if (retryDelayMs > 0L) {
                delay(retryDelayMs)
            }
            val creds = GoogleYouTubeAuthManager.extractWebYouTubeSessionCredentials()
            if (creds == null) {
                _accountState.update {
                    it.copy(
                        hasWebYouTubeSession = false,
                        isAuthorizing = false,
                        isLoadingData = false
                    )
                }
                return@launch
            }

            _accountState.update {
                it.copy(
                    hasWebYouTubeSession = true,
                    isAuthorizing = false,
                    isLoadingData = true,
                    errorMessage = null
                )
            }

            val lang = shieldSettings.value.language.code
            val profileDef = async { accountApi.fetchWebSessionProfile(creds, lang) }
            val subsDef = async { accountApi.fetchWebSessionSubscriptions(creds, lang) }
            val feedDef = async { accountApi.fetchWebSessionSubscriptionsFeed(creds, lang) }
            val likedDef = async { accountApi.fetchWebSessionLikedVideos(creds, lang) }
            val playlistsDef = async { accountApi.fetchWebSessionPlaylists(creds, lang) }

            val profileRes = profileDef.await()
            val subsRes = subsDef.await()
            val feedRes = feedDef.await()
            val likedRes = likedDef.await()
            val playlistsRes = playlistsDef.await()

            val webProfile = profileRes.getOrNull()
            val subs = subsRes.getOrDefault(emptyList()).distinctBy { it.channelId }
            val feedVideos = feedRes.getOrDefault(emptyList()).distinctBy { it.id }
            val liked = likedRes.getOrDefault(emptyList()).distinctBy { it.id }
            val playlists = playlistsRes.getOrDefault(emptyList()).distinctBy { it.playlistId }

            val hasRealAccountData = webProfile != null ||
                subs.isNotEmpty() ||
                feedVideos.isNotEmpty() ||
                liked.isNotEmpty() ||
                playlists.isNotEmpty()

            if (!hasRealAccountData) {
                val isEn = shieldSettings.value.language == AppLanguage.EN
                val existingProfile = _accountState.value.profile
                val hasCookies = GoogleYouTubeAuthManager.hasActiveWebYouTubeSession()
                _accountState.update {
                    it.copy(
                        isSignedIn = existingProfile != null || hasCookies,
                        hasYouTubeAccess = existingProfile != null || hasCookies,
                        hasWebYouTubeSession = hasCookies,
                        isLoadingData = false,
                        profile = existingProfile ?: if (hasCookies) {
                            YouTubeUserProfile(
                                displayName = if (isEn) "YouTube Account" else "Tài khoản YouTube",
                                channelTitle = if (isEn) "YouTube Account" else "Tài khoản YouTube"
                            )
                        } else null,
                        errorMessage = if (hasCookies) {
                            profileRes.exceptionOrNull()?.localizedMessage
                                ?: feedRes.exceptionOrNull()?.localizedMessage
                        } else null
                    )
                }
                return@launch
            }

            val existing = _accountState.value.profile
            val resolvedProfile = webProfile ?: existing ?: YouTubeUserProfile(
                displayName = if (shieldSettings.value.language == AppLanguage.EN) "YouTube Account" else "Tài khoản YouTube",
                channelTitle = if (shieldSettings.value.language == AppLanguage.EN) "YouTube Account" else "Tài khoản YouTube"
            )

            _accountState.update {
                it.copy(
                    isSignedIn = true,
                    hasYouTubeAccess = true,
                    hasWebYouTubeSession = true,
                    isLoadingData = false,
                    profile = resolvedProfile,
                    subscriptions = subs,
                    channelFeedVideos = feedVideos,
                    likedVideos = liked,
                    playlists = playlists,
                    errorMessage = null
                )
            }

            if (feedVideos.isEmpty() && subs.isNotEmpty()) {
                loadSubscribedChannelsFeed(subs, selectedChannelId = _accountState.value.selectedChannelId)
            }
        }
    }

    fun selectSubscriptionFilter(filter: SubscriptionFilter) {
        _accountState.update { it.copy(selectedFilter = filter, selectedPlaylist = null) }
    }

    fun selectSubscribedChannel(channelId: String?) {
        _accountState.update {
            it.copy(
                selectedChannelId = channelId,
                selectedFilter = SubscriptionFilter.FEED,
                selectedPlaylist = null
            )
        }
        if (channelId == null && youtubeAccessToken == null && GoogleYouTubeAuthManager.hasActiveWebYouTubeSession()) {
            channelFeedJob?.cancel()
            channelFeedJob = viewModelScope.launch {
                _accountState.update { it.copy(isLoadingChannelFeed = true) }
                val creds = GoogleYouTubeAuthManager.extractWebYouTubeSessionCredentials()
                val feed = if (creds != null) {
                    accountApi.fetchWebSessionSubscriptionsFeed(creds, shieldSettings.value.language.code)
                        .getOrDefault(emptyList())
                } else emptyList()
                if (feed.isNotEmpty()) {
                    _accountState.update { it.copy(channelFeedVideos = feed, isLoadingChannelFeed = false) }
                } else {
                    loadSubscribedChannelsFeed(_accountState.value.subscriptions, null)
                }
            }
            return
        }
        loadSubscribedChannelsFeed(_accountState.value.subscriptions, channelId)
    }

    private fun loadSubscribedChannelsFeed(
        subscriptions: List<SubscribedChannel>,
        selectedChannelId: String?
    ) {
        channelFeedJob?.cancel()
        channelFeedJob = viewModelScope.launch {
            _accountState.update { it.copy(isLoadingChannelFeed = true) }
            val targetChannels = if (selectedChannelId != null) {
                subscriptions.filter { it.channelId == selectedChannelId }
            } else {
                subscriptions.take(6)
            }

            val videos = coroutineScope {
                targetChannels.map { ch ->
                    async {
                        channelFeedCache.get(ch.channelId) ?: accountApi
                            .fetchChannelRecentVideos(ch.channelId)
                            .getOrDefault(emptyList())
                            .distinctBy { it.id }
                            .also { list -> if (list.isNotEmpty()) channelFeedCache.put(ch.channelId, list) }
                    }
                }.awaitAll().flatten()
            }.distinctBy { it.id }
                .sortedByDescending { it.publishedText }
                .take(30)

            _accountState.update {
                it.copy(
                    channelFeedVideos = videos,
                    isLoadingChannelFeed = false
                )
            }
        }
    }

    fun openPlaylist(playlist: YouTubePlaylist) {
        val token = youtubeAccessToken
        val webCreds = if (token == null) GoogleYouTubeAuthManager.extractWebYouTubeSessionCredentials() else null
        if (token == null && webCreds == null) return
        playlistJob?.cancel()
        _accountState.update {
            it.copy(
                selectedPlaylist = playlist,
                playlistVideos = emptyList(),
                isLoadingPlaylistVideos = true
            )
        }
        playlistJob = viewModelScope.launch {
            val result = if (token != null) {
                accountApi.fetchPlaylistVideos(token, playlist.playlistId)
            } else {
                accountApi.fetchWebSessionPlaylistVideos(
                    credentials = webCreds!!,
                    playlistId = playlist.playlistId,
                    languageCode = shieldSettings.value.language.code
                )
            }
            result
                .onSuccess { list ->
                    _accountState.update {
                        it.copy(
                            playlistVideos = list.distinctBy { v -> v.id },
                            isLoadingPlaylistVideos = false
                        )
                    }
                }
                .onFailure { err ->
                    _accountState.update {
                        it.copy(
                            isLoadingPlaylistVideos = false,
                            errorMessage = err.localizedMessage
                        )
                    }
                }
        }
    }

    fun closePlaylist() {
        playlistJob?.cancel()
        _accountState.update { it.copy(selectedPlaylist = null, playlistVideos = emptyList(), isLoadingPlaylistVideos = false) }
    }

    fun signOutAccount() {
        accountJob?.cancel()
        channelFeedJob?.cancel()
        playlistJob?.cancel()
        youtubeAccessToken = null
        channelFeedCache.evictAll()
        GoogleYouTubeAuthManager.clearWebSessionStorage()
        _accountState.value = AccountUiState()
    }

    // --- Cache Management ---
    fun refreshCacheSize() {
        viewModelScope.launch {
            val bytes = CacheManager.measureCacheBytes(appContext)
            _cacheState.update { it.copy(cacheBytes = bytes) }
        }
    }

    fun clearAppCache() {
        if (_cacheState.value.isClearing) return
        viewModelScope.launch {
            _cacheState.update { it.copy(isClearing = true, didClear = false, lastFreedBytes = 0L) }
            categoryCache.evictAll()
            channelFeedCache.evictAll()
            val result = CacheManager.clearAllCache(appContext)
            _cacheState.value = CacheUiState(
                cacheBytes = result.remainingBytes,
                isClearing = false,
                didClear = true,
                lastFreedBytes = result.freedBytes
            )
        }
    }

    // --- Search ---
    fun onSearchQueryChanged(query: String) {
        _searchState.update { it.copy(query = query, errorMessage = null) }
        suggestionJob?.cancel()
        if (query.trim().length < 2) {
            _searchState.update { it.copy(suggestions = emptyList()) }
            return
        }
        suggestionJob = viewModelScope.launch {
            delay(220)
            val suggestions = repository.fetchSearchSuggestions(
                query = query,
                languageCode = shieldSettings.value.language.code
            )
            _searchState.update { it.copy(suggestions = suggestions) }
        }
    }

    fun submitSearch(rawQuery: String = _searchState.value.query) {
        val query = rawQuery.trim()
        if (query.isEmpty()) return

        // Only treat search input as a direct video URL if it actually contains a YouTube domain;
        // never hijack normal 11-letter English/Vietnamese search words like "programming" or "documentary"!
        val extractedId = if (query.contains("youtu.be", ignoreCase = true) ||
            query.contains("youtube.com", ignoreCase = true) ||
            query.contains("youtube-nocookie.com", ignoreCase = true)
        ) {
            YouTubeUrlParser.extractVideoId(query)
        } else {
            null
        }
        if (extractedId != null) {
            _isSearchOpen.value = false
            playVideoById(extractedId)
            return
        }

        suggestionJob?.cancel()
        searchJob?.cancel()
        _searchState.update {
            it.copy(
                query = query,
                suggestions = emptyList(),
                isLoading = true,
                hasSearched = true,
                errorMessage = null
            )
        }
        searchJob = viewModelScope.launch {
            repository.recordSearchQuery(query)
            val lang = shieldSettings.value.language
            repository.searchVideos(query, limit = 28, languageCode = lang.code)
                .onSuccess { rawVideos ->
                    _searchState.update {
                        it.copy(
                            isLoading = false,
                            results = rawVideos.distinctBy { v -> v.id },
                            errorMessage = null
                        )
                    }
                }
                .onFailure { err ->
                    _searchState.update {
                        it.copy(
                            isLoading = false,
                            errorMessage = err.localizedMessage ?: if (lang == AppLanguage.EN) {
                                "Search failed. Please try again."
                            } else {
                                "Tìm kiếm thất bại. Vui lòng thử lại."
                            }
                        )
                    }
                }
        }
    }

    fun clearSearchInput() {
        suggestionJob?.cancel()
        searchJob?.cancel()
        _searchState.update {
            it.copy(
                query = "",
                suggestions = emptyList(),
                isLoading = false,
                hasSearched = false,
                results = emptyList(),
                errorMessage = null
            )
        }
    }

    fun deleteSearchQuery(query: String) {
        viewModelScope.launch { repository.deleteSearchQuery(query) }
    }

    fun clearSearchHistory() {
        viewModelScope.launch { repository.clearSearchHistory() }
    }

    // --- Player, Background Service, Autoplay & Sleep Timer ---
    fun playVideo(video: VideoItem) {
        val updatedPrevious = pushPreviousVideo(
            stack = _playerState.value.previousVideos,
            current = _playerState.value.activeVideo,
            nextVideoId = video.id
        )
        playVideoInternal(video = video, updatedPreviousStack = updatedPrevious)
    }

    fun playPreviousVideo() {
        val stack = _playerState.value.previousVideos
        val previous = stack.lastOrNull() ?: return
        playVideoInternal(
            video = previous,
            updatedPreviousStack = stack.dropLast(1)
        )
    }

    private fun playVideoInternal(
        video: VideoItem,
        updatedPreviousStack: List<VideoItem>,
        preserveFullscreen: Boolean = false
    ) {
        val settings = shieldSettings.value
        val hasWebSession = GoogleYouTubeAuthManager.hasActiveWebYouTubeSession()
        if (_accountState.value.hasWebYouTubeSession != hasWebSession) {
            _accountState.update { it.copy(hasWebYouTubeSession = hasWebSession) }
        }
        val defaultMode = if (com.example.util.WebViewStabilityHelper.shouldPreferLightweightEmbed()) {
            PlayerMode.CLEAN_EMBED
        } else if (settings.preferWebPlayer || hasWebSession || _accountState.value.isSignedIn) {
            PlayerMode.CLEAN_WEB
        } else {
            PlayerMode.CLEAN_EMBED
        }
        _playerState.update {
            it.copy(
                activeVideo = video,
                isExpanded = true,
                isFullscreen = if (preserveFullscreen) it.isFullscreen else false,
                isPureFocusMode = if (preserveFullscreen) it.isPureFocusMode else false,
                isPlaying = true,
                mode = defaultMode,
                seekCommand = SeekCommand(),
                previousVideos = updatedPreviousStack,
                relatedVideos = emptyList(),
                isLoadingRelated = true
            )
        }
        if (settings.backgroundPlayEnabled) {
            BackgroundPlaybackService.startOrUpdate(appContext, video.title, video.channelName)
        }
        // Re-assert app-bound EQ profile as playback starts
        AppAudioEqualizerManager.applySettings(EqProfileStore.current(appContext), forceReapply = true)
        viewModelScope.launch {
            repository.recordWatchHistory(video)
            if (video.channelAvatarUrl.isBlank()) {
                val resolvedAvatar = repository.fetchChannelAvatarForVideo(video.id)
                if (resolvedAvatar.isNotBlank()) {
                    val enriched = video.copy(channelAvatarUrl = resolvedAvatar)
                    _playerState.update { current ->
                        if (current.activeVideo?.id == video.id) {
                            current.copy(activeVideo = current.activeVideo.copy(channelAvatarUrl = resolvedAvatar))
                        } else {
                            current
                        }
                    }
                    repository.recordWatchHistory(enriched)
                }
            }
        }
        resetAndBootstrapEngagement(video.id)
        fetchRelatedFor(video)
    }

    // --- Video Comments & Live Chat ---
    private fun resetAndBootstrapEngagement(videoId: String) {
        engagementBootstrapJob?.cancel()
        commentsJob?.cancel()
        liveChatPollJob?.cancel()
        _activePlayerPanelTab.value = PlayerPanelTab.UP_NEXT
        _commentsState.value = CommentsUiState(videoId = videoId)
        _liveChatState.value = LiveChatUiState(videoId = videoId)
        bootstrapVideoEngagement(videoId, autoLoadCommentsIfActive = false)
    }

    private fun bootstrapVideoEngagement(
        videoId: String,
        autoLoadCommentsIfActive: Boolean
    ) {
        engagementBootstrapJob?.cancel()
        engagementBootstrapJob = viewModelScope.launch {
            val langCode = shieldSettings.value.language.code
            engagementRepository.fetchVideoEngagementBootstrap(videoId, languageCode = langCode)
                .onSuccess { bootstrap ->
                    if (_playerState.value.activeVideo?.id != videoId) return@onSuccess
                    val topToken = bootstrap.topCommentsContinuation ?: bootstrap.commentsContinuation
                    _commentsState.update { current ->
                        if (current.videoId != videoId) current
                        else current.copy(
                            totalCountText = bootstrap.commentsCountText.ifBlank { current.totalCountText },
                            topContinuation = topToken ?: current.topContinuation,
                            newestContinuation = bootstrap.newestCommentsContinuation ?: current.newestContinuation,
                            commentsDisabled = bootstrap.commentsDisabled
                        )
                    }
                    val hasActiveLiveChat = !bootstrap.liveChatContinuation.isNullOrBlank() && !bootstrap.isLiveChatReplay
                    _liveChatState.update { current ->
                        if (current.videoId != videoId) current
                        else current.copy(
                            isAvailable = hasActiveLiveChat,
                            isReplay = bootstrap.isLiveChatReplay,
                            hasCheckedAvailability = true,
                            continuationToken = if (hasActiveLiveChat) bootstrap.liveChatContinuation else null,
                            initialContinuationToken = if (hasActiveLiveChat) bootstrap.liveChatContinuation else null,
                            errorMessage = null
                        )
                    }

                    val activeTab = _activePlayerPanelTab.value
                    if ((autoLoadCommentsIfActive || activeTab == PlayerPanelTab.COMMENTS) &&
                        !_commentsState.value.hasLoadedOnce &&
                        !bootstrap.commentsDisabled &&
                        topToken != null
                    ) {
                        loadCommentsWithToken(videoId = videoId, token = topToken, resetList = true)
                    }
                    if (activeTab == PlayerPanelTab.LIVE_CHAT) {
                        if (hasActiveLiveChat && !_liveChatState.value.isPaused) {
                            startLiveChatPolling()
                        } else if (!hasActiveLiveChat) {
                            stopLiveChatPolling()
                            _activePlayerPanelTab.value = PlayerPanelTab.UP_NEXT
                        }
                    }
                }
                .onFailure { err ->
                    if (_playerState.value.activeVideo?.id != videoId) return@onFailure
                    _liveChatState.update { current ->
                        if (current.videoId != videoId) current
                        else current.copy(hasCheckedAvailability = true, isLoading = false)
                    }
                    if (_activePlayerPanelTab.value == PlayerPanelTab.COMMENTS && !_commentsState.value.hasLoadedOnce) {
                        val isEn = shieldSettings.value.language == AppLanguage.EN
                        _commentsState.update { current ->
                            current.copy(
                                isLoading = false,
                                errorMessage = err.localizedMessage ?: if (isEn) {
                                    "Could not load comments."
                                } else {
                                    "Chưa tải được bình luận."
                                }
                            )
                        }
                    }
                }
        }
    }

    fun selectPlayerPanelTab(tab: PlayerPanelTab) {
        if (tab == PlayerPanelTab.LIVE_CHAT && !_liveChatState.value.isActiveLiveStream) {
            return
        }
        if (_activePlayerPanelTab.value == tab) return
        _activePlayerPanelTab.value = tab
        val videoId = _playerState.value.activeVideo?.id ?: return
        when (tab) {
            PlayerPanelTab.UP_NEXT -> {
                stopLiveChatPolling()
            }
            PlayerPanelTab.COMMENTS -> {
                stopLiveChatPolling()
                val current = _commentsState.value
                if (!current.hasLoadedOnce && !current.isLoading && !current.commentsDisabled) {
                    val token = when (current.sortMode) {
                        CommentSortMode.TOP -> current.topContinuation
                        CommentSortMode.NEWEST -> current.newestContinuation ?: current.topContinuation
                    }
                    if (token != null) {
                        loadCommentsWithToken(videoId = videoId, token = token, resetList = true)
                    } else {
                        _commentsState.update { it.copy(isLoading = true, errorMessage = null) }
                        bootstrapVideoEngagement(videoId, autoLoadCommentsIfActive = true)
                    }
                }
            }
            PlayerPanelTab.LIVE_CHAT -> {
                val chat = _liveChatState.value
                if (chat.isActiveLiveStream && !chat.isPaused) {
                    startLiveChatPolling()
                }
            }
        }
    }

    fun selectCommentSort(mode: CommentSortMode) {
        val videoId = _playerState.value.activeVideo?.id ?: return
        val current = _commentsState.value
        if (current.sortMode == mode && current.comments.isNotEmpty() && !current.isLoading) return
        val token = when (mode) {
            CommentSortMode.TOP -> current.topContinuation
            CommentSortMode.NEWEST -> current.newestContinuation
        }
        _commentsState.update { it.copy(sortMode = mode, errorMessage = null) }
        if (token != null) {
            loadCommentsWithToken(videoId = videoId, token = token, resetList = true)
        } else {
            refreshComments()
        }
    }

    fun refreshComments() {
        val videoId = _playerState.value.activeVideo?.id ?: return
        val current = _commentsState.value
        val token = when (current.sortMode) {
            CommentSortMode.TOP -> current.topContinuation
            CommentSortMode.NEWEST -> current.newestContinuation ?: current.topContinuation
        }
        if (token != null) {
            loadCommentsWithToken(videoId = videoId, token = token, resetList = true)
        } else {
            _commentsState.update { it.copy(isLoading = true, errorMessage = null) }
            bootstrapVideoEngagement(videoId, autoLoadCommentsIfActive = true)
        }
    }

    fun loadMoreComments() {
        val videoId = _playerState.value.activeVideo?.id ?: return
        val current = _commentsState.value
        val nextToken = current.nextContinuation ?: return
        if (current.isLoading || current.isLoadingMore || current.comments.size >= MAX_COMMENTS_LOADED) {
            return
        }
        loadCommentsWithToken(videoId = videoId, token = nextToken, resetList = false)
    }

    private fun loadCommentsWithToken(
        videoId: String,
        token: String,
        resetList: Boolean
    ) {
        commentsJob?.cancel()
        _commentsState.update { current ->
            if (resetList) {
                current.copy(isLoading = true, isLoadingMore = false, errorMessage = null)
            } else {
                current.copy(isLoadingMore = true, errorMessage = null)
            }
        }
        commentsJob = viewModelScope.launch {
            val langCode = shieldSettings.value.language.code
            val isEn = shieldSettings.value.language == AppLanguage.EN
            engagementRepository.fetchCommentsPage(token, languageCode = langCode)
                .onSuccess { page ->
                    if (_playerState.value.activeVideo?.id != videoId) return@onSuccess
                    _commentsState.update { current ->
                        if (current.videoId != videoId) return@update current
                        val merged = if (resetList) {
                            page.comments
                        } else {
                            (current.comments + page.comments).distinctBy { it.id }
                        }.take(MAX_COMMENTS_LOADED)
                        current.copy(
                            comments = merged,
                            totalCountText = page.totalCountText.ifBlank { current.totalCountText },
                            topContinuation = page.topSortContinuation ?: current.topContinuation,
                            newestContinuation = page.newestSortContinuation ?: current.newestContinuation,
                            nextContinuation = if (merged.size >= MAX_COMMENTS_LOADED) null else page.nextContinuation,
                            isLoading = false,
                            isLoadingMore = false,
                            hasLoadedOnce = true,
                            commentsDisabled = page.commentsDisabled || (current.commentsDisabled && merged.isEmpty()),
                            errorMessage = null
                        )
                    }
                }
                .onFailure { err ->
                    if (_playerState.value.activeVideo?.id != videoId) return@onFailure
                    _commentsState.update { current ->
                        current.copy(
                            isLoading = false,
                            isLoadingMore = false,
                            hasLoadedOnce = true,
                            errorMessage = err.localizedMessage ?: if (isEn) {
                                "Could not load comments. Please try again."
                            } else {
                                "Chưa tải được bình luận. Vui lòng thử lại."
                            }
                        )
                    }
                }
        }
    }

    fun toggleCommentReplies(commentId: String) {
        val videoId = _playerState.value.activeVideo?.id ?: return
        val target = _commentsState.value.comments.firstOrNull { it.id == commentId } ?: return
        if (target.replies.isNotEmpty()) {
            _commentsState.update { current ->
                current.copy(
                    comments = current.comments.map { item ->
                        if (item.id == commentId) item.copy(repliesExpanded = !item.repliesExpanded) else item
                    }
                )
            }
            return
        }
        val token = target.repliesContinuationToken ?: return
        if (target.isLoadingReplies) return

        _commentsState.update { current ->
            current.copy(
                comments = current.comments.map { item ->
                    if (item.id == commentId) {
                        item.copy(isLoadingReplies = true, repliesExpanded = true)
                    } else {
                        item
                    }
                }
            )
        }
        viewModelScope.launch {
            val langCode = shieldSettings.value.language.code
            engagementRepository.fetchCommentReplies(token, languageCode = langCode)
                .onSuccess { page ->
                    if (_playerState.value.activeVideo?.id != videoId) return@onSuccess
                    _commentsState.update { current ->
                        current.copy(
                            comments = current.comments.map { item ->
                                if (item.id == commentId) {
                                    item.copy(
                                        replies = page.comments.take(30),
                                        isLoadingReplies = false,
                                        repliesExpanded = true
                                    )
                                } else {
                                    item
                                }
                            }
                        )
                    }
                }
                .onFailure {
                    if (_playerState.value.activeVideo?.id != videoId) return@onFailure
                    _commentsState.update { current ->
                        current.copy(
                            comments = current.comments.map { item ->
                                if (item.id == commentId) {
                                    item.copy(isLoadingReplies = false, repliesExpanded = false)
                                } else {
                                    item
                                }
                            }
                        )
                    }
                }
        }
    }

    fun toggleLiveChatPause() {
        val currentlyPaused = _liveChatState.value.isPaused
        if (currentlyPaused) {
            _liveChatState.update { it.copy(isPaused = false, errorMessage = null) }
            if (_activePlayerPanelTab.value == PlayerPanelTab.LIVE_CHAT) {
                startLiveChatPolling()
            }
        } else {
            _liveChatState.update { it.copy(isPaused = true) }
            stopLiveChatPolling()
        }
    }

    fun refreshLiveChat() {
        val videoId = _playerState.value.activeVideo?.id ?: return
        stopLiveChatPolling()
        val initialToken = _liveChatState.value.initialContinuationToken
        if (initialToken != null) {
            _liveChatState.update {
                it.copy(
                    continuationToken = initialToken,
                    isPaused = false,
                    isLoading = true,
                    errorMessage = null
                )
            }
            startLiveChatPolling()
        } else {
            _liveChatState.update {
                it.copy(
                    hasCheckedAvailability = false,
                    isPaused = false,
                    isLoading = true,
                    errorMessage = null
                )
            }
            bootstrapVideoEngagement(videoId, autoLoadCommentsIfActive = false)
        }
    }

    private fun startLiveChatPolling() {
        val videoId = _playerState.value.activeVideo?.id ?: return
        val current = _liveChatState.value
        if (!current.isActiveLiveStream || current.isPaused) return
        val startToken = current.continuationToken ?: current.initialContinuationToken ?: return

        liveChatPollJob?.cancel()
        liveChatPollJob = viewModelScope.launch {
            var token: String? = startToken
            var isReplay = current.isReplay
            var consecutiveErrors = 0
            _liveChatState.update {
                it.copy(isLivePolling = true, isLoading = it.messages.isEmpty(), errorMessage = null)
            }

            while (token != null &&
                _playerState.value.activeVideo?.id == videoId &&
                _playerState.value.isExpanded &&
                !_playerState.value.isFullscreen &&
                !_playerState.value.isPureFocusMode &&
                _activePlayerPanelTab.value == PlayerPanelTab.LIVE_CHAT &&
                !_liveChatState.value.isPaused
            ) {
                val langCode = shieldSettings.value.language.code
                val isEn = shieldSettings.value.language == AppLanguage.EN
                val result = engagementRepository.fetchLiveChatBatch(
                    continuationToken = token,
                    isReplay = isReplay,
                    languageCode = langCode
                )
                if (_playerState.value.activeVideo?.id != videoId) break

                var nextDelayMs = 4_000L
                result.onSuccess { batch ->
                    consecutiveErrors = 0
                    isReplay = batch.isReplay
                    token = batch.nextContinuation
                    nextDelayMs = batch.pollIntervalMs
                    _liveChatState.update { state ->
                        if (state.videoId != videoId) return@update state
                        val merged = if (batch.messages.isEmpty()) {
                            state.messages
                        } else {
                            (state.messages + batch.messages)
                                .distinctBy { it.id }
                                .takeLast(MAX_LIVE_CHAT_MESSAGES)
                        }
                        state.copy(
                            messages = merged,
                            isReplay = batch.isReplay,
                            isLoading = false,
                            isLivePolling = batch.nextContinuation != null,
                            continuationToken = batch.nextContinuation,
                            pollIntervalMs = batch.pollIntervalMs,
                            errorMessage = null
                        )
                    }
                }.onFailure { err ->
                    consecutiveErrors++
                    nextDelayMs = (4_000L * consecutiveErrors).coerceAtMost(12_000L)
                    if (consecutiveErrors >= 3) {
                        _liveChatState.update { state ->
                            state.copy(
                                isLoading = false,
                                isLivePolling = false,
                                errorMessage = err.localizedMessage ?: if (isEn) {
                                    "Live chat temporarily disconnected."
                                } else {
                                    "Tạm mất kết nối trò chuyện trực tiếp."
                                }
                            )
                        }
                        token = null
                    }
                }

                if (token != null) {
                    delay(nextDelayMs)
                }
            }

            _liveChatState.update { it.copy(isLivePolling = false, isLoading = false) }
        }
    }

    private fun stopLiveChatPolling() {
        liveChatPollJob?.cancel()
        liveChatPollJob = null
        _liveChatState.update { it.copy(isLivePolling = false) }
    }

    companion object {
        private const val MAX_PREVIOUS_VIDEOS = 30
        private const val MAX_COMMENTS_LOADED = 250
        private const val MAX_LIVE_CHAT_MESSAGES = 200

        internal fun pushPreviousVideo(
            stack: List<VideoItem>,
            current: VideoItem?,
            nextVideoId: String,
            maxSize: Int = MAX_PREVIOUS_VIDEOS
        ): List<VideoItem> {
            if (current == null || current.id == nextVideoId) return stack
            val trimmed = if (stack.lastOrNull()?.id == current.id) stack else stack + current
            return if (trimmed.size > maxSize) trimmed.takeLast(maxSize) else trimmed
        }
    }

    fun playVideoById(videoId: String) {
        val safeId = videoId.trim()
        if (!YouTubeUrlParser.isValidVideoId(safeId)) return
        val initial = VideoItem(
            id = safeId,
            title = "YouTube ($safeId)",
            channelName = "YouTube",
            thumbnailUrl = "https://i.ytimg.com/vi/$safeId/mqdefault.jpg"
        )
        playVideo(initial)
        viewModelScope.launch {
            val resolved = repository.fetchVideoMetadata(safeId)
            _playerState.update { current ->
                if (current.activeVideo?.id == safeId) {
                    current.copy(activeVideo = resolved)
                } else {
                    current
                }
            }
            if (shieldSettings.value.backgroundPlayEnabled && _playerState.value.activeVideo?.id == safeId) {
                BackgroundPlaybackService.startOrUpdate(appContext, resolved.title, resolved.channelName)
            }
            repository.recordWatchHistory(resolved)
            fetchRelatedFor(resolved)
        }
    }

    private fun fetchRelatedFor(video: VideoItem) {
        relatedJob?.cancel()
        relatedJob = viewModelScope.launch {
            val queryTerms = buildString {
                if (video.channelName.isNotBlank() && video.channelName != "YouTube") {
                    append(video.channelName).append(" ")
                }
                append(video.title.split(" ").take(5).joinToString(" "))
            }.trim().ifBlank { "nhạc chill công nghệ việt nam" }

            repository.searchVideos(
                query = queryTerms,
                limit = 12,
                languageCode = shieldSettings.value.language.code
            )
                .onSuccess { list ->
                    val filtered = list.filter { it.id != video.id }.distinctBy { it.id }
                    _playerState.update {
                        it.copy(relatedVideos = filtered, isLoadingRelated = false)
                    }
                }
                .onFailure {
                    _playerState.update { it.copy(isLoadingRelated = false) }
                }
        }
    }

    fun playNextRelatedVideo(preserveFullscreen: Boolean = false) {
        val next = _playerState.value.relatedVideos.firstOrNull() ?: return
        val updatedPrevious = pushPreviousVideo(
            stack = _playerState.value.previousVideos,
            current = _playerState.value.activeVideo,
            nextVideoId = next.id
        )
        playVideoInternal(
            video = next,
            updatedPreviousStack = updatedPrevious,
            preserveFullscreen = preserveFullscreen
        )
    }

    fun onVideoEnded() {
        val state = _playerState.value
        if (!state.isLooping && shieldSettings.value.autoplayNextEnabled) {
            playNextRelatedVideo(preserveFullscreen = state.isFullscreen || state.isPureFocusMode)
        }
    }

    fun seekBySeconds(deltaSeconds: Int) {
        _playerState.update {
            it.copy(seekCommand = SeekCommand(id = System.nanoTime(), deltaSeconds = deltaSeconds))
        }
    }

    fun onPlaybackStateChanged(isPlaying: Boolean) {
        _playerState.update { current ->
            if (current.isPlaying == isPlaying) current else current.copy(isPlaying = isPlaying)
        }
    }

    fun togglePlayPause() {
        _playerState.update {
            it.copy(
                isPlaying = !it.isPlaying,
                playPauseToggleCounter = it.playPauseToggleCounter + 1
            )
        }
    }

    fun toggleAudioOnlyMode() {
        _playerState.update { it.copy(audioOnlyMode = !it.audioOnlyMode) }
    }

    fun minimizePlayer() {
        stopLiveChatPolling()
        _playerState.update { it.copy(isExpanded = false, isFullscreen = false, isPureFocusMode = false) }
    }

    fun expandPlayer() {
        if (_playerState.value.activeVideo != null) {
            _playerState.update { it.copy(isExpanded = true) }
            if (_activePlayerPanelTab.value == PlayerPanelTab.LIVE_CHAT && !_liveChatState.value.isPaused) {
                startLiveChatPolling()
            }
        }
    }

    fun closePlayer() {
        sleepTimerJob?.cancel()
        engagementBootstrapJob?.cancel()
        commentsJob?.cancel()
        stopLiveChatPolling()
        BackgroundPlaybackService.stop(appContext)
        _playerState.value = PlayerUiState()
        _activePlayerPanelTab.value = PlayerPanelTab.UP_NEXT
        _commentsState.value = CommentsUiState()
        _liveChatState.value = LiveChatUiState()
    }

    fun setFullscreen(fullscreen: Boolean) {
        _playerState.update {
            it.copy(
                isFullscreen = fullscreen,
                isPureFocusMode = if (fullscreen) it.isPureFocusMode else false
            )
        }
        if (fullscreen) {
            stopLiveChatPolling()
        } else if (_activePlayerPanelTab.value == PlayerPanelTab.LIVE_CHAT && !_liveChatState.value.isPaused) {
            startLiveChatPolling()
        }
    }

    fun enterPureFocusMode() {
        if (_playerState.value.activeVideo == null) return
        _showEqSheet.value = false
        _showSleepTimerSheet.value = false
        _showQuickSettingsSheet.value = false
        _showPasteDialog.value = false
        stopLiveChatPolling()
        _playerState.update {
            it.copy(
                isExpanded = true,
                isFullscreen = true,
                isPureFocusMode = true,
                audioOnlyMode = false
            )
        }
    }

    fun exitPureFocusMode() {
        _playerState.update {
            it.copy(
                isPureFocusMode = false,
                isFullscreen = false
            )
        }
        if (_playerState.value.isExpanded &&
            _activePlayerPanelTab.value == PlayerPanelTab.LIVE_CHAT &&
            !_liveChatState.value.isPaused
        ) {
            startLiveChatPolling()
        }
    }

    fun togglePureFocusMode() {
        if (_playerState.value.isPureFocusMode) {
            exitPureFocusMode()
        } else {
            enterPureFocusMode()
        }
    }

    fun switchPlayerMode(mode: PlayerMode) {
        _playerState.update { it.copy(mode = mode) }
    }

    fun setVideoFillMode(fill: Boolean) {
        _playerState.update { it.copy(videoFillMode = fill) }
    }

    fun toggleVideoFillMode() {
        _playerState.update { it.copy(videoFillMode = !it.videoFillMode) }
    }

    fun setPlaybackSpeed(speed: Float) {
        val clamped = ((speed.coerceIn(0.25f, 3.0f) * 20f).roundToInt() / 20f)
        _playerState.update { it.copy(playbackSpeed = clamped) }
    }

    fun toggleLoop() {
        _playerState.update { it.copy(isLooping = !it.isLooping) }
    }

    fun openSleepTimerSheet() {
        _showEqSheet.value = false
        _showQuickSettingsSheet.value = false
        _showPasteDialog.value = false
        _showSleepTimerSheet.value = true
    }

    fun dismissSleepTimerSheet() {
        _showSleepTimerSheet.value = false
    }

    fun setSleepTimerMinutes(minutes: Int?) {
        sleepTimerJob?.cancel()
        if (minutes == null || minutes <= 0) {
            _playerState.update { it.copy(sleepTimerRemainingSeconds = null) }
            return
        }
        val clampedSeconds = (minutes.coerceAtMost(360)) * 60
        startSleepCountdown(clampedSeconds)
    }

    fun addFiveMinutesToSleepTimer() {
        val current = _playerState.value.sleepTimerRemainingSeconds ?: 0
        sleepTimerJob?.cancel()
        val nextSeconds = (current + 5 * 60).coerceAtMost(360 * 60)
        startSleepCountdown(nextSeconds)
    }

    private fun startSleepCountdown(totalSeconds: Int) {
        var remaining = totalSeconds
        _playerState.update { it.copy(sleepTimerRemainingSeconds = remaining) }
        sleepTimerJob = viewModelScope.launch {
            while (remaining > 0) {
                delay(1_000)
                remaining--
                _playerState.update { it.copy(sleepTimerRemainingSeconds = remaining) }
            }
            _playerState.update {
                it.copy(
                    isPlaying = false,
                    sleepTimerRemainingSeconds = null,
                    pauseSignalCounter = it.pauseSignalCounter + 1
                )
            }
            BackgroundPlaybackService.stop(appContext)
        }
    }

    // --- Quick Brightness & Volume Settings Sheet ---
    fun openQuickSettingsSheet() {
        _showEqSheet.value = false
        _showSleepTimerSheet.value = false
        _showPasteDialog.value = false
        _showQuickSettingsSheet.value = true
    }

    fun dismissQuickSettingsSheet() {
        _showQuickSettingsSheet.value = false
    }

    // --- Full-Screen Web Sign-In Browser ---
    fun openFullScreenAuthBrowser(url: String = AuthUrlMatcher.DEFAULT_YOUTUBE_WEB_SIGNIN_URL) {
        _accountState.update { it.copy(errorMessage = null, isAuthorizing = false) }
        _showEqSheet.value = false
        _showSleepTimerSheet.value = false
        _showQuickSettingsSheet.value = false
        _showPasteDialog.value = false
        val safeBaseUrl = AuthUrlMatcher.sanitizeAuthBrowserUrl(url)
        val signedInEmail = _accountState.value.profile?.email?.trim().orEmpty()
        val resolvedUrl = if (
            safeBaseUrl == AuthUrlMatcher.DEFAULT_YOUTUBE_WEB_SIGNIN_URL &&
            signedInEmail.contains("@") &&
            !safeBaseUrl.contains("Email=", ignoreCase = true)
        ) {
            val encodedEmail = runCatching { java.net.URLEncoder.encode(signedInEmail, "UTF-8") }.getOrDefault("")
            if (encodedEmail.isNotBlank()) "$safeBaseUrl&Email=$encodedEmail" else safeBaseUrl
        } else {
            safeBaseUrl
        }
        _fullScreenAuthUrl.value = resolvedUrl
    }

    fun closeFullScreenAuthBrowser(reloadSessions: Boolean) {
        _fullScreenAuthUrl.value = null
        refreshWebSessionStatus(autoLoadAccount = false)
        if (GoogleYouTubeAuthManager.hasActiveWebYouTubeSession()) {
            refreshWebSessionAccountData(retryDelayMs = 200L)
        } else if (reloadSessions) {
            // Cookies can finish flushing right after closing the auth WebView; retry briefly once
            refreshWebSessionAccountData(retryDelayMs = 450L)
        }
        if (reloadSessions) {
            _webReloadCounter.update { it + 1 }
            if (_playerState.value.activeVideo != null) {
                _playerState.update {
                    it.copy(
                        mode = PlayerMode.CLEAN_WEB,
                        reloadSignalCounter = it.reloadSignalCounter + 1
                    )
                }
            }
        }
    }

    // --- Audio Equalizer Controls (Atomically persisted & bound to NonePlay app) ---
    fun openEqSheet() {
        _showSleepTimerSheet.value = false
        _showQuickSettingsSheet.value = false
        _showPasteDialog.value = false
        _showEqSheet.value = true
    }

    fun dismissEqSheet() {
        _showEqSheet.value = false
    }

    private fun mutateEq(transform: (AudioEqSettings) -> AudioEqSettings) {
        val updated = EqProfileStore.update(appContext, transform)
        AppAudioEqualizerManager.applySettings(updated, forceReapply = true)
        eqMirrorJob?.cancel()
        eqMirrorJob = viewModelScope.launch {
            delay(250)
            repository.updateAudioEq(updated)
        }
    }

    fun setEqEnabled(enabled: Boolean) {
        mutateEq { it.copy(enabled = enabled) }
    }

    fun selectEqPreset(preset: EqPreset) {
        mutateEq { current ->
            current.copy(
                enabled = true,
                preset = preset,
                bandLevelsMb = preset.bandsMb,
                bassBoostStrength = preset.defaultBass
            )
        }
    }

    fun updateEqBand(bandIndex: Int, levelMb: Int) {
        mutateEq { current ->
            if (bandIndex !in current.bandLevelsMb.indices) return@mutateEq current
            val newBands = current.bandLevelsMb.toMutableList().apply {
                this[bandIndex] = levelMb.coerceIn(-1200, 1200)
            }
            current.copy(
                enabled = true,
                preset = EqPreset.CUSTOM,
                bandLevelsMb = newBands
            )
        }
    }

    fun updateBassBoost(strength: Int) {
        mutateEq { current ->
            current.copy(
                enabled = true,
                bassBoostStrength = strength.coerceIn(0, 1000)
            )
        }
    }

    fun updateLoudnessBoost(gainMb: Int) {
        mutateEq { current ->
            current.copy(
                enabled = true,
                loudnessGainMb = gainMb.coerceIn(0, 1000)
            )
        }
    }

    fun resetEq() {
        mutateEq { current ->
            AudioEqSettings(enabled = current.enabled)
        }
    }

    fun onAdBlocked() {
        pendingSessionBlocked.incrementAndGet()
        pendingAdsBlocked.incrementAndGet()
        // Coalesce UI counter emissions so ad bursts never trigger 20+ root recompositions/sec on 120Hz displays
        if (sessionUiFlushJob?.isActive != true) {
            sessionUiFlushJob = viewModelScope.launch {
                delay(1_200)
                val uiDelta = pendingSessionBlocked.getAndSet(0L).toInt()
                if (uiDelta > 0) {
                    _sessionBlockedCount.update { it + uiDelta }
                }
            }
        }
        if (adFlushJob?.isActive != true) {
            adFlushJob = viewModelScope.launch {
                delay(5_000)
                val delta = pendingAdsBlocked.getAndSet(0L)
                if (delta > 0L) {
                    repository.incrementAdsBlocked(delta)
                }
            }
        }
    }

    fun toggleSaved(video: VideoItem) {
        val currentlySaved = savedVideos.value.any { it.id == video.id }
        viewModelScope.launch {
            repository.toggleSaved(video, currentlySaved)
        }
    }

    fun removeFromHistory(videoId: String) {
        viewModelScope.launch { repository.removeFromHistory(videoId) }
    }

    fun clearWatchHistory() {
        viewModelScope.launch { repository.clearWatchHistory() }
    }

    fun openPasteDialog() {
        _showEqSheet.value = false
        _showSleepTimerSheet.value = false
        _showQuickSettingsSheet.value = false
        _pasteError.value = null
        _showPasteDialog.value = true
    }

    fun clearPasteError() {
        _pasteError.value = null
    }

    fun dismissPasteDialog() {
        _showPasteDialog.value = false
        _pasteError.value = null
    }

    fun submitPastedLink(input: String) {
        val videoId = YouTubeUrlParser.extractVideoId(input)
        if (videoId == null) {
            val isEn = shieldSettings.value.language == AppLanguage.EN
            _pasteError.value = if (isEn) {
                "This doesn't look like a valid YouTube link."
            } else {
                "Đường dẫn video YouTube chưa đúng."
            }
            return
        }
        _showPasteDialog.value = false
        _pasteError.value = null
        playVideoById(videoId)
    }

    fun handleSharedText(text: String?) {
        val videoId = YouTubeUrlParser.extractVideoId(text) ?: return
        playVideoById(videoId)
    }

    // --- Shield, Theme & Language Settings ---
    fun setAdBlockerEnabled(enabled: Boolean) {
        viewModelScope.launch { repository.setAdBlockerEnabled(enabled) }
    }

    fun setCosmeticFilterEnabled(enabled: Boolean) {
        viewModelScope.launch { repository.setCosmeticFilterEnabled(enabled) }
    }

    fun setHideShorts(enabled: Boolean) {
        viewModelScope.launch { repository.setHideShorts(enabled) }
    }

    fun setFocusMode(enabled: Boolean) {
        viewModelScope.launch { repository.setFocusMode(enabled) }
    }

    fun setPreferWebPlayer(enabled: Boolean) {
        viewModelScope.launch { repository.setPreferWebPlayer(enabled) }
    }

    fun setBackgroundPlayEnabled(enabled: Boolean) {
        viewModelScope.launch { repository.setBackgroundPlayEnabled(enabled) }
        val activeVid = _playerState.value.activeVideo
        if (enabled && activeVid != null) {
            BackgroundPlaybackService.startOrUpdate(appContext, activeVid.title, activeVid.channelName)
        } else if (!enabled) {
            BackgroundPlaybackService.stop(appContext)
        }
    }

    fun setAutoplayNextEnabled(enabled: Boolean) {
        viewModelScope.launch { repository.setAutoplayNextEnabled(enabled) }
    }

    fun setEcoModeEnabled(enabled: Boolean) {
        viewModelScope.launch { repository.setEcoModeEnabled(enabled) }
    }

    fun setThemeMode(mode: ThemeMode) {
        viewModelScope.launch { repository.setThemeMode(mode) }
    }

    fun toggleQuickLightDark(isCurrentlyDark: Boolean) {
        val next = if (isCurrentlyDark) ThemeMode.LIGHT else ThemeMode.DARK
        setThemeMode(next)
    }

    fun setLanguage(language: AppLanguage) {
        viewModelScope.launch { repository.setLanguage(language) }
    }

    fun setShortcutBubbleOpacityPercent(percent: Int) {
        val clamped = percent.coerceIn(0, 100)
        viewModelScope.launch { repository.setShortcutBubbleOpacityPercent(clamped) }
    }
}
