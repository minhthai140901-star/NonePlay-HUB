package com.example.data.remote

import com.example.data.model.VideoItem
import com.example.player.YouTubeUrlParser
import com.example.util.NetworkErrorMapper
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.URLEncoder

class YouTubeDiscoveryRepository {

    private val client get() = SharedHttpClient.get()

    private val browserUserAgent =
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36"

    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

    /**
     * Multi-strategy resilient YouTube video discovery & search:
     * 1. Primary: YouTube web search HTML (`ytInitialData` extraction) with modern consent cookies.
     * 2. Automatic Fallback: YouTube InnerTube JSON API (`/youtubei/v1/search`) — bypasses HTML
     *    consent walls and DOM layout shifts on regional mobile carriers / VPNs.
     * 3. Transient retry on IO/socket blips + localized human-readable error mapping.
     */
    suspend fun searchVideos(
        query: String,
        limit: Int = 24,
        languageCode: String = "vi"
    ): Result<List<VideoItem>> =
        withContext(Dispatchers.IO) {
            val isEn = languageCode.equals("en", ignoreCase = true)
            val hl = if (isEn) "en" else "vi"
            val gl = if (isEn) "US" else "VN"
            val cleanQuery = query.trim()

            // Strategy 1: Official InnerTube JSON API (fast, lightweight, zero HTML parsing overhead)
            val innerTubeResult = executeWithRetry {
                searchViaInnerTubeApi(cleanQuery, limit, hl, gl)
            }
            val innerTubeVideos = innerTubeResult.getOrNull().orEmpty()
            if (innerTubeVideos.isNotEmpty()) {
                return@withContext Result.success(innerTubeVideos)
            }

            // Strategy 2: Web HTML fallback with ytInitialData parser
            val htmlResult = executeWithRetry {
                searchViaWebHtml(cleanQuery, limit, hl, gl, isEn)
            }
            val htmlVideos = htmlResult.getOrNull().orEmpty()
            if (htmlVideos.isNotEmpty()) {
                return@withContext Result.success(htmlVideos)
            }

            // If both returned empty without throwing, return empty success; otherwise map error cleanly
            val failure = htmlResult.exceptionOrNull() ?: innerTubeResult.exceptionOrNull()
            if (failure != null) {
                Result.failure(
                    IllegalStateException(
                        NetworkErrorMapper.toUserMessage(failure, languageCode),
                        failure
                    )
                )
            } else {
                Result.success(emptyList())
            }
        }

    private fun searchViaInnerTubeApi(
        query: String,
        limit: Int,
        hl: String,
        gl: String
    ): List<VideoItem> {
        val payload = JSONObject().apply {
            put("query", query)
            put(
                "context",
                JSONObject().apply {
                    put(
                        "client",
                        JSONObject().apply {
                            put("clientName", "WEB")
                            put("clientVersion", "2.20250215.01.00")
                            put("hl", hl)
                            put("gl", gl)
                            put("utcOffsetMinutes", if (gl == "VN") 420 else 0)
                        }
                    )
                }
            )
        }

        val request = Request.Builder()
            .url("https://www.youtube.com/youtubei/v1/search?prettyPrint=false")
            .post(payload.toString().toRequestBody(jsonMediaType))
            .header("User-Agent", browserUserAgent)
            .header("Accept", "application/json")
            .header("Origin", "https://www.youtube.com")
            .header("Referer", "https://www.youtube.com/")
            .header("X-YouTube-Client-Name", "1")
            .header("X-YouTube-Client-Version", "2.20250215.01.00")
            .header("Cookie", buildConsentCookie(hl, gl))
            .build()

        val body = client.newCall(request).execute().use { response ->
            if (!response.isSuccessful) {
                error("HTTP ${response.code}")
            }
            response.body?.string().orEmpty()
        }
        if (body.isBlank()) return emptyList()
        return parseSearchResults(JSONObject(body), limit)
    }

    private fun searchViaWebHtml(
        query: String,
        limit: Int,
        hl: String,
        gl: String,
        isEn: Boolean
    ): List<VideoItem> {
        val acceptLang = if (isEn) {
            "en-US,en;q=0.9,vi;q=0.7"
        } else {
            "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7"
        }
        val encoded = URLEncoder.encode(query, "UTF-8")
        val url = "https://www.youtube.com/results?search_query=$encoded&hl=$hl&gl=$gl"
        val request = Request.Builder()
            .url(url)
            .header("User-Agent", browserUserAgent)
            .header("Accept-Language", acceptLang)
            .header("Cookie", buildConsentCookie(hl, gl))
            .build()

        val html = client.newCall(request).execute().use { response ->
            if (!response.isSuccessful) {
                error("HTTP ${response.code}")
            }
            response.body?.string().orEmpty()
        }

        val jsonStr = extractYtInitialDataJson(html)
            ?: error(
                if (isEn) "Unable to parse YouTube video results"
                else "Không thể phân tích dữ liệu video từ YouTube"
            )

        return parseSearchResults(JSONObject(jsonStr), limit)
    }

    private fun buildConsentCookie(hl: String, gl: String): String {
        return "CONSENT=YES+cb; SOCS=CAESHAgBEhJnd3NfMjAyNDAxMDEtMF9SQzEaAnZpIAEaBgiA_LyaBg; PREF=hl=$hl&gl=$gl"
    }

    private suspend fun <T> executeWithRetry(
        maxAttempts: Int = 2,
        block: () -> T
    ): Result<T> {
        var lastError: Throwable? = null
        repeat(maxAttempts) { attempt ->
            try {
                return Result.success(block())
            } catch (e: Throwable) {
                lastError = e
                val retryable = e is IOException
                if (!retryable || attempt == maxAttempts - 1) {
                    return Result.failure(e)
                }
                delay(350L * (attempt + 1))
            }
        }
        return Result.failure(lastError ?: IOException("Network call failed"))
    }

    suspend fun fetchVideoMetadata(videoId: String): VideoItem =
        withContext(Dispatchers.IO) {
            val safeId = videoId.trim()
            if (!YouTubeUrlParser.isValidVideoId(safeId)) {
                return@withContext VideoItem(
                    id = "",
                    title = "YouTube",
                    channelName = "YouTube",
                    thumbnailUrl = ""
                )
            }
            val fallback = VideoItem(
                id = safeId,
                title = "Video YouTube ($safeId)",
                channelName = "YouTube",
                thumbnailUrl = "https://i.ytimg.com/vi/$safeId/mqdefault.jpg"
            )
            // Strategy 1: Official YouTube oEmbed JSON (ultra-fast, tiny payload)
            val oembedItem = executeWithRetry {
                val oembedUrl =
                    "https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=$safeId&format=json"
                val request = Request.Builder()
                    .url(oembedUrl)
                    .header("User-Agent", browserUserAgent)
                    .build()

                client.newCall(request).execute().use { response ->
                    if (!response.isSuccessful) return@executeWithRetry null
                    val body = response.body?.string().orEmpty()
                    val obj = JSONObject(body)
                    val title = obj.optString("title")
                    if (title.isBlank()) return@executeWithRetry null
                    val rawThumb = obj.optString("thumbnail_url").trim()
                    val safeThumb = if (rawThumb.startsWith("https://", ignoreCase = true)) {
                        rawThumb
                    } else {
                        "https://i.ytimg.com/vi/$safeId/mqdefault.jpg"
                    }
                    VideoItem(
                        id = safeId,
                        title = title,
                        channelName = obj.optString("author_name").ifBlank { "YouTube" },
                        thumbnailUrl = safeThumb
                    )
                }
            }.getOrNull()
            if (oembedItem != null) {
                val avatarUrl = fetchChannelAvatarForVideo(safeId)
                return@withContext if (avatarUrl.isNotBlank()) {
                    oembedItem.copy(channelAvatarUrl = avatarUrl)
                } else {
                    oembedItem
                }
            }

            // Strategy 2: InnerTube player videoDetails fallback (works even when video disables oEmbed)
            val innerTubeItem = runCatching {
                val payload = JSONObject().apply {
                    put("videoId", safeId)
                    put(
                        "context",
                        JSONObject().apply {
                            put(
                                "client",
                                JSONObject().apply {
                                    put("clientName", "WEB")
                                    put("clientVersion", "2.20250215.01.00")
                                    put("hl", "vi")
                                    put("gl", "VN")
                                }
                            )
                        }
                    )
                }
                val request = Request.Builder()
                    .url("https://www.youtube.com/youtubei/v1/player?prettyPrint=false")
                    .post(payload.toString().toRequestBody(jsonMediaType))
                    .header("User-Agent", browserUserAgent)
                    .header("Accept", "application/json")
                    .header("Origin", "https://www.youtube.com")
                    .header("Referer", "https://www.youtube.com/watch?v=$safeId")
                    .header("Cookie", buildConsentCookie("vi", "VN"))
                    .build()

                client.newCall(request).execute().use { response ->
                    if (!response.isSuccessful) return@runCatching null
                    val details = JSONObject(response.body?.string().orEmpty())
                        .optJSONObject("videoDetails") ?: return@runCatching null
                    val title = details.optString("title")
                    if (title.isBlank()) return@runCatching null
                    val author = details.optString("author").ifBlank { "YouTube" }
                    val thumb = extractBestThumbnail(details, safeId)
                    VideoItem(
                        id = safeId,
                        title = title,
                        channelName = author,
                        thumbnailUrl = thumb,
                        channelAvatarUrl = fetchChannelAvatarForVideo(safeId)
                    )
                }
            }.getOrNull()

            innerTubeItem ?: fallback
        }

    /**
     * Resolves the official YouTube channel avatar (`yt3.ggpht.com` / `yt3.googleusercontent.com`)
     * for a video via InnerTube `/youtubei/v1/next` (`videoOwnerRenderer.thumbnail.thumbnails`).
     */
    suspend fun fetchChannelAvatarForVideo(videoId: String): String =
        withContext(Dispatchers.IO) {
            val safeId = videoId.trim()
            if (!YouTubeUrlParser.isValidVideoId(safeId)) return@withContext ""
            runCatching {
                val payload = JSONObject().apply {
                    put("videoId", safeId)
                    put(
                        "context",
                        JSONObject().apply {
                            put(
                                "client",
                                JSONObject().apply {
                                    put("clientName", "WEB")
                                    put("clientVersion", "2.20250215.01.00")
                                    put("hl", "vi")
                                    put("gl", "VN")
                                }
                            )
                        }
                    )
                }
                val request = Request.Builder()
                    .url("https://www.youtube.com/youtubei/v1/next?prettyPrint=false")
                    .post(payload.toString().toRequestBody(jsonMediaType))
                    .header("User-Agent", browserUserAgent)
                    .header("Accept", "application/json")
                    .header("Origin", "https://www.youtube.com")
                    .header("Referer", "https://www.youtube.com/watch?v=$safeId")
                    .header("X-YouTube-Client-Name", "1")
                    .header("X-YouTube-Client-Version", "2.20250215.01.00")
                    .header("Cookie", buildConsentCookie("vi", "VN"))
                    .build()

                client.newCall(request).execute().use { response ->
                    if (!response.isSuccessful) return@runCatching ""
                    val body = response.body?.string().orEmpty()
                    if (body.isBlank()) return@runCatching ""
                    extractOwnerAvatarFromNextResponse(JSONObject(body))
                }
            }.getOrDefault("")
        }

    suspend fun fetchSearchSuggestions(query: String, languageCode: String = "vi"): List<String> =
        withContext(Dispatchers.IO) {
            val trimmed = query.trim()
            if (trimmed.length < 2) return@withContext emptyList()
            runCatching {
                val hl = if (languageCode.equals("en", ignoreCase = true)) "en" else "vi"
                val encoded = URLEncoder.encode(trimmed, "UTF-8")
                val url =
                    "https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&hl=$hl&q=$encoded"
                val request = Request.Builder()
                    .url(url)
                    .header("User-Agent", browserUserAgent)
                    .build()

                client.newCall(request).execute().use { response ->
                    if (!response.isSuccessful) return@runCatching emptyList()
                    val body = response.body?.string().orEmpty()
                    val root = JSONArray(body)
                    val suggestions = root.optJSONArray(1) ?: return@runCatching emptyList()
                    buildList {
                        for (i in 0 until minOf(suggestions.length(), 8)) {
                            val item = suggestions.optString(i).trim()
                            if (item.isNotEmpty()) add(item)
                        }
                    }
                }
            }.getOrDefault(emptyList())
        }

    internal fun extractYtInitialDataJson(html: String): String? {
        val markers = listOf(
            "var ytInitialData = ",
            "window[\"ytInitialData\"] = ",
            "ytInitialData = "
        )
        var startIdx = -1
        for (marker in markers) {
            val idx = html.indexOf(marker)
            if (idx != -1) {
                startIdx = idx + marker.length
                break
            }
        }
        if (startIdx == -1) return null

        val braceStart = html.indexOf('{', startIdx)
        if (braceStart == -1) return null

        var depth = 0
        var inString = false
        var escaped = false
        for (i in braceStart until html.length) {
            val ch = html[i]
            if (escaped) {
                escaped = false
                continue
            }
            if (ch == '\\' && inString) {
                escaped = true
                continue
            }
            if (ch == '"') {
                inString = !inString
                continue
            }
            if (!inString) {
                if (ch == '{') {
                    depth++
                } else if (ch == '}') {
                    depth--
                    if (depth == 0) {
                        return html.substring(braceStart, i + 1)
                    }
                }
            }
        }
        return null
    }

    internal fun parseSearchResults(root: JSONObject, limit: Int): List<VideoItem> {
        val results = mutableListOf<VideoItem>()
        val seenIds = mutableSetOf<String>()

        val contentsObj = root.optJSONObject("contents") ?: return emptyList()
        val sectionContents = contentsObj
            .optJSONObject("twoColumnSearchResultsRenderer")
            ?.optJSONObject("primaryContents")
            ?.optJSONObject("sectionListRenderer")
            ?.optJSONArray("contents")
            ?: contentsObj
                .optJSONObject("sectionListRenderer")
                ?.optJSONArray("contents")
            ?: return emptyList()

        for (i in 0 until sectionContents.length()) {
            val itemSection = sectionContents.optJSONObject(i)
                ?.optJSONObject("itemSectionRenderer")
                ?.optJSONArray("contents")
                ?: continue

            for (j in 0 until itemSection.length()) {
                if (results.size >= limit) return results
                val entry = itemSection.optJSONObject(j) ?: continue

                // Explicitly skip sponsored / ad renderers; accept standard organic video renderers
                val videoObj = entry.optJSONObject("videoRenderer")
                    ?: entry.optJSONObject("videoWithContextRenderer")
                    ?: entry.optJSONObject("compactVideoRenderer")
                    ?: continue
                val videoId = videoObj.optString("videoId")
                if (!YouTubeUrlParser.isValidVideoId(videoId) || !seenIds.add(videoId)) continue

                val title = readTextObject(videoObj.optJSONObject("title"))
                    .ifBlank { readTextObject(videoObj.optJSONObject("headline")) }
                if (title.isBlank()) continue

                val channel = readTextObject(videoObj.optJSONObject("ownerText"))
                    .ifBlank { readTextObject(videoObj.optJSONObject("longBylineText")) }
                    .ifBlank { readTextObject(videoObj.optJSONObject("shortBylineText")) }
                    .ifBlank { "YouTube" }

                val duration = readTextObject(videoObj.optJSONObject("lengthText"))
                val views = readTextObject(videoObj.optJSONObject("shortViewCountText"))
                    .ifBlank { readTextObject(videoObj.optJSONObject("viewCountText")) }
                val published = readTextObject(videoObj.optJSONObject("publishedTimeText"))

                val thumbnailUrl = extractBestThumbnail(videoObj, videoId)
                val channelAvatarUrl = extractChannelAvatar(videoObj)

                results.add(
                    VideoItem(
                        id = videoId,
                        title = title,
                        channelName = channel,
                        duration = duration,
                        viewsText = views,
                        publishedText = published,
                        thumbnailUrl = thumbnailUrl,
                        channelAvatarUrl = channelAvatarUrl
                    )
                )
            }
        }

        return results
    }

    private fun readTextObject(obj: JSONObject?): String {
        if (obj == null) return ""
        val simple = obj.optString("simpleText")
        if (simple.isNotBlank()) return simple
        val runs = obj.optJSONArray("runs") ?: return ""
        return buildString {
            for (i in 0 until runs.length()) {
                append(runs.optJSONObject(i)?.optString("text").orEmpty())
            }
        }.trim()
    }

    private fun extractBestThumbnail(videoObj: JSONObject, videoId: String): String {
        val thumbs = videoObj.optJSONObject("thumbnail")?.optJSONArray("thumbnails")
        if (thumbs != null && thumbs.length() > 0) {
            // Prefer true 16:9 thumbnails (e.g. hq720 / mqdefault) with width 320..800 to avoid 4:3 letterbox bars
            var best16x9Url = ""
            var best16x9Width = 0
            var fallbackUrl = ""
            for (i in 0 until thumbs.length()) {
                val obj = thumbs.optJSONObject(i) ?: continue
                val url = obj.optString("url")
                if (!url.startsWith("https://")) continue
                val width = obj.optInt("width", 0)
                val height = obj.optInt("height", 0)
                val is16x9 = width > 0 && height > 0 && (width.toFloat() / height.toFloat()) >= 1.55f
                if (is16x9 && width in 320..800 && width >= best16x9Width) {
                    best16x9Url = url
                    best16x9Width = width
                } else if (is16x9 && best16x9Url.isEmpty()) {
                    best16x9Url = url
                    best16x9Width = width
                } else if (fallbackUrl.isEmpty()) {
                    fallbackUrl = url
                }
            }
            if (best16x9Url.isNotEmpty()) return best16x9Url
            if (fallbackUrl.isNotEmpty()) return fallbackUrl
        }
        return "https://i.ytimg.com/vi/$videoId/mqdefault.jpg"
    }

    private fun extractChannelAvatar(videoObj: JSONObject): String {
        val fromLinkRenderer = videoObj
            .optJSONObject("channelThumbnailSupportedRenderers")
            ?.optJSONObject("channelThumbnailWithLinkRenderer")
            ?.optJSONObject("thumbnail")
            ?.optJSONArray("thumbnails")
        pickBestAvatarUrl(fromLinkRenderer)?.let { return it }

        val directThumbs = videoObj
            .optJSONObject("channelThumbnail")
            ?.optJSONArray("thumbnails")
            ?: videoObj.optJSONObject("channelThumbnail")
                ?.optJSONObject("channelThumbnailWithLinkRenderer")
                ?.optJSONObject("thumbnail")
                ?.optJSONArray("thumbnails")
        pickBestAvatarUrl(directThumbs)?.let { return it }

        val decoratedSources = videoObj
            .optJSONObject("avatar")
            ?.optJSONObject("decoratedAvatarViewModel")
            ?.optJSONObject("avatar")
            ?.optJSONObject("avatarViewModel")
            ?.optJSONObject("image")
            ?.optJSONArray("sources")
        pickBestAvatarUrl(decoratedSources)?.let { return it }

        return ""
    }

    private fun extractOwnerAvatarFromNextResponse(root: JSONObject): String {
        val contents = root
            .optJSONObject("contents")
            ?.optJSONObject("twoColumnWatchNextResults")
            ?.optJSONObject("results")
            ?.optJSONObject("results")
            ?.optJSONArray("contents")
            ?: return ""

        for (i in 0 until contents.length()) {
            val ownerRenderer = contents.optJSONObject(i)
                ?.optJSONObject("videoSecondaryInfoRenderer")
                ?.optJSONObject("owner")
                ?.optJSONObject("videoOwnerRenderer")
                ?: continue
            val thumbs = ownerRenderer.optJSONObject("thumbnail")?.optJSONArray("thumbnails")
            pickBestAvatarUrl(thumbs)?.let { return it }
        }
        return ""
    }

    private fun pickBestAvatarUrl(array: JSONArray?): String? {
        if (array == null || array.length() == 0) return null
        for (i in array.length() - 1 downTo 0) {
            val raw = array.optJSONObject(i)?.optString("url")?.trim().orEmpty()
            val normalized = when {
                raw.startsWith("https://", ignoreCase = true) -> raw
                raw.startsWith("//") -> "https:$raw"
                else -> ""
            }
            if (normalized.isNotBlank()) return normalized
        }
        return null
    }
}
