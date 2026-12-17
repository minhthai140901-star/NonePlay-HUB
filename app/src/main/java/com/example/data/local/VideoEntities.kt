package com.example.data.local

import androidx.room.Entity
import androidx.room.PrimaryKey
import com.example.data.model.VideoItem

@Entity(tableName = "watch_history")
data class WatchHistoryEntity(
    @PrimaryKey val videoId: String,
    val title: String,
    val channelName: String,
    val duration: String,
    val viewsText: String,
    val thumbnailUrl: String,
    val watchedAt: Long = System.currentTimeMillis(),
    val channelAvatarUrl: String = ""
) {
    fun toVideoItem() = VideoItem(
        id = videoId,
        title = title,
        channelName = channelName,
        duration = duration,
        viewsText = viewsText,
        thumbnailUrl = thumbnailUrl,
        channelAvatarUrl = channelAvatarUrl
    )
}

@Entity(tableName = "saved_videos")
data class SavedVideoEntity(
    @PrimaryKey val videoId: String,
    val title: String,
    val channelName: String,
    val duration: String,
    val viewsText: String,
    val thumbnailUrl: String,
    val savedAt: Long = System.currentTimeMillis(),
    val channelAvatarUrl: String = ""
) {
    fun toVideoItem() = VideoItem(
        id = videoId,
        title = title,
        channelName = channelName,
        duration = duration,
        viewsText = viewsText,
        thumbnailUrl = thumbnailUrl,
        channelAvatarUrl = channelAvatarUrl
    )
}

@Entity(tableName = "search_history")
data class SearchQueryEntity(
    @PrimaryKey val query: String,
    val searchedAt: Long = System.currentTimeMillis()
)
