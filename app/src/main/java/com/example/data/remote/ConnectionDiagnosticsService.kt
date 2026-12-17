package com.example.data.remote

import com.example.BuildConfig
import com.example.player.YouTubeUrlParser
import com.example.util.NetworkErrorMapper
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import okhttp3.Request

enum class DiagnosticEndpointId {
    DISCOVERY_SEARCH,
    SEARCH_SUGGESTIONS,
    VIDEO_METADATA_OEMBED,
    CLEAN_EMBED_PLAYER,
    MOBILE_WEB_PLAYER,
    CHANNEL_RSS_FEED,
    THUMBNAIL_CDN,
    GOOGLE_AUTH_GATEWAY
}

data class EndpointCheckResult(
    val id: DiagnosticEndpointId,
    val labelVi: String,
    val labelEn: String,
    val success: Boolean,
    val latencyMs: Long,
    val detail: String
)

data class ConnectionDiagnosticsReport(
    val checks: List<EndpointCheckResult> = emptyList(),
    val isRunning: Boolean = false,
    val completedAtMs: Long = 0L
) {
    val passedCount: Int get() = checks.count { it.success }
    val totalCount: Int get() = checks.size
    val allPassed: Boolean get() = checks.isNotEmpty() && passedCount == totalCount
}

/**
 * Executes real, zero-mock end-to-end connectivity checks against every live YouTube & Google
 * endpoint used by NonePlay, measuring actual HTTP reachability, payload parsing, and latency.
 */
class ConnectionDiagnosticsService(
    private val discovery: YouTubeDiscoveryRepository = YouTubeDiscoveryRepository(),
    private val accountApi: YouTubeAccountApiRepository = YouTubeAccountApiRepository()
) {
    private val client get() = SharedHttpClient.get()

    private val probeUserAgent =
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Mobile Safari/537.36"

    suspend fun runFullLiveProbe(languageCode: String = "vi"): ConnectionDiagnosticsReport =
        withContext(Dispatchers.IO) {
            // Run Discovery first alongside non-video-dependent probes so video probes test a live active video ID
            val (discoveryCheck, liveVideoId, liveThumbUrl) = probeDiscoverySearch(languageCode)
            val targetVideoId = liveVideoId ?: FALLBACK_OFFICIAL_VIDEO_ID
            val targetThumbUrl = liveThumbUrl ?: "https://i.ytimg.com/vi/$targetVideoId/mqdefault.jpg"

            val otherResults = coroutineScope {
                listOf(
                    async { probeSuggestions(languageCode) },
                    async { probeVideoOEmbed(targetVideoId, languageCode) },
                    async { probeCleanEmbedPlayer(targetVideoId, languageCode) },
                    async { probeMobileWebPlayer(targetVideoId, languageCode) },
                    async { probeChannelRss(languageCode) },
                    async { probeThumbnailCdn(targetThumbUrl, languageCode) },
                    async { probeGoogleAuthGateway(languageCode) }
                ).awaitAll()
            }
            ConnectionDiagnosticsReport(
                checks = listOf(discoveryCheck) + otherResults,
                isRunning = false,
                completedAtMs = System.currentTimeMillis()
            )
        }

    private suspend fun probeDiscoverySearch(lang: String): Triple<EndpointCheckResult, String?, String?> {
        val start = System.currentTimeMillis()
        val res = discovery.searchVideos(query = "lofi hip hop", limit = 4, languageCode = lang)
        val elapsed = (System.currentTimeMillis() - start).coerceAtLeast(1L)
        return res.fold(
            onSuccess = { list ->
                val first = list.firstOrNull()
                Triple(
                    EndpointCheckResult(
                        id = DiagnosticEndpointId.DISCOVERY_SEARCH,
                        labelVi = "Tìm kiếm & Khám phá YouTube",
                        labelEn = "YouTube Discovery & Search",
                        success = list.isNotEmpty(),
                        latencyMs = elapsed,
                        detail = if (list.isNotEmpty()) "${list.size} video" else "0 video"
                    ),
                    first?.id,
                    first?.thumbnailUrl?.takeIf { it.startsWith("https://") }
                )
            },
            onFailure = { err ->
                Triple(
                    EndpointCheckResult(
                        id = DiagnosticEndpointId.DISCOVERY_SEARCH,
                        labelVi = "Tìm kiếm & Khám phá YouTube",
                        labelEn = "YouTube Discovery & Search",
                        success = false,
                        latencyMs = elapsed,
                        detail = NetworkErrorMapper.toUserMessage(err, lang)
                    ),
                    null,
                    null
                )
            }
        )
    }

    private suspend fun probeSuggestions(lang: String): EndpointCheckResult {
        val start = System.currentTimeMillis()
        val suggestions = discovery.fetchSearchSuggestions("lofi", lang)
        val elapsed = (System.currentTimeMillis() - start).coerceAtLeast(1L)
        return EndpointCheckResult(
            id = DiagnosticEndpointId.SEARCH_SUGGESTIONS,
            labelVi = "Gợi ý tìm kiếm trực tiếp",
            labelEn = "Live Search Suggestions",
            success = suggestions.isNotEmpty(),
            latencyMs = elapsed,
            detail = "${suggestions.size} gợi ý"
        )
    }

    private suspend fun probeVideoOEmbed(videoId: String, lang: String): EndpointCheckResult {
        val start = System.currentTimeMillis()
        val item = discovery.fetchVideoMetadata(videoId)
        val elapsed = (System.currentTimeMillis() - start).coerceAtLeast(1L)
        val ok = item.title.isNotBlank() && !item.title.startsWith("Video YouTube (")
        return EndpointCheckResult(
            id = DiagnosticEndpointId.VIDEO_METADATA_OEMBED,
            labelVi = "Thông tin Video (oEmbed / API)",
            labelEn = "Video Metadata (oEmbed / API)",
            success = ok,
            latencyMs = elapsed,
            detail = if (ok) item.channelName else "Fallback"
        )
    }

    private fun probeCleanEmbedPlayer(videoId: String, lang: String): EndpointCheckResult {
        val url = YouTubeUrlParser.buildCleanEmbedUrl(videoId)
        return probeHttpGet(
            id = DiagnosticEndpointId.CLEAN_EMBED_PLAYER,
            labelVi = "Luồng phát Nhúng sạch",
            labelEn = "Clean Embed Stream",
            url = url,
            referer = "https://www.youtube.com/",
            lang = lang
        )
    }

    private fun probeMobileWebPlayer(videoId: String, lang: String): EndpointCheckResult {
        val url = YouTubeUrlParser.buildMobileWatchUrl(videoId)
        return probeHttpGet(
            id = DiagnosticEndpointId.MOBILE_WEB_PLAYER,
            labelVi = "Trình duyệt Web YT (m.youtube.com)",
            labelEn = "Web YT Browser (m.youtube.com)",
            url = url,
            referer = "https://m.youtube.com/",
            lang = lang
        )
    }

    private suspend fun probeChannelRss(lang: String): EndpointCheckResult {
        val start = System.currentTimeMillis()
        val res = accountApi.fetchChannelRecentVideos(SAMPLE_CHANNEL_ID)
        val elapsed = (System.currentTimeMillis() - start).coerceAtLeast(1L)
        return res.fold(
            onSuccess = { list ->
                EndpointCheckResult(
                    id = DiagnosticEndpointId.CHANNEL_RSS_FEED,
                    labelVi = "Nguồn cấp kênh đăng ký (RSS)",
                    labelEn = "Channel Subscriptions Feed (RSS)",
                    success = list.isNotEmpty(),
                    latencyMs = elapsed,
                    detail = "${list.size} video mới"
                )
            },
            onFailure = { err ->
                EndpointCheckResult(
                    id = DiagnosticEndpointId.CHANNEL_RSS_FEED,
                    labelVi = "Nguồn cấp kênh đăng ký (RSS)",
                    labelEn = "Channel Subscriptions Feed (RSS)",
                    success = false,
                    latencyMs = elapsed,
                    detail = NetworkErrorMapper.toUserMessage(err, lang)
                )
            }
        )
    }

    private fun probeThumbnailCdn(thumbUrl: String, lang: String): EndpointCheckResult {
        val start = System.currentTimeMillis()
        return runCatching {
            val req = Request.Builder()
                .url(thumbUrl)
                .head()
                .header("User-Agent", probeUserAgent)
                .build()
            client.newCall(req).execute().use { resp ->
                val elapsed = (System.currentTimeMillis() - start).coerceAtLeast(1L)
                EndpointCheckResult(
                    id = DiagnosticEndpointId.THUMBNAIL_CDN,
                    labelVi = "Máy chủ ảnh thu nhỏ (i.ytimg.com)",
                    labelEn = "Thumbnail CDN (i.ytimg.com)",
                    success = resp.isSuccessful,
                    latencyMs = elapsed,
                    detail = "HTTP ${resp.code}"
                )
            }
        }.getOrElse { err ->
            val elapsed = (System.currentTimeMillis() - start).coerceAtLeast(1L)
            EndpointCheckResult(
                id = DiagnosticEndpointId.THUMBNAIL_CDN,
                labelVi = "Máy chủ ảnh thu nhỏ (i.ytimg.com)",
                labelEn = "Thumbnail CDN (i.ytimg.com)",
                success = false,
                latencyMs = elapsed,
                detail = NetworkErrorMapper.toUserMessage(err, lang)
            )
        }
    }

    private fun probeGoogleAuthGateway(lang: String): EndpointCheckResult {
        val start = System.currentTimeMillis()
        val hasOAuthId = BuildConfig.OAUTH_CLIENT_ID.isNotBlank()
        return runCatching {
            val req = Request.Builder()
                .url("https://accounts.google.com/ServiceLogin?service=youtube")
                .head()
                .header("User-Agent", probeUserAgent)
                .build()
            client.newCall(req).execute().use { resp ->
                val elapsed = (System.currentTimeMillis() - start).coerceAtLeast(1L)
                val reachable = resp.code in 200..399
                val detail = buildString {
                    append("HTTP ${resp.code}")
                    if (hasOAuthId) append(" • OAuth OK")
                }
                EndpointCheckResult(
                    id = DiagnosticEndpointId.GOOGLE_AUTH_GATEWAY,
                    labelVi = "Cổng đăng nhập Google / YouTube",
                    labelEn = "Google / YouTube Sign-In Gateway",
                    success = reachable,
                    latencyMs = elapsed,
                    detail = detail
                )
            }
        }.getOrElse { err ->
            val elapsed = (System.currentTimeMillis() - start).coerceAtLeast(1L)
            EndpointCheckResult(
                id = DiagnosticEndpointId.GOOGLE_AUTH_GATEWAY,
                labelVi = "Cổng đăng nhập Google / YouTube",
                labelEn = "Google / YouTube Sign-In Gateway",
                success = false,
                latencyMs = elapsed,
                detail = NetworkErrorMapper.toUserMessage(err, lang)
            )
        }
    }

    private fun probeHttpGet(
        id: DiagnosticEndpointId,
        labelVi: String,
        labelEn: String,
        url: String,
        referer: String,
        lang: String
    ): EndpointCheckResult {
        val start = System.currentTimeMillis()
        return runCatching {
            val req = Request.Builder()
                .url(url)
                .get()
                .header("User-Agent", probeUserAgent)
                .header("Referer", referer)
                .header("Cookie", "CONSENT=YES+cb")
                .build()
            client.newCall(req).execute().use { resp ->
                val elapsed = (System.currentTimeMillis() - start).coerceAtLeast(1L)
                val ok = resp.code in 200..399
                EndpointCheckResult(
                    id = id,
                    labelVi = labelVi,
                    labelEn = labelEn,
                    success = ok,
                    latencyMs = elapsed,
                    detail = "HTTP ${resp.code}"
                )
            }
        }.getOrElse { err ->
            val elapsed = (System.currentTimeMillis() - start).coerceAtLeast(1L)
            EndpointCheckResult(
                id = id,
                labelVi = labelVi,
                labelEn = labelEn,
                success = false,
                latencyMs = elapsed,
                detail = NetworkErrorMapper.toUserMessage(err, lang)
            )
        }
    }

    companion object {
        // Official Google Developers YouTube Player API reference video (permanent fallback)
        const val FALLBACK_OFFICIAL_VIDEO_ID = "M7lc1UVf-VE"
        const val SAMPLE_CHANNEL_ID = "UCSJ4gkVC6NrvII8umztf0Ow"
    }
}
