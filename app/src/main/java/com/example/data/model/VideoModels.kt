package com.example.data.model

import androidx.annotation.StringRes
import androidx.compose.runtime.Immutable
import com.example.R

@Immutable
data class VideoItem(
    val id: String,
    val title: String,
    val channelName: String,
    val duration: String = "",
    val viewsText: String = "",
    val publishedText: String = "",
    val thumbnailUrl: String = "https://i.ytimg.com/vi/$id/hqdefault.jpg",
    val channelAvatarUrl: String = ""
)

@Immutable
data class VideoCategory(
    val id: String,
    @StringRes val labelRes: Int,
    val query: String
)

object VideoCategories {
    val all = listOf(
        VideoCategory("trending", R.string.cat_trending, "nhạc trẻ công nghệ podcast việt nam 2026"),
        VideoCategory("music", R.string.cat_music, "nhạc việt acoustic chill hay nhất"),
        VideoCategory("lofi", R.string.cat_lofi, "lofi hip hop study beats chill"),
        VideoCategory("tech", R.string.cat_tech, "đánh giá công nghệ smartphone ai việt nam"),
        VideoCategory("podcast", R.string.cat_podcast, "podcast tiếng việt truyền cảm hứng"),
        VideoCategory("science", R.string.cat_science, "kiến thức khoa học vũ trụ thú vị"),
        VideoCategory("coding", R.string.cat_coding, "lập trình android kotlin công nghệ"),
        VideoCategory("travel", R.string.cat_travel, "du lịch khám phá thiên nhiên 4k")
    )
}
