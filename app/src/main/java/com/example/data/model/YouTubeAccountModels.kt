package com.example.data.model

import androidx.compose.runtime.Immutable

@Immutable
data class YouTubeUserProfile(
    val displayName: String,
    val email: String = "",
    val avatarUrl: String = "",
    val channelId: String = "",
    val channelTitle: String = "",
    val subscriberCountText: String = ""
)

@Immutable
data class SubscribedChannel(
    val channelId: String,
    val title: String,
    val thumbnailUrl: String
)

@Immutable
data class YouTubePlaylist(
    val playlistId: String,
    val title: String,
    val thumbnailUrl: String,
    val itemCount: Int
)
