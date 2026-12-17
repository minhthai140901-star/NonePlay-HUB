package com.example.data

import com.example.data.local.PurePlayDatabase
import com.example.data.local.SavedVideoEntity
import com.example.data.local.SearchQueryEntity
import com.example.data.local.WatchHistoryEntity
import com.example.data.model.VideoItem
import com.example.data.prefs.AppLanguage
import com.example.data.prefs.AudioEqSettings
import com.example.data.prefs.ShieldPreferencesRepository
import com.example.data.prefs.ShieldSettings
import com.example.data.prefs.ThemeMode
import com.example.data.remote.YouTubeDiscoveryRepository
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

class PurePlayRepository(
    private val database: PurePlayDatabase,
    private val shieldPrefs: ShieldPreferencesRepository,
    private val discovery: YouTubeDiscoveryRepository
) {
    val shieldSettings: Flow<ShieldSettings> = shieldPrefs.settingsFlow

    val watchHistory: Flow<List<VideoItem>> = database.watchHistoryDao()
        .observeHistory()
        .map { list -> list.map { it.toVideoItem() } }

    val savedVideos: Flow<List<VideoItem>> = database.savedVideoDao()
        .observeSaved()
        .map { list -> list.map { it.toVideoItem() } }

    val recentSearches: Flow<List<String>> = database.searchHistoryDao()
        .observeRecentQueries()
        .map { list -> list.map { it.query } }

    suspend fun searchVideos(
        query: String,
        limit: Int = 24,
        languageCode: String = "vi"
    ): Result<List<VideoItem>> =
        discovery.searchVideos(query, limit, languageCode)

    suspend fun fetchVideoMetadata(videoId: String): VideoItem =
        discovery.fetchVideoMetadata(videoId)

    suspend fun fetchChannelAvatarForVideo(videoId: String): String =
        discovery.fetchChannelAvatarForVideo(videoId)

    suspend fun fetchSearchSuggestions(query: String, languageCode: String = "vi"): List<String> =
        discovery.fetchSearchSuggestions(query, languageCode)

    suspend fun recordWatchHistory(video: VideoItem) {
        database.watchHistoryDao().upsert(
            WatchHistoryEntity(
                videoId = video.id,
                title = video.title,
                channelName = video.channelName,
                duration = video.duration,
                viewsText = video.viewsText,
                thumbnailUrl = video.thumbnailUrl,
                watchedAt = System.currentTimeMillis(),
                channelAvatarUrl = video.channelAvatarUrl
            )
        )
    }

    suspend fun removeFromHistory(videoId: String) {
        database.watchHistoryDao().deleteById(videoId)
    }

    suspend fun clearWatchHistory() {
        database.watchHistoryDao().clearAll()
    }

    suspend fun toggleSaved(video: VideoItem, currentlySaved: Boolean) {
        if (currentlySaved) {
            database.savedVideoDao().deleteById(video.id)
        } else {
            database.savedVideoDao().upsert(
                SavedVideoEntity(
                    videoId = video.id,
                    title = video.title,
                    channelName = video.channelName,
                    duration = video.duration,
                    viewsText = video.viewsText,
                    thumbnailUrl = video.thumbnailUrl,
                    savedAt = System.currentTimeMillis(),
                    channelAvatarUrl = video.channelAvatarUrl
                )
            )
        }
    }

    suspend fun recordSearchQuery(query: String) {
        val cleaned = query.trim()
        if (cleaned.isNotEmpty()) {
            database.searchHistoryDao().upsert(
                SearchQueryEntity(query = cleaned, searchedAt = System.currentTimeMillis())
            )
        }
    }

    suspend fun deleteSearchQuery(query: String) {
        database.searchHistoryDao().delete(query)
    }

    suspend fun clearSearchHistory() {
        database.searchHistoryDao().clearAll()
    }

    suspend fun incrementAdsBlocked(delta: Long = 1L) = shieldPrefs.incrementAdsBlocked(delta)
    suspend fun setAdBlockerEnabled(enabled: Boolean) = shieldPrefs.setAdBlockerEnabled(enabled)
    suspend fun setCosmeticFilterEnabled(enabled: Boolean) = shieldPrefs.setCosmeticFilterEnabled(enabled)
    suspend fun setHideShorts(enabled: Boolean) = shieldPrefs.setHideShorts(enabled)
    suspend fun setFocusMode(enabled: Boolean) = shieldPrefs.setFocusMode(enabled)
    suspend fun setPreferWebPlayer(enabled: Boolean) = shieldPrefs.setPreferWebPlayer(enabled)
    suspend fun setBackgroundPlayEnabled(enabled: Boolean) = shieldPrefs.setBackgroundPlayEnabled(enabled)
    suspend fun setAutoplayNextEnabled(enabled: Boolean) = shieldPrefs.setAutoplayNextEnabled(enabled)
    suspend fun setEcoModeEnabled(enabled: Boolean) = shieldPrefs.setEcoModeEnabled(enabled)
    suspend fun setThemeMode(mode: ThemeMode) = shieldPrefs.setThemeMode(mode)
    suspend fun setLanguage(language: AppLanguage) = shieldPrefs.setLanguage(language)
    suspend fun setShortcutBubbleOpacityPercent(percent: Int) =
        shieldPrefs.setShortcutBubbleOpacityPercent(percent)
    suspend fun updateAudioEq(eq: AudioEqSettings) = shieldPrefs.updateAudioEq(eq)
}
