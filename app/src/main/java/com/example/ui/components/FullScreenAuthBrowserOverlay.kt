package com.example.ui.components

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.ViewGroup
import android.net.http.SslError
import android.webkit.CookieManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.SslErrorHandler
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.OpenInBrowser
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.viewinterop.AndroidView
import com.example.R
import com.example.auth.GoogleYouTubeAuthManager
import com.example.util.WebViewStabilityHelper
import kotlinx.coroutines.delay
import java.net.URI

/**
 * URL matcher for Google/YouTube login, consent, terms, and account flows that must NEVER be
 * squished inside a 16:9 video viewport and should open in a full-screen browser interface.
 */
object AuthUrlMatcher {
    const val DEFAULT_YOUTUBE_WEB_SIGNIN_URL =
        "https://accounts.google.com/ServiceLogin?service=youtube&uilel=3&passive=true&continue=https%3A%2F%2Fm.youtube.com%2F"

    private val authHosts = setOf(
        "accounts.google.com",
        "accounts.youtube.com",
        "consent.google.com",
        "consent.youtube.com",
        "policies.google.com",
        "myaccount.google.com",
        "gds.google.com"
    )

    private val policyOrHelpHosts = setOf(
        "policies.google.com",
        "support.google.com",
        "about.google",
        "safety.google"
    )

    private val authPathHints = arrayOf(
        "/servicelogin",
        "/accountchooser",
        "/v3/signin",
        "/signin",
        "/interactive/login",
        "/consent",
        "/checkcookie"
    )

    private val policyPathHints = arrayOf(
        "/policies/",
        "/policies",
        "/t/terms",
        "/t/privacy",
        "/t/community_guidelines",
        "/about/policies",
        "/howyoutubeworks"
    )

    private val videoPlayerHosts = setOf(
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com",
        "youtube-nocookie.com",
        "www.youtube-nocookie.com",
        "youtu.be"
    )

    private val webYouTubeHosts = setOf(
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com",
        "youtube-nocookie.com",
        "www.youtube-nocookie.com",
        "youtu.be",
        "music.youtube.com"
    )

    private val trustedAuthBrowserHosts = setOf(
        "accounts.google.com",
        "accounts.youtube.com",
        "consent.google.com",
        "consent.youtube.com",
        "policies.google.com",
        "myaccount.google.com",
        "gds.google.com",
        "ogs.google.com",
        "support.google.com",
        "about.google",
        "safety.google",
        "google.com",
        "www.google.com",
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com",
        "youtu.be",
        "www.youtube-nocookie.com",
        "youtube-nocookie.com"
    )

    private val regionalGoogleAuthHostRegex =
        Regex("^(?:accounts|www|consent|myaccount)\\.google\\.(?:[a-z]{2}|co\\.[a-z]{2}|com\\.[a-z]{2})$")

    private fun parseHttpsUri(rawUrl: String?): URI? {
        if (rawUrl.isNullOrBlank() || rawUrl.length > 4096) return null
        val uri = runCatching { URI(rawUrl.trim()) }.getOrNull() ?: return null
        if (!uri.scheme.equals("https", ignoreCase = true)) return null
        // Reject userinfo (`https://accounts.google.com@evil.com`) and missing host
        if (uri.userInfo != null || uri.rawUserInfo != null) return null
        val host = uri.host?.lowercase()?.takeIf { it.isNotBlank() } ?: return null
        // Reject control characters or whitespace smuggling
        if (host.any { it <= ' ' || it == '@' || it == '\\' }) return null
        return uri
    }

    fun isAuthOrConsentUrl(rawUrl: String?): Boolean {
        val uri = parseHttpsUri(rawUrl) ?: return false
        val host = uri.host.lowercase()
        if (host in authHosts || regionalGoogleAuthHostRegex.matches(host)) return true
        val lowerPath = (uri.rawPath.orEmpty() + "?" + uri.rawQuery.orEmpty()).lowercase()
        if (host == "google.com" || host.endsWith(".google.com") ||
            host == "youtube.com" || host.endsWith(".youtube.com")
        ) {
            return authPathHints.any { lowerPath.contains(it) }
        }
        return false
    }

    /**
     * Detects Google/YouTube Terms of Service, Privacy Policy, and Help pages that must NEVER
     * hijack the 16:9 embedded video player viewport. HTTPS-only.
     */
    fun isPolicyOrHelpUrl(rawUrl: String?): Boolean {
        val uri = parseHttpsUri(rawUrl) ?: return false
        val host = uri.host.lowercase()
        if (host in policyOrHelpHosts) return true
        val lowerPath = uri.rawPath.orEmpty().lowercase()
        if (host == "google.com" || host.endsWith(".google.com") ||
            host == "youtube.com" || host.endsWith(".youtube.com") ||
            host == "youtube-nocookie.com" || host.endsWith(".youtube-nocookie.com")
        ) {
            return policyPathHints.any { lowerPath.contains(it) }
        }
        return false
    }

    /**
     * Returns true only for HTTPS YouTube video playback hosts that are neither auth nor policy/help pages.
     */
    fun isAllowedVideoPlayerUrl(rawUrl: String?): Boolean {
        if (isAuthOrConsentUrl(rawUrl) || isPolicyOrHelpUrl(rawUrl)) return false
        val uri = parseHttpsUri(rawUrl) ?: return false
        val host = uri.host.lowercase()
        return host in videoPlayerHosts
    }

    /**
     * Strict allowlist for the in-app WebYouTube tab (which carries a JS bridge and cookies):
     * blocks arbitrary third-party websites, phishing pages, and cleartext HTTP from loading.
     */
    fun isTrustedWebYouTubeUrl(rawUrl: String?): Boolean {
        val uri = parseHttpsUri(rawUrl) ?: return false
        val host = uri.host.lowercase()
        return host in webYouTubeHosts
    }

    /**
     * Strict allowlist for the full-screen Google/YouTube Auth Browser overlay:
     * prevents open redirects or phishing domains from rendering under the app's lock header.
     */
    fun isTrustedAuthBrowserUrl(rawUrl: String?): Boolean {
        val uri = parseHttpsUri(rawUrl) ?: return false
        val host = uri.host.lowercase()
        return host in trustedAuthBrowserHosts || regionalGoogleAuthHostRegex.matches(host)
    }

    fun sanitizeAuthBrowserUrl(rawUrl: String?): String {
        return if (isTrustedAuthBrowserUrl(rawUrl)) {
            rawUrl!!.trim()
        } else {
            DEFAULT_YOUTUBE_WEB_SIGNIN_URL
        }
    }

    fun isReturnedToYouTubeContent(rawUrl: String?): Boolean {
        val uri = parseHttpsUri(rawUrl) ?: return false
        val host = uri.host.lowercase()
        if (isAuthOrConsentUrl(rawUrl) || isPolicyOrHelpUrl(rawUrl)) return false
        return host == "m.youtube.com" || host == "www.youtube.com" || host == "youtube.com"
    }
}

/**
 * Full-screen edge-to-edge web browser interface dedicated to Google/YouTube Sign-In & Terms.
 * - Shares cookies cleanly with ShieldedVideoWebView & WebYouTubeScreen via CookieManager.
 * - Exposes ZERO custom JavaScript interfaces for maximum security during authentication.
 * - Includes Back, Reload, Open in External Browser, and Done controls.
 */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun FullScreenAuthBrowserOverlay(
    initialUrl: String,
    onClose: (signedInOrDone: Boolean) -> Unit,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val latestOnClose by rememberUpdatedState(onClose)

    val mainHandler = remember { Handler(Looper.getMainLooper()) }
    var webViewRef by remember { mutableStateOf<WebView?>(null) }
    val safeInitialUrl = remember(initialUrl) { AuthUrlMatcher.sanitizeAuthBrowserUrl(initialUrl) }
    var currentUrl by remember(safeInitialUrl) { mutableStateOf(safeInitialUrl) }
    var pageTitle by remember { mutableStateOf("") }
    var pageProgress by remember { mutableIntStateOf(0) }
    var canGoBack by remember { mutableStateOf(false) }
    var reachedYouTubeAfterAuth by remember { mutableStateOf(false) }
    var recoveryKey by remember { mutableIntStateOf(0) }
    var autoRecoveryAttempts by remember { mutableIntStateOf(0) }
    var rendererCrashed by remember { mutableStateOf(false) }
    var isRecoveringRenderer by remember { mutableStateOf(false) }
    var isWaitingHandoff by remember {
        mutableStateOf(WebViewStabilityHelper.remainingTeardownCooldownMs() > 0L)
    }
    var hasNetworkError by remember { mutableStateOf(false) }
    var isDisposed by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        val waitMs = WebViewStabilityHelper.remainingTeardownCooldownMs()
        if (waitMs > 0L) {
            delay(waitMs)
        }
        isWaitingHandoff = false
    }

    fun destroyWebViewSafely(view: WebView?) {
        WebViewStabilityHelper.destroyLiveWebView(view)
    }

    fun finishAndFlush(completed: Boolean) {
        runCatching { CookieManager.getInstance().flush() }
        latestOnClose(completed)
    }

    BackHandler {
        val wv = webViewRef
        if (wv != null && wv.canGoBack()) {
            wv.goBack()
        } else {
            finishAndFlush(reachedYouTubeAfterAuth)
        }
    }

    LaunchedEffect(reachedYouTubeAfterAuth) {
        if (reachedYouTubeAfterAuth) {
            val pollDelays = listOf(750L, 950L, 1100L)
            for (waitMs in pollDelays) {
                runCatching { CookieManager.getInstance().flush() }
                delay(waitMs)
                if (GoogleYouTubeAuthManager.hasActiveWebYouTubeSession()) {
                    finishAndFlush(true)
                    break
                }
            }
        }
    }

    DisposableEffect(Unit) {
        onDispose {
            isDisposed = true
            mainHandler.removeCallbacksAndMessages(null)
            runCatching { CookieManager.getInstance().flush() }
            destroyWebViewSafely(webViewRef)
            webViewRef = null
        }
    }

    Surface(
        modifier = modifier
            .fillMaxSize()
            .testTag("fullscreen_auth_browser_overlay"),
        color = MaterialTheme.colorScheme.background
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
        ) {
            // Slim read-only security & page title header (all interactive buttons sit at the bottom for one-handed reach)
            Surface(
                color = MaterialTheme.colorScheme.surface,
                tonalElevation = 2.dp
            ) {
                Column(modifier = Modifier.fillMaxWidth()) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Lock,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.secondary,
                            modifier = Modifier.size(14.dp)
                        )
                        Text(
                            text = pageTitle.ifBlank { stringResource(R.string.auth_browser_title) },
                            style = MaterialTheme.typography.titleSmall,
                            color = MaterialTheme.colorScheme.onSurface,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f)
                        )
                        val hostLabel = remember(currentUrl) {
                            runCatching { Uri.parse(currentUrl).host }.getOrNull() ?: currentUrl
                        }
                        Text(
                            text = hostLabel,
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }

                    if (pageProgress in 1..99) {
                        LinearProgressIndicator(
                            progress = { pageProgress / 100f },
                            modifier = Modifier.fillMaxWidth(),
                            color = MaterialTheme.colorScheme.primary,
                            trackColor = MaterialTheme.colorScheme.surfaceVariant
                        )
                    }
                }
            }

            // Full-Screen Web Browser Viewport
            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth(),
                contentAlignment = Alignment.Center
            ) {
                if (!rendererCrashed && !isRecoveringRenderer && !isWaitingHandoff) {
                    key(recoveryKey) {
                        AndroidView(
                            modifier = Modifier.fillMaxSize(),
                            onRelease = { view ->
                                destroyWebViewSafely(view)
                                if (webViewRef === view) {
                                    webViewRef = null
                                }
                            },
                            factory = { ctx ->
                                WebViewStabilityHelper.prepareMemoryForWebView(ctx)
                                WebView(ctx).apply {
                                    layoutParams = ViewGroup.LayoutParams(
                                        ViewGroup.LayoutParams.MATCH_PARENT,
                                        ViewGroup.LayoutParams.MATCH_PARENT
                                    )
                                    WebViewStabilityHelper.applyStableWebViewConfig(this, isVideoSurface = false)
                                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                                        setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
                                    }

                                    val cookieManager = CookieManager.getInstance()
                                    cookieManager.setAcceptCookie(true)
                                    cookieManager.setAcceptThirdPartyCookies(this, true)

                            settings.apply {
                                javaScriptEnabled = true
                                domStorageEnabled = true
                                useWideViewPort = true
                                loadWithOverviewMode = true
                                setSupportZoom(true)
                                builtInZoomControls = true
                                displayZoomControls = false
                                cacheMode = WebSettings.LOAD_DEFAULT
                                allowFileAccess = false
                                allowContentAccess = false
                                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                                // Strip WebView token so Google renders full modern mobile browser login
                                userAgentString = userAgentString
                                    .replace("; wv", "")
                                    .replace(Regex("Version/\\d+\\.\\d+\\s"), "")
                            }

                            webViewClient = object : WebViewClient() {
                                override fun shouldOverrideUrlLoading(
                                    view: WebView?,
                                    request: WebResourceRequest?
                                ): Boolean {
                                    val url = request?.url?.toString() ?: return true
                                    // Security: allow ONLY verified HTTPS Google/YouTube auth & account hosts
                                    if (!AuthUrlMatcher.isTrustedAuthBrowserUrl(url)) {
                                        return true
                                    }
                                    currentUrl = url
                                    return false
                                }

                                override fun onReceivedSslError(
                                    view: WebView?,
                                    handler: SslErrorHandler?,
                                    error: SslError?
                                ) {
                                    // Strictly fail closed on invalid TLS certificates (never call proceed())
                                    handler?.cancel()
                                    pageProgress = 0
                                    hasNetworkError = true
                                }

                                override fun onReceivedError(
                                    view: WebView?,
                                    request: WebResourceRequest?,
                                    error: WebResourceError?
                                ) {
                                    super.onReceivedError(view, request, error)
                                    if (request?.isForMainFrame == true) {
                                        pageProgress = 0
                                        hasNetworkError = true
                                    }
                                }

                                override fun onPageFinished(view: WebView?, url: String?) {
                                    super.onPageFinished(view, url)
                                    autoRecoveryAttempts = 0
                                    if (url != null) {
                                        currentUrl = url
                                        if (AuthUrlMatcher.isReturnedToYouTubeContent(url)) {
                                            reachedYouTubeAfterAuth = true
                                        }
                                    }
                                    pageTitle = view?.title.orEmpty()
                                    canGoBack = view?.canGoBack() == true
                                    runCatching { CookieManager.getInstance().flush() }
                                }

                                override fun doUpdateVisitedHistory(
                                    view: WebView?,
                                    url: String?,
                                    isReload: Boolean
                                ) {
                                    super.doUpdateVisitedHistory(view, url, isReload)
                                    if (url != null) {
                                        currentUrl = url
                                        if (AuthUrlMatcher.isReturnedToYouTubeContent(url)) {
                                            reachedYouTubeAfterAuth = true
                                        }
                                    }
                                    canGoBack = view?.canGoBack() == true
                                }

                                override fun onRenderProcessGone(
                                    view: WebView?,
                                    detail: RenderProcessGoneDetail?
                                ): Boolean {
                                    runCatching { CookieManager.getInstance().flush() }
                                    WebViewStabilityHelper.recordRendererCrash()
                                    WebViewStabilityHelper.destroyAfterRendererGone(view, mainHandler)
                                    if (webViewRef === view) {
                                        webViewRef = null
                                    }
                                    pageProgress = 0
                                    val maxRetries = WebViewStabilityHelper.maxAutoRecoveryAttempts()
                                    if (autoRecoveryAttempts < maxRetries) {
                                        autoRecoveryAttempts += 1
                                        isRecoveringRenderer = true
                                        val backoffMs = WebViewStabilityHelper.computeRecoveryDelayMs(autoRecoveryAttempts)
                                        mainHandler.postDelayed({
                                            if (!isDisposed) {
                                                isRecoveringRenderer = false
                                                recoveryKey += 1
                                            }
                                        }, backoffMs)
                                    } else {
                                        isRecoveringRenderer = false
                                        rendererCrashed = true
                                    }
                                    return true
                                }
                            }

                            webChromeClient = object : WebChromeClient() {
                                override fun onProgressChanged(view: WebView?, newProgress: Int) {
                                    pageProgress = newProgress
                                }

                                override fun onReceivedTitle(view: WebView?, title: String?) {
                                    if (!title.isNullOrBlank()) {
                                        pageTitle = title
                                    }
                                }
                            }

                            webViewRef = this
                            val safeUrl = AuthUrlMatcher.sanitizeAuthBrowserUrl(currentUrl.ifBlank { safeInitialUrl })
                            loadUrl(safeUrl)
                                }
                            }
                        )
                    }
                } else if (rendererCrashed) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                        modifier = Modifier.padding(24.dp)
                    ) {
                        Text(
                            text = stringResource(R.string.error_network),
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Button(
                                onClick = {
                                    autoRecoveryAttempts = 0
                                    rendererCrashed = false
                                    isRecoveringRenderer = false
                                    hasNetworkError = false
                                    recoveryKey += 1
                                },
                                modifier = Modifier.testTag("auth_browser_renderer_retry_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.Refresh,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(text = stringResource(R.string.action_retry))
                            }
                            Button(
                                onClick = {
                                    val target = AuthUrlMatcher.sanitizeAuthBrowserUrl(currentUrl.ifBlank { safeInitialUrl })
                                    runCatching {
                                        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(target)).apply {
                                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                        }
                                        context.startActivity(intent)
                                    }
                                },
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = MaterialTheme.colorScheme.secondary
                                ),
                                modifier = Modifier.testTag("auth_browser_renderer_external_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.OpenInBrowser,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(text = stringResource(R.string.auth_browser_open_external))
                            }
                        }
                    }
                }

                if (hasNetworkError && !rendererCrashed) {
                    Surface(
                        modifier = Modifier.fillMaxSize(),
                        color = MaterialTheme.colorScheme.background
                    ) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterVertically),
                            modifier = Modifier
                                .fillMaxSize()
                                .padding(24.dp)
                        ) {
                            Text(
                                text = stringResource(R.string.error_network),
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Button(
                                onClick = {
                                    hasNetworkError = false
                                    val target = AuthUrlMatcher.sanitizeAuthBrowserUrl(currentUrl.ifBlank { safeInitialUrl })
                                    webViewRef?.loadUrl(target) ?: run { recoveryKey += 1 }
                                },
                                modifier = Modifier.testTag("auth_browser_network_retry_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.Refresh,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(text = stringResource(R.string.action_retry))
                            }
                        }
                    }
                }
            }

            // One-Handed Bottom Controls Bar
            Surface(
                color = MaterialTheme.colorScheme.surface,
                tonalElevation = 4.dp
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 8.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        GlassIconButton(
                            icon = Icons.Filled.Close,
                            contentDescription = stringResource(R.string.action_close),
                            onClick = { finishAndFlush(true) },
                            tileSize = 36.dp,
                            iconSize = 19.dp,
                            modifier = Modifier.testTag("auth_browser_close_button")
                        )
                        if (canGoBack) {
                            GlassIconButton(
                                icon = Icons.AutoMirrored.Filled.ArrowBack,
                                contentDescription = stringResource(R.string.action_back),
                                onClick = { webViewRef?.goBack() },
                                tileSize = 36.dp,
                                iconSize = 19.dp,
                                modifier = Modifier.testTag("auth_browser_back_button")
                            )
                        }
                        GlassIconButton(
                            icon = Icons.Filled.Refresh,
                            contentDescription = stringResource(R.string.web_yt_reload),
                            onClick = { webViewRef?.reload() },
                            tileSize = 36.dp,
                            iconSize = 19.dp,
                            modifier = Modifier.testTag("auth_browser_reload_button")
                        )
                        GlassIconButton(
                            icon = Icons.Filled.OpenInBrowser,
                            contentDescription = stringResource(R.string.auth_browser_open_external),
                            onClick = {
                                if (AuthUrlMatcher.isTrustedAuthBrowserUrl(currentUrl)) {
                                    runCatching {
                                        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(currentUrl)).apply {
                                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                        }
                                        context.startActivity(intent)
                                    }
                                }
                            },
                            tileSize = 36.dp,
                            iconSize = 19.dp,
                            modifier = Modifier.testTag("auth_browser_external_button")
                        )
                    }

                    Button(
                        onClick = { finishAndFlush(true) },
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = if (reachedYouTubeAfterAuth) {
                                MaterialTheme.colorScheme.secondary
                            } else {
                                MaterialTheme.colorScheme.primary
                            }
                        ),
                        modifier = Modifier.testTag("auth_browser_done_button")
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Check,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(modifier = Modifier.width(4.dp))
                        Text(
                            text = stringResource(R.string.auth_browser_done),
                            style = MaterialTheme.typography.labelLarge
                        )
                    }
                }
            }
        }
    }
}
