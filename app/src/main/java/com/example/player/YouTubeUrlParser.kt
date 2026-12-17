package com.example.player

import java.net.URI
import java.net.URLDecoder

object YouTubeUrlParser {

    private const val MAX_INPUT_LENGTH = 2048
    private val videoIdRegex = Regex("^[a-zA-Z0-9_-]{11}$")
    private val embeddedIdRegex = Regex("(?:[?&]v=|youtu\\.be/|/embed/|/shorts/|/live/)([a-zA-Z0-9_-]{11})(?:$|[^a-zA-Z0-9_-])")

    fun isValidVideoId(videoId: String?): Boolean {
        return !videoId.isNullOrEmpty() && videoIdRegex.matches(videoId)
    }

    fun requireValidVideoId(videoId: String): String {
        val trimmed = videoId.trim()
        require(isValidVideoId(trimmed)) { "Invalid YouTube video ID" }
        return trimmed
    }

    fun extractVideoId(input: String?): String? {
        val trimmed = input?.trim()?.take(MAX_INPUT_LENGTH).orEmpty()
        if (trimmed.isEmpty()) return null

        if (videoIdRegex.matches(trimmed)) {
            return trimmed
        }

        // First try structured URI parsing (pure JVM + Android compatible)
        runCatching {
            val uri = URI(trimmed)
            val scheme = uri.scheme?.lowercase().orEmpty()
            if ((scheme == "https" || scheme == "http") && uri.userInfo == null) {
                val host = uri.host?.lowercase().orEmpty()
                val segments = uri.path.orEmpty()
                    .split("/")
                    .filter { it.isNotEmpty() }

                if (host == "youtu.be" || host.endsWith(".youtu.be")) {
                    val segment = segments.firstOrNull()
                    if (segment != null && videoIdRegex.matches(segment)) return segment
                }

                if (host == "youtube.com" || host.endsWith(".youtube.com") ||
                    host == "youtube-nocookie.com" || host.endsWith(".youtube-nocookie.com")
                ) {
                    val vParam = extractQueryParam(uri.rawQuery, "v")
                    if (vParam != null && videoIdRegex.matches(vParam)) return vParam

                    if (segments.size >= 2 && segments[0] in setOf("shorts", "embed", "live", "v")) {
                        val candidate = segments[1]
                        if (videoIdRegex.matches(candidate)) return candidate
                    }
                }
            }
        }

        // Fallback regex match (extracts from shared text like "Check this video https://youtu.be/abc12345678")
        val match = embeddedIdRegex.find(trimmed)
        return match?.groupValues?.getOrNull(1)?.takeIf { videoIdRegex.matches(it) }
    }

    private fun extractQueryParam(rawQuery: String?, key: String): String? {
        if (rawQuery.isNullOrBlank()) return null
        for (pair in rawQuery.split("&")) {
            val eqIdx = pair.indexOf('=')
            if (eqIdx <= 0) continue
            val paramKey = pair.substring(0, eqIdx)
            if (paramKey == key) {
                return runCatching {
                    URLDecoder.decode(pair.substring(eqIdx + 1), "UTF-8")
                }.getOrNull()
            }
        }
        return null
    }

    fun buildCleanEmbedUrl(videoId: String): String {
        val safeId = requireValidVideoId(videoId)
        return "https://www.youtube.com/embed/$safeId?autoplay=1&rel=0&modestbranding=1&playsinline=1&enablejsapi=1&iv_load_policy=3"
    }

    fun buildMobileWatchUrl(videoId: String): String {
        val safeId = requireValidVideoId(videoId)
        return "https://m.youtube.com/watch?v=$safeId"
    }

    fun buildShareUrl(videoId: String): String {
        val safeId = requireValidVideoId(videoId)
        return "https://youtu.be/$safeId"
    }

    /**
     * Detects Vietnamese & English YouTube embed restriction/error overlays (including Error 152-4,
     * Error 150, Error 153, Error 101, and robot sign-in walls) so the player auto-recovers into
     * Full Mode (`CLEAN_WEB`) without requiring manual intervention.
     */
    fun isEmbedPlaybackErrorText(pageText: String?): Boolean {
        if (pageText.isNullOrBlank()) return false
        val lower = pageText.lowercase()
        return EMBED_ERROR_MARKERS.any { lower.contains(it) }
    }

    private val EMBED_ERROR_MARKERS = arrayOf(
        "mã lỗi",
        "152 - 4",
        "152-4",
        "error 150",
        "error 152",
        "error 153",
        "error 101",
        "video này không hoạt động",
        "video không khả dụng",
        "video unavailable",
        "this video is unavailable",
        "xem video trên youtube",
        "xem trên youtube",
        "watch video on youtube",
        "watch on youtube",
        "playback on other websites",
        "không phải là robot",
        "not a bot",
        "đăng nhập để xác nhận",
        "sign in to confirm"
    )
}
