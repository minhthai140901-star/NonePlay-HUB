package com.example.data.remote

import android.net.Uri
import android.util.Xml
import com.example.auth.GoogleYouTubeAuthManager.WebYouTubeSessionCredentials
import com.example.data.model.SubscribedChannel
import com.example.data.model.VideoItem
import com.example.data.model.YouTubePlaylist
import com.example.data.model.YouTubeUserProfile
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
import org.xmlpull.v1.XmlPullParser
import java.io.IOException
import java.io.StringReader

class YouTubeTokenExpiredException(message: String) : IllegalStateException(message)

class YouTubeAccountApiRepository {

    private val client get() = SharedHttpClient.get()

    private val browserUserAgent =
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Mobile Safari/537.36"

    private val desktopWebUserAgent =
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36"

    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

    suspend fun fetchGoogleUserInfo(
        accessToken: String,
        fallbackProfile: YouTubeUserProfile
    ): Result<YouTubeUserProfile> = withContext(Dispatchers.IO) {
        runCatching {
            val url = "https://www.googleapis.com/oauth2/v3/userinfo"
            val json = executeAuthorizedGet(url, accessToken)
            val name = json.optString("name").trim()
            val email = json.optString("email").trim()
            val picture = sanitizeHttpsUrl(json.optString("picture"))
            fallbackProfile.copy(
                displayName = name.ifBlank { email.substringBefore("@").ifBlank { fallbackProfile.displayName } },
                email = email.ifBlank { fallbackProfile.email },
                avatarUrl = picture.ifBlank { fallbackProfile.avatarUrl },
                channelTitle = fallbackProfile.channelTitle.ifBlank { name }
            )
        }
    }

    suspend fun fetchMyChannel(
        accessToken: String,
        fallbackProfile: YouTubeUserProfile
    ): Result<YouTubeUserProfile> = withContext(Dispatchers.IO) {
        runCatching {
            val url = "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true"
            val json = executeAuthorizedGet(url, accessToken)
            val items = json.optJSONArray("items")
            val first = items?.optJSONObject(0) ?: return@runCatching fallbackProfile
            val snippet = first.optJSONObject("snippet")
            val stats = first.optJSONObject("statistics")
            val title = snippet?.optString("title").orEmpty()
            val avatar = sanitizeHttpsUrl(
                snippet?.optJSONObject("thumbnails")
                    ?.optJSONObject("medium")?.optString("url")
                    ?.ifBlank { snippet.optJSONObject("thumbnails")?.optJSONObject("default")?.optString("url") }
            )
            val subCount = stats?.optString("subscriberCount")?.toLongOrNull()

            fallbackProfile.copy(
                displayName = fallbackProfile.displayName.ifBlank { title },
                avatarUrl = avatar.ifBlank { fallbackProfile.avatarUrl },
                channelId = first.optString("id"),
                channelTitle = title.ifBlank { fallbackProfile.displayName },
                subscriberCountText = if (subCount != null) formatCompactCount(subCount) + " người đăng ký" else ""
            )
        }
    }

    suspend fun fetchSubscriptions(accessToken: String): Result<List<SubscribedChannel>> =
        withContext(Dispatchers.IO) {
            runCatching {
                val url =
                    "https://www.googleapis.com/youtube/v3/subscriptions?part=snippet&mine=true&maxResults=30&order=alphabetical"
                val json = executeAuthorizedGet(url, accessToken)
                val items = json.optJSONArray("items") ?: return@runCatching emptyList()
                buildList {
                    for (i in 0 until items.length()) {
                        val snippet = items.optJSONObject(i)?.optJSONObject("snippet") ?: continue
                        val channelId = snippet.optJSONObject("resourceId")?.optString("channelId").orEmpty()
                        val title = snippet.optString("title").orEmpty()
                        if (channelId.isBlank() || title.isBlank()) continue
                        val thumb = sanitizeHttpsUrl(
                            snippet.optJSONObject("thumbnails")
                                ?.optJSONObject("medium")?.optString("url")
                                ?: snippet.optJSONObject("thumbnails")?.optJSONObject("default")?.optString("url")
                        )
                        add(
                            SubscribedChannel(
                                channelId = channelId,
                                title = title,
                                thumbnailUrl = thumb
                            )
                        )
                    }
                }
            }
        }

    suspend fun fetchLikedVideos(accessToken: String): Result<List<VideoItem>> =
        withContext(Dispatchers.IO) {
            runCatching {
                val url =
                    "https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics&myRating=like&maxResults=25"
                val json = executeAuthorizedGet(url, accessToken)
                val items = json.optJSONArray("items") ?: return@runCatching emptyList()
                buildList {
                    for (i in 0 until items.length()) {
                        val obj = items.optJSONObject(i) ?: continue
                        val videoId = obj.optString("id")
                        if (!YouTubeUrlParser.isValidVideoId(videoId)) continue
                        val snippet = obj.optJSONObject("snippet") ?: continue
                        val contentDetails = obj.optJSONObject("contentDetails")
                        val stats = obj.optJSONObject("statistics")
                        val views = stats?.optString("viewCount")?.toLongOrNull()
                        val thumb = extractApiThumbnail(snippet, videoId)
                        add(
                            VideoItem(
                                id = videoId,
                                title = snippet.optString("title"),
                                channelName = snippet.optString("channelTitle").ifBlank { "YouTube" },
                                duration = parseIsoDuration(contentDetails?.optString("duration").orEmpty()),
                                viewsText = if (views != null) "${formatCompactCount(views)} lượt xem" else "",
                                publishedText = snippet.optString("publishedAt").take(10),
                                thumbnailUrl = thumb
                            )
                        )
                    }
                }
            }
        }

    suspend fun fetchMyPlaylists(accessToken: String): Result<List<YouTubePlaylist>> =
        withContext(Dispatchers.IO) {
            runCatching {
                val url =
                    "https://www.googleapis.com/youtube/v3/playlists?part=snippet,contentDetails&mine=true&maxResults=20"
                val json = executeAuthorizedGet(url, accessToken)
                val items = json.optJSONArray("items") ?: return@runCatching emptyList()
                buildList {
                    for (i in 0 until items.length()) {
                        val obj = items.optJSONObject(i) ?: continue
                        val playlistId = obj.optString("id")
                        val snippet = obj.optJSONObject("snippet") ?: continue
                        val title = snippet.optString("title")
                        if (playlistId.isBlank() || title.isBlank()) continue
                        val count = obj.optJSONObject("contentDetails")?.optInt("itemCount", 0) ?: 0
                        val thumb = sanitizeHttpsUrl(
                            snippet.optJSONObject("thumbnails")
                                ?.optJSONObject("high")?.optString("url")
                                ?: snippet.optJSONObject("thumbnails")?.optJSONObject("medium")?.optString("url")
                        )
                        add(
                            YouTubePlaylist(
                                playlistId = playlistId,
                                title = title,
                                thumbnailUrl = thumb,
                                itemCount = count
                            )
                        )
                    }
                }
            }
        }

    suspend fun fetchPlaylistVideos(
        accessToken: String,
        playlistId: String
    ): Result<List<VideoItem>> = withContext(Dispatchers.IO) {
        runCatching {
            val encodedId = Uri.encode(playlistId)
            val url =
                "https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=$encodedId&maxResults=25"
            val json = executeAuthorizedGet(url, accessToken)
            val items = json.optJSONArray("items") ?: return@runCatching emptyList()
            buildList {
                for (i in 0 until items.length()) {
                    val obj = items.optJSONObject(i) ?: continue
                    val snippet = obj.optJSONObject("snippet") ?: continue
                    val videoId = obj.optJSONObject("contentDetails")?.optString("videoId")
                        ?.ifBlank { snippet.optJSONObject("resourceId")?.optString("videoId").orEmpty() }
                        .orEmpty()
                    val title = snippet.optString("title")
                    if (!YouTubeUrlParser.isValidVideoId(videoId) || title == "Deleted video" || title == "Private video") continue
                    val channel = snippet.optString("videoOwnerChannelTitle")
                        .ifBlank { snippet.optString("channelTitle") }
                        .ifBlank { "YouTube" }
                    add(
                        VideoItem(
                            id = videoId,
                            title = title,
                            channelName = channel,
                            publishedText = snippet.optString("publishedAt").take(10),
                            thumbnailUrl = extractApiThumbnail(snippet, videoId)
                        )
                    )
                }
            }
        }
    }

    /**
     * Fetches the latest uploads for a subscribed channel via YouTube's official Atom RSS feed
     * (zero API quota cost, fast, and reliable) with transient IO retry.
     */
    suspend fun fetchChannelRecentVideos(channelId: String): Result<List<VideoItem>> =
        withContext(Dispatchers.IO) {
            var lastErr: Throwable? = null
            repeat(3) { attempt ->
                try {
                    val rawChannelId = channelId.trim()
                    // Last attempt: same uploads through the channel's own playlist feed (UC… -> UU…)
                    val feedQuery = if (attempt == 2 && rawChannelId.startsWith("UC")) {
                        "playlist_id=UU" + java.net.URLEncoder.encode(rawChannelId.drop(2), "UTF-8")
                    } else {
                        "channel_id=" + java.net.URLEncoder.encode(rawChannelId, "UTF-8")
                    }
                    val url = "https://www.youtube.com/feeds/videos.xml?$feedQuery"
                    val request = Request.Builder()
                        .url(url)
                        .header("User-Agent", browserUserAgent)
                        .header("Accept", "application/atom+xml,application/xml;q=0.9,*/*;q=0.8")
                        .build()
                    val xmlBody = client.newCall(request).execute().use { response ->
                        if (response.code >= 500) throw IOException("HTTP ${response.code}")
                        if (!response.isSuccessful) error("HTTP ${response.code}")
                        response.body?.string().orEmpty()
                    }
                    return@withContext Result.success(parseChannelAtomFeed(xmlBody))
                } catch (e: Throwable) {
                    lastErr = e
                    if (e !is IOException || attempt == 2) {
                        return@withContext Result.failure(
                            IllegalStateException(NetworkErrorMapper.toUserMessage(e), e)
                        )
                    }
                    delay(400L * (attempt + 1))
                }
            }
            Result.failure(lastErr ?: IOException("Channel RSS fetch failed"))
        }

    // --- Authenticated Web-Session InnerTube Endpoints (Cookie + SAPISIDHASH) ---

    suspend fun fetchWebSessionProfile(
        credentials: WebYouTubeSessionCredentials,
        languageCode: String = "vi"
    ): Result<YouTubeUserProfile?> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject().apply {
                put("context", buildWebInnerTubeContext(languageCode))
            }
            val json = executeWebSessionPost(
                url = "https://www.youtube.com/youtubei/v1/account/account_menu?prettyPrint=false",
                payload = payload,
                credentials = credentials
            )
            parseWebSessionProfile(json)
        }
    }

    suspend fun fetchWebSessionSubscriptions(
        credentials: WebYouTubeSessionCredentials,
        languageCode: String = "vi"
    ): Result<List<SubscribedChannel>> = withContext(Dispatchers.IO) {
        runCatching {
            val browsePayload = JSONObject().apply {
                put("context", buildWebInnerTubeContext(languageCode))
                put("browseId", "FEchannels")
            }
            val browseJson = executeWebSessionPost(
                url = "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false",
                payload = browsePayload,
                credentials = credentials
            )
            val fromChannels = parseWebSessionSubscribedChannels(browseJson)
            if (fromChannels.isNotEmpty()) return@runCatching fromChannels

            // Fallback to guide sidebar subscriptions section
            val guidePayload = JSONObject().apply {
                put("context", buildWebInnerTubeContext(languageCode))
            }
            val guideJson = executeWebSessionPost(
                url = "https://www.youtube.com/youtubei/v1/guide?prettyPrint=false",
                payload = guidePayload,
                credentials = credentials
            )
            parseWebSessionSubscribedChannels(guideJson)
        }
    }

    suspend fun fetchWebSessionSubscriptionsFeed(
        credentials: WebYouTubeSessionCredentials,
        languageCode: String = "vi"
    ): Result<List<VideoItem>> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject().apply {
                put("context", buildWebInnerTubeContext(languageCode))
                put("browseId", "FEsubscriptions")
            }
            val json = executeWebSessionPost(
                url = "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false",
                payload = payload,
                credentials = credentials
            )
            parseWebSessionVideos(json).take(35)
        }
    }

    suspend fun fetchWebSessionLikedVideos(
        credentials: WebYouTubeSessionCredentials,
        languageCode: String = "vi"
    ): Result<List<VideoItem>> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject().apply {
                put("context", buildWebInnerTubeContext(languageCode))
                put("browseId", "VLLL")
            }
            val json = executeWebSessionPost(
                url = "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false",
                payload = payload,
                credentials = credentials
            )
            parseWebSessionVideos(json).take(30)
        }
    }

    suspend fun fetchWebSessionPlaylists(
        credentials: WebYouTubeSessionCredentials,
        languageCode: String = "vi"
    ): Result<List<YouTubePlaylist>> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject().apply {
                put("context", buildWebInnerTubeContext(languageCode))
                put("browseId", "FEplaylist_aggregation")
            }
            val json = executeWebSessionPost(
                url = "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false",
                payload = payload,
                credentials = credentials
            )
            val playlists = parseWebSessionPlaylists(json)
            if (playlists.isNotEmpty()) return@runCatching playlists

            // Fallback to FElibrary which embeds user's playlists shelf
            val libPayload = JSONObject().apply {
                put("context", buildWebInnerTubeContext(languageCode))
                put("browseId", "FElibrary")
            }
            val libJson = executeWebSessionPost(
                url = "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false",
                payload = libPayload,
                credentials = credentials
            )
            parseWebSessionPlaylists(libJson)
        }
    }

    suspend fun fetchWebSessionPlaylistVideos(
        credentials: WebYouTubeSessionCredentials,
        playlistId: String,
        languageCode: String = "vi"
    ): Result<List<VideoItem>> = withContext(Dispatchers.IO) {
        runCatching {
            val cleanId = playlistId.trim()
            val browseId = if (cleanId.startsWith("VL")) cleanId else "VL$cleanId"
            val payload = JSONObject().apply {
                put("context", buildWebInnerTubeContext(languageCode))
                put("browseId", browseId)
            }
            val json = executeWebSessionPost(
                url = "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false",
                payload = payload,
                credentials = credentials
            )
            parseWebSessionVideos(json).take(35)
        }
    }

    internal fun isAuthorizedWebYouTubeEndpoint(url: String): Boolean {
        val uri = runCatching { java.net.URI(url) }.getOrNull() ?: return false
        return uri.scheme.equals("https", ignoreCase = true) &&
            uri.userInfo == null &&
            uri.host.equals("www.youtube.com", ignoreCase = true) &&
            uri.rawPath.orEmpty().startsWith("/youtubei/v1/")
    }

    private fun buildWebInnerTubeContext(languageCode: String): JSONObject {
        val isEn = languageCode.equals("en", ignoreCase = true)
        return JSONObject().apply {
            put(
                "client",
                JSONObject().apply {
                    put("clientName", "WEB")
                    put("clientVersion", WEB_CLIENT_VERSION)
                    put("hl", if (isEn) "en" else "vi")
                    put("gl", if (isEn) "US" else "VN")
                }
            )
        }
    }

    private fun executeWebSessionPost(
        url: String,
        payload: JSONObject,
        credentials: WebYouTubeSessionCredentials
    ): JSONObject {
        // Security: never attach session cookies or SAPISIDHASH to any host other than official YouTube InnerTube
        require(isAuthorizedWebYouTubeEndpoint(url)) { "Untrusted endpoint for YouTube web session" }
        val builder = Request.Builder()
            .url(url)
            .post(payload.toString().toRequestBody(jsonMediaType))
            .header("User-Agent", desktopWebUserAgent)
            .header("Accept", "application/json")
            .header("Origin", "https://www.youtube.com")
            .header("Referer", "https://www.youtube.com/")
            .header("X-Origin", "https://www.youtube.com")
            .header("X-Goog-AuthUser", "0")
            .header("X-YouTube-Client-Name", "1")
            .header("X-YouTube-Client-Version", WEB_CLIENT_VERSION)
            .header("Cookie", credentials.cookieHeader)

        if (credentials.authorizationHeader.isNotBlank()) {
            builder.header("Authorization", credentials.authorizationHeader)
        }

        return try {
            client.newCall(builder.build()).execute().use { response ->
                val body = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    if (response.code == 401 || response.code == 403) {
                        throw YouTubeTokenExpiredException(
                            "Phiên đăng nhập YouTube đã hết hạn. Vui lòng đăng nhập lại."
                        )
                    }
                    error("HTTP ${response.code}")
                }
                JSONObject(body)
            }
        } catch (e: YouTubeTokenExpiredException) {
            throw e
        } catch (e: IOException) {
            throw IllegalStateException(NetworkErrorMapper.toUserMessage(e), e)
        }
    }

    internal fun parseWebSessionProfile(root: JSONObject): YouTubeUserProfile? {
        var found: YouTubeUserProfile? = null
        walkJsonObjects(root) { obj ->
            if (found != null) return@walkJsonObjects
            val header = obj.optJSONObject("activeAccountHeaderRenderer")
            if (header != null) {
                val name = extractText(header.optJSONObject("accountName"))
                val email = extractText(header.optJSONObject("email"))
                val handle = extractText(header.optJSONObject("channelHandle"))
                val avatar = extractBestThumbnailUrl(header.optJSONObject("accountPhoto"))
                if (name.isNotBlank() || email.isNotBlank() || handle.isNotBlank()) {
                    found = YouTubeUserProfile(
                        displayName = name.ifBlank { handle.ifBlank { email.substringBefore("@") } },
                        email = email.ifBlank { handle },
                        avatarUrl = avatar,
                        channelTitle = name.ifBlank { handle }
                    )
                    return@walkJsonObjects
                }
            }
            val googleHeader = obj.optJSONObject("googleAccountHeaderRenderer")
            if (googleHeader != null) {
                val name = extractText(googleHeader.optJSONObject("name"))
                val email = extractText(googleHeader.optJSONObject("email"))
                if (name.isNotBlank() || email.isNotBlank()) {
                    found = YouTubeUserProfile(
                        displayName = name.ifBlank { email.substringBefore("@") },
                        email = email,
                        channelTitle = name
                    )
                }
            }
        }
        return found
    }

    internal fun parseWebSessionSubscribedChannels(root: JSONObject): List<SubscribedChannel> {
        val channels = LinkedHashMap<String, SubscribedChannel>()
        walkJsonObjects(root) { obj ->
            val channelObj = obj.optJSONObject("channelRenderer")
                ?: obj.optJSONObject("gridChannelRenderer")
                ?: obj.optJSONObject("compactChannelRenderer")
            if (channelObj != null) {
                val channelId = channelObj.optString("channelId").trim()
                val title = extractText(channelObj.optJSONObject("title"))
                val thumb = extractBestThumbnailUrl(channelObj.optJSONObject("thumbnail"))
                if (channelId.startsWith("UC") && title.isNotBlank() && !channels.containsKey(channelId)) {
                    channels[channelId] = SubscribedChannel(
                        channelId = channelId,
                        title = title,
                        thumbnailUrl = thumb
                    )
                }
            }

            val guideEntry = obj.optJSONObject("guideEntryRenderer")
            if (guideEntry != null) {
                val browseId = guideEntry
                    .optJSONObject("navigationEndpoint")
                    ?.optJSONObject("browseEndpoint")
                    ?.optString("browseId")
                    ?.trim()
                    .orEmpty()
                val title = extractText(guideEntry.optJSONObject("formattedTitle"))
                val thumb = extractBestThumbnailUrl(guideEntry.optJSONObject("thumbnail"))
                if (browseId.startsWith("UC") && title.isNotBlank() && !channels.containsKey(browseId)) {
                    channels[browseId] = SubscribedChannel(
                        channelId = browseId,
                        title = title,
                        thumbnailUrl = thumb
                    )
                }
            }
        }
        return channels.values.toList()
    }

    internal fun parseWebSessionVideos(root: JSONObject): List<VideoItem> {
        val videos = LinkedHashMap<String, VideoItem>()
        walkJsonObjects(root) { obj ->
            val renderer = obj.optJSONObject("videoRenderer")
                ?: obj.optJSONObject("gridVideoRenderer")
                ?: obj.optJSONObject("playlistVideoRenderer")
                ?: obj.optJSONObject("compactVideoRenderer")
            if (renderer != null) {
                val videoId = renderer.optString("videoId").trim()
                val title = extractText(renderer.optJSONObject("title"))
                if (YouTubeUrlParser.isValidVideoId(videoId) && title.isNotBlank() && !videos.containsKey(videoId)) {
                    val channel = extractText(renderer.optJSONObject("ownerText"))
                        .ifBlank { extractText(renderer.optJSONObject("shortBylineText")) }
                        .ifBlank { extractText(renderer.optJSONObject("longBylineText")) }
                        .ifBlank { "YouTube" }
                    val duration = extractText(renderer.optJSONObject("lengthText"))
                    val views = extractText(renderer.optJSONObject("shortViewCountText"))
                        .ifBlank { extractText(renderer.optJSONObject("viewCountText")) }
                    val published = extractText(renderer.optJSONObject("publishedTimeText"))
                    val thumb = extractBestThumbnailUrl(renderer.optJSONObject("thumbnail"))
                        .ifBlank { "https://i.ytimg.com/vi/$videoId/mqdefault.jpg" }
                    val channelAvatar = extractBestThumbnailUrl(
                        renderer.optJSONObject("channelThumbnailSupportedRenderers")
                            ?.optJSONObject("channelThumbnailWithLinkRenderer")
                            ?.optJSONObject("thumbnail")
                            ?: renderer.optJSONObject("channelThumbnail")
                    )
                    videos[videoId] = VideoItem(
                        id = videoId,
                        title = title,
                        channelName = channel,
                        duration = duration,
                        viewsText = views,
                        publishedText = published,
                        thumbnailUrl = thumb,
                        channelAvatarUrl = channelAvatar
                    )
                }
            }

            // Modern YouTube lockupViewModel for video cards
            val lockup = obj.optJSONObject("lockupViewModel")
            if (lockup != null && lockup.optString("contentType") == "LOCKUP_CONTENT_TYPE_VIDEO") {
                val videoId = lockup.optString("contentId").trim()
                if (YouTubeUrlParser.isValidVideoId(videoId) && !videos.containsKey(videoId)) {
                    val meta = lockup.optJSONObject("metadata")?.optJSONObject("lockupMetadataViewModel")
                    val title = meta?.optJSONObject("title")?.optString("content").orEmpty().trim()
                    if (title.isNotBlank()) {
                        val rows = meta?.optJSONObject("metadata")
                            ?.optJSONObject("contentMetadataViewModel")
                            ?.optJSONArray("metadataRows")
                        val row0 = rows?.optJSONObject(0)?.optJSONArray("metadataParts")
                            ?.optJSONObject(0)?.optJSONObject("text")?.optString("content").orEmpty()
                        val row1Parts = rows?.optJSONObject(1)?.optJSONArray("metadataParts")
                        val views = row1Parts?.optJSONObject(0)?.optJSONObject("text")?.optString("content").orEmpty()
                        val published = row1Parts?.optJSONObject(1)?.optJSONObject("text")?.optString("content").orEmpty()
                        val thumb = extractLockupThumbnailUrl(lockup)
                            .ifBlank { "https://i.ytimg.com/vi/$videoId/mqdefault.jpg" }
                        val avatarSources = meta?.optJSONObject("image")
                            ?.optJSONObject("decoratedAvatarViewModel")
                            ?.optJSONObject("avatar")
                            ?.optJSONObject("avatarViewModel")
                            ?.optJSONObject("image")
                            ?.optJSONArray("sources")
                        var lockupAvatar = ""
                        if (avatarSources != null) {
                            for (idx in avatarSources.length() - 1 downTo 0) {
                                val u = sanitizeHttpsUrl(avatarSources.optJSONObject(idx)?.optString("url"))
                                if (u.isNotBlank()) {
                                    lockupAvatar = u
                                    break
                                }
                            }
                        }
                        videos[videoId] = VideoItem(
                            id = videoId,
                            title = title,
                            channelName = row0.ifBlank { "YouTube" },
                            viewsText = views,
                            publishedText = published,
                            thumbnailUrl = thumb,
                            channelAvatarUrl = lockupAvatar
                        )
                    }
                }
            }
        }
        return videos.values.toList()
    }

    internal fun parseWebSessionPlaylists(root: JSONObject): List<YouTubePlaylist> {
        val playlists = LinkedHashMap<String, YouTubePlaylist>()
        walkJsonObjects(root) { obj ->
            val renderer = obj.optJSONObject("playlistRenderer")
                ?: obj.optJSONObject("gridPlaylistRenderer")
                ?: obj.optJSONObject("compactPlaylistRenderer")
            if (renderer != null) {
                val playlistId = renderer.optString("playlistId").trim()
                val title = extractText(renderer.optJSONObject("title"))
                if (playlistId.isNotBlank() && title.isNotBlank() && !playlists.containsKey(playlistId)) {
                    val countText = renderer.optString("videoCount").ifBlank {
                        extractText(renderer.optJSONObject("videoCountText"))
                    }
                    val count = Regex("\\d+").find(countText)?.value?.toIntOrNull() ?: 0
                    val thumb = extractBestThumbnailUrl(renderer.optJSONObject("thumbnail"))
                        .ifBlank {
                            val thumbsArr = renderer.optJSONArray("thumbnails")
                            extractBestThumbnailUrl(thumbsArr?.optJSONObject(0))
                        }
                    playlists[playlistId] = YouTubePlaylist(
                        playlistId = playlistId,
                        title = title,
                        thumbnailUrl = thumb,
                        itemCount = count
                    )
                }
            }

            // Modern YouTube lockupViewModel for playlists
            val lockup = obj.optJSONObject("lockupViewModel")
            if (lockup != null && lockup.optString("contentType") == "LOCKUP_CONTENT_TYPE_PLAYLIST") {
                val playlistId = lockup.optString("contentId").trim()
                val meta = lockup.optJSONObject("metadata")?.optJSONObject("lockupMetadataViewModel")
                val title = meta?.optJSONObject("title")?.optString("content").orEmpty().trim()
                if (playlistId.isNotBlank() && title.isNotBlank() && !playlists.containsKey(playlistId)) {
                    val thumb = extractLockupThumbnailUrl(lockup)
                    val count = extractLockupPlaylistCount(lockup)
                    playlists[playlistId] = YouTubePlaylist(
                        playlistId = playlistId,
                        title = title,
                        thumbnailUrl = thumb,
                        itemCount = count
                    )
                }
            }
        }
        return playlists.values.toList()
    }

    private fun extractLockupThumbnailUrl(lockup: JSONObject): String {
        val contentImage = lockup.optJSONObject("contentImage") ?: return ""
        val sources = contentImage
            .optJSONObject("collectionThumbnailViewModel")
            ?.optJSONObject("primaryThumbnail")
            ?.optJSONObject("thumbnailViewModel")
            ?.optJSONObject("image")
            ?.optJSONArray("sources")
            ?: contentImage
                .optJSONObject("thumbnailViewModel")
                ?.optJSONObject("image")
                ?.optJSONArray("sources")
            ?: return ""
        for (i in sources.length() - 1 downTo 0) {
            val url = sanitizeHttpsUrl(sources.optJSONObject(i)?.optString("url"))
            if (url.isNotBlank()) return url
        }
        return ""
    }

    private fun extractLockupPlaylistCount(lockup: JSONObject): Int {
        var found = 0
        walkJsonObjects(lockup) { obj ->
            if (found > 0) return@walkJsonObjects
            val badgeText = obj.optJSONObject("thumbnailBadgeViewModel")?.optString("text").orEmpty()
            val num = Regex("\\d+").find(badgeText)?.value?.toIntOrNull()
            if (num != null && num > 0) {
                found = num
            }
        }
        return found
    }

    private fun extractText(obj: JSONObject?): String {
        if (obj == null) return ""
        val simple = obj.optString("simpleText").trim()
        if (simple.isNotEmpty()) return simple
        val content = obj.optString("content").trim()
        if (content.isNotEmpty()) return content
        val runs = obj.optJSONArray("runs") ?: return ""
        return buildString {
            for (i in 0 until runs.length()) {
                append(runs.optJSONObject(i)?.optString("text").orEmpty())
            }
        }.trim()
    }

    private fun extractBestThumbnailUrl(thumbObj: JSONObject?): String {
        val arr = thumbObj?.optJSONArray("thumbnails") ?: return ""
        for (i in arr.length() - 1 downTo 0) {
            val url = sanitizeHttpsUrl(arr.optJSONObject(i)?.optString("url"))
            if (url.isNotBlank()) return url
        }
        return ""
    }

    private fun walkJsonObjects(node: Any?, visitor: (JSONObject) -> Unit) {
        when (node) {
            is JSONObject -> {
                visitor(node)
                val keys = node.keys()
                while (keys.hasNext()) {
                    walkJsonObjects(node.opt(keys.next()), visitor)
                }
            }
            is JSONArray -> {
                for (i in 0 until node.length()) {
                    walkJsonObjects(node.opt(i), visitor)
                }
            }
        }
    }

    internal fun isAuthorizedGoogleApiEndpoint(url: String): Boolean {
        val uri = runCatching { java.net.URI(url) }.getOrNull() ?: return false
        val path = uri.rawPath.orEmpty()
        return uri.scheme.equals("https", ignoreCase = true) &&
            uri.userInfo == null &&
            uri.host.equals("www.googleapis.com", ignoreCase = true) &&
            (path.startsWith("/youtube/v3/") || path == "/oauth2/v3/userinfo")
    }

    private fun executeAuthorizedGet(url: String, accessToken: String): JSONObject {
        // Security: never attach an OAuth Bearer token to any host other than official Google YouTube API
        require(isAuthorizedGoogleApiEndpoint(url)) { "Untrusted API endpoint for OAuth token" }
        val request = Request.Builder()
            .url(url)
            .header("Authorization", "Bearer $accessToken")
            .header("Accept", "application/json")
            .build()

        return try {
            client.newCall(request).execute().use { response ->
                val body = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    val apiMsg = runCatching {
                        JSONObject(body).optJSONObject("error")?.optString("message").orEmpty()
                    }.getOrDefault("")
                    if (response.code == 401) {
                        throw YouTubeTokenExpiredException(
                            "Phiên đăng nhập YouTube đã hết hạn. Vui lòng đăng nhập lại."
                        )
                    } else if (response.code == 403 && apiMsg.contains("not been used", ignoreCase = true)) {
                        error("Chưa thể đồng bộ danh sách lúc này. Bạn vẫn có thể xem trực tiếp trong mục Trình duyệt.")
                    } else {
                        error("Chưa thể tải dữ liệu tài khoản YouTube. Vui lòng thử lại sau.")
                    }
                }
                JSONObject(body)
            }
        } catch (e: YouTubeTokenExpiredException) {
            throw e
        } catch (e: IOException) {
            throw IllegalStateException(NetworkErrorMapper.toUserMessage(e), e)
        }
    }

    internal fun parseChannelAtomFeed(xml: String): List<VideoItem> {
        val results = mutableListOf<VideoItem>()
        // Use Android XmlPullParser when available; fallback to clean regex parser for pure JVM unit tests
        val pullParser = runCatching { Xml.newPullParser() }.getOrNull()
        if (pullParser != null) {
            pullParser.setFeature(XmlPullParser.FEATURE_PROCESS_NAMESPACES, false)
            pullParser.setInput(StringReader(xml))

            var inEntry = false
            var channelTitle = ""
            var videoId = ""
            var title = ""
            var published = ""
            var author = ""

            var eventType = pullParser.eventType
            while (eventType != XmlPullParser.END_DOCUMENT) {
                when (eventType) {
                    XmlPullParser.START_TAG -> {
                        when (pullParser.name) {
                            "entry" -> {
                                inEntry = true
                                videoId = ""
                                title = ""
                                published = ""
                                author = ""
                            }
                            "yt:videoId" -> if (inEntry) videoId = pullParser.nextText().trim()
                            "title" -> {
                                val text = pullParser.nextText().trim()
                                if (inEntry) title = text else if (channelTitle.isBlank()) channelTitle = text
                            }
                            "published" -> if (inEntry) published = pullParser.nextText().trim().take(10)
                            "name" -> if (inEntry) author = pullParser.nextText().trim()
                        }
                    }
                    XmlPullParser.END_TAG -> {
                        if (pullParser.name == "entry" && inEntry) {
                            if (YouTubeUrlParser.isValidVideoId(videoId) && title.isNotBlank()) {
                                results.add(
                                    VideoItem(
                                        id = videoId,
                                        title = title,
                                        channelName = author.ifBlank { channelTitle.ifBlank { "YouTube" } },
                                        publishedText = published,
                                        thumbnailUrl = "https://i.ytimg.com/vi/$videoId/mqdefault.jpg"
                                    )
                                )
                            }
                            inEntry = false
                        }
                    }
                }
                eventType = pullParser.next()
            }
            return results
        }

        // Pure JVM XML fallback (matches <entry> blocks safely without android.util.Xml)
        val entryRegex = Regex("<entry>(.*?)</entry>", setOf(RegexOption.DOT_MATCHES_ALL))
        val idRegex = Regex("<yt:videoId>([^<]+)</yt:videoId>")
        val titleRegex = Regex("<title>(.*?)</title>", setOf(RegexOption.DOT_MATCHES_ALL))
        val publishedRegex = Regex("<published>([^<]+)</published>")
        val authorRegex = Regex("<name>(.*?)</name>", setOf(RegexOption.DOT_MATCHES_ALL))

        entryRegex.findAll(xml).forEach { match ->
            val block = match.groupValues[1]
            val videoId = idRegex.find(block)?.groupValues?.getOrNull(1)?.trim().orEmpty()
            val title = titleRegex.find(block)?.groupValues?.getOrNull(1)?.trim().orEmpty()
            val published = publishedRegex.find(block)?.groupValues?.getOrNull(1)?.trim()?.take(10).orEmpty()
            val author = authorRegex.find(block)?.groupValues?.getOrNull(1)?.trim().orEmpty()
            if (YouTubeUrlParser.isValidVideoId(videoId) && title.isNotBlank()) {
                results.add(
                    VideoItem(
                        id = videoId,
                        title = title,
                        channelName = author.ifBlank { "YouTube" },
                        publishedText = published,
                        thumbnailUrl = "https://i.ytimg.com/vi/$videoId/mqdefault.jpg"
                    )
                )
            }
        }
        return results
    }

    private fun sanitizeHttpsUrl(rawUrl: String?): String {
        val trimmed = rawUrl?.trim().orEmpty()
        return when {
            trimmed.startsWith("https://", ignoreCase = true) -> trimmed
            trimmed.startsWith("//") -> "https:$trimmed"
            else -> ""
        }
    }

    private fun extractApiThumbnail(snippet: JSONObject, videoId: String): String {
        val thumbs = snippet.optJSONObject("thumbnails")
        val url = sanitizeHttpsUrl(
            thumbs?.optJSONObject("high")?.optString("url")
                ?.ifBlank { thumbs.optJSONObject("medium")?.optString("url") }
                ?.ifBlank { thumbs.optJSONObject("default")?.optString("url") }
        )
        return url.ifBlank { "https://i.ytimg.com/vi/$videoId/mqdefault.jpg" }
    }

    private fun parseIsoDuration(iso: String): String {
        if (iso.isBlank()) return ""
        val match = ISO_DURATION_REGEX.matchEntire(iso) ?: return ""
        val h = match.groupValues[1].toIntOrNull() ?: 0
        val m = match.groupValues[2].toIntOrNull() ?: 0
        val s = match.groupValues[3].toIntOrNull() ?: 0
        return if (h > 0) {
            String.format("%d:%02d:%02d", h, m, s)
        } else {
            String.format("%d:%02d", m, s)
        }
    }

    private fun formatCompactCount(count: Long): String {
        return when {
            count >= 1_000_000L -> String.format("%.1f Tr", count / 1_000_000.0)
            count >= 1_000L -> String.format("%.1f N", count / 1_000.0)
            else -> count.toString()
        }
    }

    companion object {
        private const val WEB_CLIENT_VERSION = "2.20250115.01.00"
        private val ISO_DURATION_REGEX = Regex("PT(?:(\\d+)H)?(?:(\\d+)M)?(?:(\\d+)S)?")
    }
}
