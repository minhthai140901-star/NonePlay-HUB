package com.example.data.remote

import com.example.data.model.ChatAuthorBadge
import com.example.data.model.LiveChatMessage
import com.example.data.model.VideoComment
import com.example.player.YouTubeUrlParser
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException

data class VideoEngagementBootstrap(
    val commentsContinuation: String? = null,
    val topCommentsContinuation: String? = null,
    val newestCommentsContinuation: String? = null,
    val commentsCountText: String = "",
    val commentsDisabled: Boolean = false,
    val liveChatContinuation: String? = null,
    val isLiveChatReplay: Boolean = false
)

data class CommentsPageResult(
    val comments: List<VideoComment> = emptyList(),
    val nextContinuation: String? = null,
    val totalCountText: String = "",
    val topSortContinuation: String? = null,
    val newestSortContinuation: String? = null,
    val commentsDisabled: Boolean = false
)

data class LiveChatBatchResult(
    val messages: List<LiveChatMessage> = emptyList(),
    val nextContinuation: String? = null,
    val pollIntervalMs: Long = DEFAULT_LIVE_POLL_MS,
    val isReplay: Boolean = false
)

private const val DEFAULT_LIVE_POLL_MS = 4_000L

/**
 * Fetches real YouTube video comments, replies, and Live Chat / Replay streams
 * directly from YouTube's public InnerTube endpoints with zero API key requirement
 * and zero WebView overhead.
 */
class YouTubeEngagementRepository(
    private val client: OkHttpClient = SharedHttpClient.get()
) {

    companion object {
        private const val INNERTUBE_NEXT_URL =
            "https://www.youtube.com/youtubei/v1/next?prettyPrint=false"
        private const val INNERTUBE_LIVE_CHAT_URL =
            "https://www.youtube.com/youtubei/v1/live_chat/get_live_chat?prettyPrint=false"
        private const val INNERTUBE_LIVE_CHAT_REPLAY_URL =
            "https://www.youtube.com/youtubei/v1/live_chat/get_live_chat_replay?prettyPrint=false"
        private const val CLIENT_NAME = "WEB"
        private const val CLIENT_VERSION = "2.20250215.01.00"
        private const val USER_AGENT =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36"
        private val JSON_MEDIA = "application/json; charset=utf-8".toMediaType()
        private const val MIN_POLL_INTERVAL_MS = 3_000L
        private const val MAX_POLL_INTERVAL_MS = 12_000L
    }

    suspend fun fetchVideoEngagementBootstrap(
        videoId: String,
        languageCode: String = "vi"
    ): Result<VideoEngagementBootstrap> = withContext(Dispatchers.IO) {
        val safeId = videoId.trim()
        if (!YouTubeUrlParser.isValidVideoId(safeId)) {
            return@withContext Result.failure(IllegalArgumentException("Invalid video ID"))
        }
        runCatching {
            val payload = JSONObject().apply {
                put("videoId", safeId)
                put("context", buildWebContext(languageCode))
            }
            val raw = executeInnerTubePost(INNERTUBE_NEXT_URL, payload, languageCode)
            parseBootstrapJson(raw)
        }
    }

    suspend fun fetchCommentsPage(
        continuationToken: String,
        languageCode: String = "vi"
    ): Result<CommentsPageResult> = withContext(Dispatchers.IO) {
        val token = continuationToken.trim()
        if (token.isEmpty()) {
            return@withContext Result.success(CommentsPageResult())
        }
        runCatching {
            val payload = JSONObject().apply {
                put("continuation", token)
                put("context", buildWebContext(languageCode))
            }
            val raw = executeInnerTubePost(INNERTUBE_NEXT_URL, payload, languageCode)
            parseCommentsJson(raw)
        }
    }

    suspend fun fetchCommentReplies(
        continuationToken: String,
        languageCode: String = "vi"
    ): Result<CommentsPageResult> = fetchCommentsPage(continuationToken, languageCode)

    suspend fun fetchLiveChatBatch(
        continuationToken: String,
        isReplay: Boolean = false,
        languageCode: String = "vi"
    ): Result<LiveChatBatchResult> = withContext(Dispatchers.IO) {
        val token = continuationToken.trim()
        if (token.isEmpty()) {
            return@withContext Result.success(LiveChatBatchResult(isReplay = isReplay))
        }
        runCatching {
            val url = if (isReplay) INNERTUBE_LIVE_CHAT_REPLAY_URL else INNERTUBE_LIVE_CHAT_URL
            val payload = JSONObject().apply {
                put("continuation", token)
                if (isReplay) {
                    put("currentPlayerState", JSONObject().apply {
                        put("playerOffsetMs", "0")
                    })
                }
                put("context", buildWebContext(languageCode))
            }
            val raw = executeInnerTubePost(url, payload, languageCode)
            parseLiveChatJson(raw, defaultIsReplay = isReplay)
        }
    }

    private fun executeInnerTubePost(
        url: String,
        payload: JSONObject,
        languageCode: String
    ): String {
        val isEn = languageCode.equals("en", ignoreCase = true)
        val hl = if (isEn) "en" else "vi"
        val gl = if (isEn) "US" else "VN"
        val acceptLang = if (isEn) "en-US,en;q=0.9" else "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7"
        val request = Request.Builder()
            .url(url)
            .header("User-Agent", USER_AGENT)
            .header("Origin", "https://www.youtube.com")
            .header("Referer", "https://www.youtube.com/")
            .header("X-YouTube-Client-Name", "1")
            .header("X-YouTube-Client-Version", CLIENT_VERSION)
            .header("Accept-Language", acceptLang)
            .header("Cookie", "CONSENT=YES+cb; SOCS=CAESEwgDEgk0ODE3Nzk3MjQaAmVuIAEaBgiA_LyaBg; PREF=hl=$hl&gl=$gl")
            .post(payload.toString().toRequestBody(JSON_MEDIA))
            .build()

        client.newCall(request).execute().use { response ->
            if (!response.isSuccessful) {
                throw IOException("YouTube API HTTP ${response.code}")
            }
            return response.body?.string() ?: throw IOException("Empty YouTube API response")
        }
    }

    private fun buildWebContext(languageCode: String): JSONObject {
        val isEn = languageCode.equals("en", ignoreCase = true)
        return JSONObject().apply {
            put("client", JSONObject().apply {
                put("clientName", CLIENT_NAME)
                put("clientVersion", CLIENT_VERSION)
                put("hl", if (isEn) "en" else "vi")
                put("gl", if (isEn) "US" else "VN")
                put("utcOffsetMinutes", if (isEn) 0 else 420)
            })
        }
    }

    // --- Pure JSON Parsers (internal for deterministic Robolectric unit tests) ---

    internal fun parseBootstrapJson(rawJson: String): VideoEngagementBootstrap {
        val root = JSONObject(rawJson)
        var commentsToken: String? = null
        var topCommentsToken: String? = null
        var newestCommentsToken: String? = null
        var commentsCount = ""
        var commentsDisabled = false
        var liveChatToken: String? = null
        var isLiveChatReplay = false

        // 1. Inspect engagementPanels for comments panel + optional live chat panel
        val engagementPanels = root.optJSONArray("engagementPanels")
        if (engagementPanels != null) {
            for (i in 0 until engagementPanels.length()) {
                val panel = engagementPanels.optJSONObject(i)
                    ?.optJSONObject("engagementPanelSectionListRenderer") ?: continue
                val panelId = panel.optString("panelIdentifier")
                val targetId = panel.optString("targetId")
                val isCommentsPanel = panelId.contains("comments", ignoreCase = true) ||
                    targetId.contains("comments", ignoreCase = true)

                if (isCommentsPanel) {
                    val header = panel.optJSONObject("header")
                        ?.optJSONObject("engagementPanelTitleHeaderRenderer")
                    if (header != null) {
                        val contextual = extractText(header.optJSONObject("contextualInfo"))
                        if (contextual.isNotBlank()) {
                            commentsCount = contextual
                        }
                        val sortMenu = header.optJSONObject("menu")
                            ?.optJSONObject("sortFilterSubMenuRenderer")
                        val (topTok, newestTok) = extractSortMenuTokens(sortMenu)
                        if (topTok != null) topCommentsToken = topTok
                        if (newestTok != null) newestCommentsToken = newestTok
                    }

                    val sectionContents = panel.optJSONObject("content")
                        ?.optJSONObject("sectionListRenderer")
                        ?.optJSONArray("contents")
                    if (sectionContents != null) {
                        val extracted = extractCommentsSectionInfo(sectionContents)
                        if (extracted.continuationToken != null) {
                            commentsToken = extracted.continuationToken
                        }
                        if (extracted.disabled) {
                            commentsDisabled = true
                        }
                    }
                }

                // Some live streams place liveChatRenderer inside an engagement panel
                val panelLiveChat = panel.optJSONObject("content")?.optJSONObject("liveChatRenderer")
                if (panelLiveChat != null && liveChatToken == null) {
                    val (chatTok, replay) = extractLiveChatContinuation(panelLiveChat)
                    if (chatTok != null) {
                        liveChatToken = chatTok
                        isLiveChatReplay = replay
                    }
                }
            }
        }

        // 2. Inspect twoColumnWatchNextResults for comments section & conversationBar (Live Chat)
        val twoCol = root.optJSONObject("contents")?.optJSONObject("twoColumnWatchNextResults")
        if (twoCol != null) {
            val primaryContents = twoCol.optJSONObject("results")
                ?.optJSONObject("results")
                ?.optJSONArray("contents")
            if (primaryContents != null && commentsToken == null) {
                val extracted = extractCommentsSectionInfo(primaryContents)
                if (extracted.continuationToken != null) {
                    commentsToken = extracted.continuationToken
                }
                if (extracted.disabled) {
                    commentsDisabled = true
                }
            }

            val conversationBar = twoCol.optJSONObject("conversationBar")
            val liveChatRenderer = conversationBar?.optJSONObject("liveChatRenderer")
            if (liveChatRenderer != null) {
                val (chatTok, replay) = extractLiveChatContinuation(liveChatRenderer)
                if (chatTok != null) {
                    liveChatToken = chatTok
                    isLiveChatReplay = replay
                }
            }
        }

        val resolvedInitialComments = commentsToken ?: topCommentsToken
        return VideoEngagementBootstrap(
            commentsContinuation = resolvedInitialComments,
            topCommentsContinuation = topCommentsToken ?: resolvedInitialComments,
            newestCommentsContinuation = newestCommentsToken,
            commentsCountText = commentsCount,
            commentsDisabled = commentsDisabled && resolvedInitialComments == null,
            liveChatContinuation = liveChatToken,
            isLiveChatReplay = isLiveChatReplay
        )
    }

    internal fun parseCommentsJson(rawJson: String): CommentsPageResult {
        val root = JSONObject(rawJson)
        val commentEntityMap = HashMap<String, JSONObject>()
        val toolbarStateMap = HashMap<String, JSONObject>()

        // 1. Index YouTube 2024-2026 EntityStore mutations (commentEntityPayload & engagementToolbarStateEntityPayload)
        val mutations = root.optJSONObject("frameworkUpdates")
            ?.optJSONObject("entityBatchUpdate")
            ?.optJSONArray("mutations")
        if (mutations != null) {
            for (i in 0 until mutations.length()) {
                val mutation = mutations.optJSONObject(i) ?: continue
                val entityKey = mutation.optString("entityKey")
                val payload = mutation.optJSONObject("payload") ?: continue

                val commentPayload = payload.optJSONObject("commentEntityPayload")
                if (commentPayload != null) {
                    val key = commentPayload.optString("key").ifBlank { entityKey }
                    if (key.isNotBlank()) {
                        commentEntityMap[key] = commentPayload
                    }
                    val commentId = commentPayload.optJSONObject("properties")?.optString("commentId")
                    if (!commentId.isNullOrBlank()) {
                        commentEntityMap[commentId] = commentPayload
                    }
                }

                val toolbarState = payload.optJSONObject("engagementToolbarStateEntityPayload")
                if (toolbarState != null) {
                    val key = toolbarState.optString("key").ifBlank { entityKey }
                    if (key.isNotBlank()) {
                        toolbarStateMap[key] = toolbarState
                    }
                }
            }
        }

        val comments = ArrayList<VideoComment>()
        var nextContinuation: String? = null
        var totalCountText = ""
        var topSortContinuation: String? = null
        var newestSortContinuation: String? = null
        var commentsDisabled = false

        val endpoints = root.optJSONArray("onResponseReceivedEndpoints")
        if (endpoints != null) {
            for (i in 0 until endpoints.length()) {
                val ep = endpoints.optJSONObject(i) ?: continue
                val itemsArray = ep.optJSONObject("reloadContinuationItemsCommand")
                    ?.optJSONArray("continuationItems")
                    ?: ep.optJSONObject("appendContinuationItemsAction")
                        ?.optJSONArray("continuationItems")
                    ?: continue

                for (j in 0 until itemsArray.length()) {
                    val item = itemsArray.optJSONObject(j) ?: continue

                    // Comments header (count + sort options)
                    val header = item.optJSONObject("commentsHeaderRenderer")
                    if (header != null) {
                        val cnt = extractText(header.optJSONObject("countText"))
                            .ifBlank { extractText(header.optJSONObject("commentsCount")) }
                        if (cnt.isNotBlank()) {
                            totalCountText = cnt
                        }
                        val sortMenu = header.optJSONObject("sortMenu")
                            ?.optJSONObject("sortFilterSubMenuRenderer")
                        val (topTok, newestTok) = extractSortMenuTokens(sortMenu)
                        if (topTok != null) topSortContinuation = topTok
                        if (newestTok != null) newestSortContinuation = newestTok
                        continue
                    }

                    // Disabled / empty message renderer
                    val msgRenderer = item.optJSONObject("messageRenderer")
                    if (msgRenderer != null) {
                        val msgText = extractText(msgRenderer.optJSONObject("text"))
                        if (isCommentsDisabledMessage(msgText)) {
                            commentsDisabled = true
                        }
                        continue
                    }

                    // Standard comment thread wrapper
                    val thread = item.optJSONObject("commentThreadRenderer")
                    if (thread != null) {
                        parseCommentThread(thread, commentEntityMap, toolbarStateMap)?.let {
                            comments.add(it)
                        }
                        continue
                    }

                    // Top-level reply items (returned by fetchCommentReplies)
                    val directViewModel = item.optJSONObject("commentViewModel")
                        ?.let { it.optJSONObject("commentViewModel") ?: it }
                    if (directViewModel != null) {
                        parseCommentFromViewModel(directViewModel, null, commentEntityMap, toolbarStateMap)
                            ?.let { comments.add(it) }
                        continue
                    }

                    val directLegacy = item.optJSONObject("commentRenderer")
                    if (directLegacy != null) {
                        parseLegacyCommentRenderer(directLegacy, null, "")
                            ?.let { comments.add(it) }
                        continue
                    }

                    // Next-page continuation token
                    val contItem = item.optJSONObject("continuationItemRenderer")
                    if (contItem != null) {
                        val token = extractContinuationItemToken(contItem)
                        if (token != null) {
                            nextContinuation = token
                        }
                    }
                }
            }
        }

        return CommentsPageResult(
            comments = comments.distinctBy { it.id },
            nextContinuation = nextContinuation,
            totalCountText = totalCountText,
            topSortContinuation = topSortContinuation,
            newestSortContinuation = newestSortContinuation,
            commentsDisabled = commentsDisabled && comments.isEmpty()
        )
    }

    internal fun parseLiveChatJson(
        rawJson: String,
        defaultIsReplay: Boolean = false
    ): LiveChatBatchResult {
        val root = JSONObject(rawJson)
        val continuation = root.optJSONObject("continuationContents")
            ?.optJSONObject("liveChatContinuation")
            ?: return LiveChatBatchResult(isReplay = defaultIsReplay)

        val messages = ArrayList<LiveChatMessage>()
        val actions = continuation.optJSONArray("actions")
        if (actions != null) {
            for (i in 0 until actions.length()) {
                val action = actions.optJSONObject(i) ?: continue
                // Live action
                val directItem = action.optJSONObject("addChatItemAction")?.optJSONObject("item")
                if (directItem != null) {
                    parseLiveChatItem(directItem)?.let { messages.add(it) }
                }
                // Replay action wraps nested actions
                val replayActions = action.optJSONObject("replayChatItemAction")
                    ?.optJSONArray("actions")
                if (replayActions != null) {
                    for (r in 0 until replayActions.length()) {
                        val subItem = replayActions.optJSONObject(r)
                            ?.optJSONObject("addChatItemAction")
                            ?.optJSONObject("item")
                        if (subItem != null) {
                            parseLiveChatItem(subItem)?.let { messages.add(it) }
                        }
                    }
                }
            }
        }

        var nextToken: String? = null
        var pollInterval = DEFAULT_LIVE_POLL_MS
        var detectedReplay = defaultIsReplay

        val continuations = continuation.optJSONArray("continuations")
        if (continuations != null) {
            for (i in 0 until continuations.length()) {
                val contObj = continuations.optJSONObject(i) ?: continue
                val invalidation = contObj.optJSONObject("invalidationContinuationData")
                if (invalidation != null) {
                    val tok = invalidation.optString("continuation")
                    if (tok.isNotBlank()) {
                        nextToken = tok
                        val timeout = invalidation.optLong("timeoutMs", DEFAULT_LIVE_POLL_MS)
                        pollInterval = timeout.coerceIn(MIN_POLL_INTERVAL_MS, MAX_POLL_INTERVAL_MS)
                        break
                    }
                }
                val timed = contObj.optJSONObject("timedContinuationData")
                if (timed != null) {
                    val tok = timed.optString("continuation")
                    if (tok.isNotBlank()) {
                        nextToken = tok
                        val timeout = timed.optLong("timeoutMs", DEFAULT_LIVE_POLL_MS)
                        pollInterval = timeout.coerceIn(MIN_POLL_INTERVAL_MS, MAX_POLL_INTERVAL_MS)
                        break
                    }
                }
                val replayData = contObj.optJSONObject("liveChatReplayContinuationData")
                if (replayData != null) {
                    val tok = replayData.optString("continuation")
                    if (tok.isNotBlank()) {
                        nextToken = tok
                        detectedReplay = true
                        val timeout = replayData.optLong("timeUntilLastMessageMsec", 5_000L)
                        pollInterval = timeout.coerceIn(MIN_POLL_INTERVAL_MS, MAX_POLL_INTERVAL_MS)
                        break
                    }
                }
                val reload = contObj.optJSONObject("reloadContinuationData")
                if (reload != null) {
                    val tok = reload.optString("continuation")
                    if (tok.isNotBlank()) {
                        nextToken = tok
                        break
                    }
                }
            }
        }

        return LiveChatBatchResult(
            messages = messages.distinctBy { it.id },
            nextContinuation = nextToken,
            pollIntervalMs = pollInterval,
            isReplay = detectedReplay
        )
    }

    // --- Internal Extraction Helpers ---

    private data class CommentsSectionInfo(
        val continuationToken: String? = null,
        val disabled: Boolean = false
    )

    private fun extractCommentsSectionInfo(contents: JSONArray): CommentsSectionInfo {
        var token: String? = null
        var disabled = false
        for (i in 0 until contents.length()) {
            val section = contents.optJSONObject(i)?.optJSONObject("itemSectionRenderer") ?: continue
            val sectionId = section.optString("sectionIdentifier")
            val targetId = section.optString("targetId")
            val items = section.optJSONArray("contents") ?: continue

            val looksLikeComments = sectionId.contains("comment", ignoreCase = true) ||
                targetId.contains("comment", ignoreCase = true) ||
                sectionId.isEmpty()

            if (!looksLikeComments) continue

            for (j in 0 until items.length()) {
                val item = items.optJSONObject(j) ?: continue
                val contItem = item.optJSONObject("continuationItemRenderer")
                if (contItem != null) {
                    val tok = extractContinuationItemToken(contItem)
                    if (tok != null && (sectionId.contains("comment", ignoreCase = true) ||
                            targetId.contains("comment", ignoreCase = true) ||
                            token == null)
                    ) {
                        token = tok
                    }
                }
                val msgRenderer = item.optJSONObject("messageRenderer")
                if (msgRenderer != null) {
                    val msgText = extractText(msgRenderer.optJSONObject("text"))
                    if (isCommentsDisabledMessage(msgText)) {
                        disabled = true
                    }
                }
            }
        }
        return CommentsSectionInfo(continuationToken = token, disabled = disabled)
    }

    private fun extractSortMenuTokens(sortMenu: JSONObject?): Pair<String?, String?> {
        if (sortMenu == null) return Pair(null, null)
        val subItems = sortMenu.optJSONArray("subMenuItems") ?: return Pair(null, null)
        var topTok: String? = null
        var newestTok: String? = null
        for (i in 0 until subItems.length()) {
            val item = subItems.optJSONObject(i) ?: continue
            val tok = item.optJSONObject("serviceEndpoint")
                ?.optJSONObject("continuationCommand")
                ?.optString("token")
                ?.takeIf { it.isNotBlank() }
                ?: item.optJSONObject("continuation")
                    ?.optJSONObject("reloadContinuationData")
                    ?.optString("continuation")
                    ?.takeIf { it.isNotBlank() }
                ?: continue
            if (i == 0) {
                topTok = tok
            } else if (i == 1) {
                newestTok = tok
            }
        }
        return Pair(topTok, newestTok)
    }

    private fun extractLiveChatContinuation(liveChatRenderer: JSONObject): Pair<String?, Boolean> {
        val isReplayFlag = liveChatRenderer.optBoolean("isReplay", false)
        // Prefer direct continuations array
        val continuations = liveChatRenderer.optJSONArray("continuations")
        if (continuations != null) {
            for (i in 0 until continuations.length()) {
                val c = continuations.optJSONObject(i) ?: continue
                val reload = c.optJSONObject("reloadContinuationData")?.optString("continuation")
                if (!reload.isNullOrBlank()) return Pair(reload, isReplayFlag)
                val inv = c.optJSONObject("invalidationContinuationData")?.optString("continuation")
                if (!inv.isNullOrBlank()) return Pair(inv, false)
                val timed = c.optJSONObject("timedContinuationData")?.optString("continuation")
                if (!timed.isNullOrBlank()) return Pair(timed, false)
                val replay = c.optJSONObject("liveChatReplayContinuationData")?.optString("continuation")
                if (!replay.isNullOrBlank()) return Pair(replay, true)
            }
        }

        // Fallback: viewSelector subMenuItems ("Top chat" / "Live chat")
        val subItems = liveChatRenderer.optJSONObject("header")
            ?.optJSONObject("liveChatHeaderRenderer")
            ?.optJSONObject("viewSelector")
            ?.optJSONObject("sortFilterSubMenuRenderer")
            ?.optJSONArray("subMenuItems")
        if (subItems != null) {
            // Prefer Live chat (index 1) over Top chat (index 0) when available
            val indices = if (subItems.length() > 1) listOf(1, 0) else listOf(0)
            for (idx in indices) {
                val cont = subItems.optJSONObject(idx)?.optJSONObject("continuation") ?: continue
                val reload = cont.optJSONObject("reloadContinuationData")?.optString("continuation")
                if (!reload.isNullOrBlank()) return Pair(reload, isReplayFlag)
                val replay = cont.optJSONObject("liveChatReplayContinuationData")?.optString("continuation")
                if (!replay.isNullOrBlank()) return Pair(replay, true)
            }
        }
        return Pair(null, isReplayFlag)
    }

    private fun parseCommentThread(
        thread: JSONObject,
        entityMap: Map<String, JSONObject>,
        toolbarStateMap: Map<String, JSONObject>
    ): VideoComment? {
        // Extract replies continuation & reply button text if present
        val repliesRenderer = thread.optJSONObject("replies")
            ?.optJSONObject("commentRepliesRenderer")
        var repliesToken: String? = null
        var replyButtonLabel = ""
        if (repliesRenderer != null) {
            val replyContents = repliesRenderer.optJSONArray("contents")
            if (replyContents != null) {
                for (k in 0 until replyContents.length()) {
                    val contItem = replyContents.optJSONObject(k)
                        ?.optJSONObject("continuationItemRenderer") ?: continue
                    val tok = extractContinuationItemToken(contItem)
                    if (tok != null) {
                        repliesToken = tok
                        break
                    }
                }
            }
            replyButtonLabel = extractText(
                repliesRenderer.optJSONObject("viewReplies")
                    ?.optJSONObject("buttonRenderer")
                    ?.optJSONObject("text")
            )
        }

        // Modern 2024-2026 commentViewModel backed by commentEntityPayload
        val viewModel = thread.optJSONObject("commentViewModel")
            ?.let { it.optJSONObject("commentViewModel") ?: it }
        if (viewModel != null) {
            return parseCommentFromViewModel(
                viewModel = viewModel,
                repliesContinuationToken = repliesToken,
                entityMap = entityMap,
                toolbarStateMap = toolbarStateMap,
                fallbackReplyLabel = replyButtonLabel
            )
        }

        // Legacy comment.commentRenderer
        val legacy = thread.optJSONObject("comment")?.optJSONObject("commentRenderer")
        if (legacy != null) {
            return parseLegacyCommentRenderer(legacy, repliesToken, replyButtonLabel)
        }
        return null
    }

    private fun parseCommentFromViewModel(
        viewModel: JSONObject,
        repliesContinuationToken: String?,
        entityMap: Map<String, JSONObject>,
        toolbarStateMap: Map<String, JSONObject>,
        fallbackReplyLabel: String = ""
    ): VideoComment? {
        val commentKey = viewModel.optString("commentKey")
        val commentIdHint = viewModel.optString("commentId")
        val payload = entityMap[commentKey] ?: entityMap[commentIdHint] ?: return null

        val properties = payload.optJSONObject("properties")
        val author = payload.optJSONObject("author")
        val toolbar = payload.optJSONObject("toolbar")

        val id = properties?.optString("commentId")
            ?.takeIf { it.isNotBlank() }
            ?: commentIdHint.takeIf { it.isNotBlank() }
            ?: commentKey
        val contentText = properties?.optJSONObject("content")?.optString("content")?.trim().orEmpty()
        if (contentText.isEmpty()) return null

        val authorName = author?.optString("displayName")?.trim().orEmpty().ifBlank { "YouTube" }
        val avatarUrl = sanitizeAvatarUrl(author?.optString("avatarThumbnailUrl").orEmpty())
        val published = properties?.optString("publishedTime")?.trim().orEmpty()
        val likeCount = toolbar?.optString("likeCountNotliked")?.trim().orEmpty()
            .ifBlank { toolbar?.optString("likeCountA11y")?.trim().orEmpty() }
        val replyCount = toolbar?.optString("replyCount")?.trim().orEmpty()
            .ifBlank { fallbackReplyLabel }
        val isCreator = author?.optBoolean("isCreator", false) == true
        val isPinned = viewModel.optString("pinnedText").isNotBlank()

        val toolbarStateKey = viewModel.optString("toolbarStateKey")
        val toolbarState = toolbarStateMap[toolbarStateKey]
        val isHearted = toolbarState?.optString("heartState") == "TOOLBAR_HEART_STATE_HEARTED"

        return VideoComment(
            id = id,
            authorName = authorName,
            authorAvatarUrl = avatarUrl,
            text = contentText,
            publishedTimeText = published,
            likeCountText = likeCount,
            replyCountText = replyCount,
            isPinned = isPinned,
            isChannelOwner = isCreator,
            isHearted = isHearted,
            repliesContinuationToken = repliesContinuationToken
        )
    }

    private fun parseLegacyCommentRenderer(
        renderer: JSONObject,
        repliesContinuationToken: String?,
        fallbackReplyLabel: String
    ): VideoComment? {
        val text = extractText(renderer.optJSONObject("contentText")).trim()
        if (text.isEmpty()) return null

        val id = renderer.optString("commentId").ifBlank { "${renderer.hashCode()}" }
        val authorName = extractText(renderer.optJSONObject("authorText")).ifBlank { "YouTube" }
        val avatarUrl = sanitizeAvatarUrl(
            extractBestThumbnail(renderer.optJSONObject("authorThumbnail"))
        )
        val published = extractText(renderer.optJSONObject("publishedTimeText"))
        val likes = extractText(renderer.optJSONObject("voteCount"))
        val replyCountNum = renderer.optInt("replyCount", 0)
        val replyCountText = when {
            replyCountNum > 0 -> replyCountNum.toString()
            fallbackReplyLabel.isNotBlank() -> fallbackReplyLabel
            else -> ""
        }
        val isOwner = renderer.optBoolean("authorIsChannelOwner", false)
        val isPinned = renderer.has("pinnedCommentBadge")
        val isHearted = renderer.optJSONObject("actionButtons")
            ?.optJSONObject("commentActionButtonsRenderer")
            ?.optJSONObject("creatorHeart")
            ?.optJSONObject("creatorHeartRenderer")
            ?.optBoolean("isHearted", false) == true

        return VideoComment(
            id = id,
            authorName = authorName,
            authorAvatarUrl = avatarUrl,
            text = text,
            publishedTimeText = published,
            likeCountText = likes,
            replyCountText = replyCountText,
            isPinned = isPinned,
            isChannelOwner = isOwner,
            isHearted = isHearted,
            repliesContinuationToken = repliesContinuationToken
        )
    }

    private fun parseLiveChatItem(item: JSONObject): LiveChatMessage? {
        // 1. Regular text chat message
        val textMsg = item.optJSONObject("liveChatTextMessageRenderer")
        if (textMsg != null) {
            val message = extractChatMessageRuns(textMsg.optJSONObject("message")).trim()
            if (message.isEmpty()) return null
            val id = textMsg.optString("id").ifBlank { "${textMsg.hashCode()}" }
            val author = extractText(textMsg.optJSONObject("authorName")).ifBlank { "YouTube" }
            val avatar = sanitizeAvatarUrl(extractBestThumbnail(textMsg.optJSONObject("authorPhoto")))
            val timestamp = extractText(textMsg.optJSONObject("timestampText"))
            val badge = extractChatBadge(textMsg.optJSONArray("authorBadges"))
            return LiveChatMessage(
                id = id,
                authorName = author,
                authorAvatarUrl = avatar,
                message = message,
                timestampText = timestamp,
                badge = badge
            )
        }

        // 2. Super Chat paid message
        val paidMsg = item.optJSONObject("liveChatPaidMessageRenderer")
        if (paidMsg != null) {
            val amount = extractText(paidMsg.optJSONObject("purchaseAmountText"))
            val message = extractChatMessageRuns(paidMsg.optJSONObject("message")).trim()
            val id = paidMsg.optString("id").ifBlank { "${paidMsg.hashCode()}" }
            val author = extractText(paidMsg.optJSONObject("authorName")).ifBlank { "YouTube" }
            val avatar = sanitizeAvatarUrl(extractBestThumbnail(paidMsg.optJSONObject("authorPhoto")))
            val timestamp = extractText(paidMsg.optJSONObject("timestampText"))
            val badge = extractChatBadge(paidMsg.optJSONArray("authorBadges"))
            val accentColor = if (paidMsg.has("headerBackgroundColor")) {
                paidMsg.optLong("headerBackgroundColor")
            } else {
                null
            }
            return LiveChatMessage(
                id = id,
                authorName = author,
                authorAvatarUrl = avatar,
                message = message,
                timestampText = timestamp,
                badge = badge,
                isSuperChat = true,
                superChatAmount = amount,
                accentColorArgb = accentColor
            )
        }

        // 3. Channel membership / milestone item
        val memberMsg = item.optJSONObject("liveChatMembershipItemRenderer")
        if (memberMsg != null) {
            val id = memberMsg.optString("id").ifBlank { "${memberMsg.hashCode()}" }
            val author = extractText(memberMsg.optJSONObject("authorName")).ifBlank { "YouTube" }
            val avatar = sanitizeAvatarUrl(extractBestThumbnail(memberMsg.optJSONObject("authorPhoto")))
            val timestamp = extractText(memberMsg.optJSONObject("timestampText"))
            val headerSub = extractText(memberMsg.optJSONObject("headerSubtext"))
            val headerPrimary = extractText(memberMsg.optJSONObject("headerPrimaryText"))
            val bodyMsg = extractChatMessageRuns(memberMsg.optJSONObject("message")).trim()
            val combined = listOf(headerPrimary, headerSub, bodyMsg)
                .filter { it.isNotBlank() }
                .joinToString(" • ")
            if (combined.isBlank()) return null
            return LiveChatMessage(
                id = id,
                authorName = author,
                authorAvatarUrl = avatar,
                message = combined,
                timestampText = timestamp,
                badge = ChatAuthorBadge.MEMBER,
                isMembership = true
            )
        }

        return null
    }

    private fun extractChatBadge(badges: JSONArray?): ChatAuthorBadge {
        if (badges == null) return ChatAuthorBadge.NONE
        var resolved = ChatAuthorBadge.NONE
        for (i in 0 until badges.length()) {
            val renderer = badges.optJSONObject(i)
                ?.optJSONObject("liveChatAuthorBadgeRenderer") ?: continue
            val iconType = renderer.optJSONObject("icon")?.optString("iconType").orEmpty()
            when {
                iconType.equals("OWNER", ignoreCase = true) -> return ChatAuthorBadge.OWNER
                iconType.equals("MODERATOR", ignoreCase = true) -> resolved = ChatAuthorBadge.MODERATOR
                iconType.equals("VERIFIED", ignoreCase = true) -> {
                    if (resolved == ChatAuthorBadge.NONE) resolved = ChatAuthorBadge.VERIFIED
                }
                renderer.has("customThumbnail") -> {
                    if (resolved == ChatAuthorBadge.NONE) resolved = ChatAuthorBadge.MEMBER
                }
            }
        }
        return resolved
    }

    private fun extractChatMessageRuns(obj: JSONObject?): String {
        if (obj == null) return ""
        val simple = obj.optString("simpleText")
        if (simple.isNotEmpty()) return simple
        val runs = obj.optJSONArray("runs") ?: return ""
        val sb = StringBuilder()
        for (i in 0 until runs.length()) {
            val run = runs.optJSONObject(i) ?: continue
            val text = run.optString("text")
            if (text.isNotEmpty()) {
                sb.append(text)
            } else {
                val emoji = run.optJSONObject("emoji")
                if (emoji != null) {
                    val isCustom = emoji.optBoolean("isCustomEmoji", false)
                    val emojiId = emoji.optString("emojiId")
                    val shortcut = emoji.optJSONArray("shortcuts")?.optString(0).orEmpty()
                    when {
                        !isCustom && emojiId.isNotEmpty() -> sb.append(emojiId)
                        shortcut.isNotEmpty() -> sb.append(shortcut)
                    }
                }
            }
        }
        return sb.toString()
    }

    private fun extractContinuationItemToken(contItem: JSONObject): String? {
        val direct = contItem.optJSONObject("continuationEndpoint")
            ?.optJSONObject("continuationCommand")
            ?.optString("token")
            ?.takeIf { it.isNotBlank() }
        if (direct != null) return direct

        return contItem.optJSONObject("button")
            ?.optJSONObject("buttonRenderer")
            ?.optJSONObject("command")
            ?.optJSONObject("continuationCommand")
            ?.optString("token")
            ?.takeIf { it.isNotBlank() }
    }

    private fun extractText(obj: JSONObject?): String {
        if (obj == null) return ""
        val simple = obj.optString("simpleText")
        if (simple.isNotEmpty()) return simple
        val runs = obj.optJSONArray("runs") ?: return ""
        val sb = StringBuilder()
        for (i in 0 until runs.length()) {
            sb.append(runs.optJSONObject(i)?.optString("text").orEmpty())
        }
        return sb.toString().trim()
    }

    private fun extractBestThumbnail(obj: JSONObject?): String {
        val thumbs = obj?.optJSONArray("thumbnails") ?: return ""
        if (thumbs.length() == 0) return ""
        return thumbs.optJSONObject(thumbs.length() - 1)?.optString("url").orEmpty()
    }

    private fun sanitizeAvatarUrl(rawUrl: String): String {
        val trimmed = rawUrl.trim()
        if (trimmed.isEmpty()) return ""
        val normalized = if (trimmed.startsWith("//")) "https:$trimmed" else trimmed
        return if (normalized.startsWith("https://", ignoreCase = true)) normalized else ""
    }

    private fun isCommentsDisabledMessage(text: String): Boolean {
        if (text.isBlank()) return false
        val lower = text.lowercase()
        return lower.contains("turned off") ||
            lower.contains("disabled") ||
            lower.contains("đã bị tắt") ||
            lower.contains("tắt tính năng bình luận")
    }
}
