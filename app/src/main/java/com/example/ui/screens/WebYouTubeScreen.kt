package com.example.ui.screens

import android.annotation.SuppressLint
import android.graphics.Color
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.ViewGroup
import android.graphics.Bitmap
import android.net.http.SslError
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.SslErrorHandler
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.OpenInNew
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Shield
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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.example.R
import com.example.data.prefs.ShieldSettings
import com.example.player.AdBlockerEngine
import com.example.player.YouTubeUrlParser
import com.example.ui.components.AuthUrlMatcher
import com.example.ui.components.GlassIconButton
import com.example.util.WebViewStabilityHelper

private class WebTabJsBridge(
    private val isTrustedOrigin: () -> Boolean,
    private val onBlocked: () -> Unit
) {
    @JavascriptInterface
    fun onCosmeticAdSkipped() {
        if (!isTrustedOrigin()) return
        onBlocked()
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun WebYouTubeScreen(
    shieldSettings: ShieldSettings,
    sessionBlockedCount: Int,
    reloadSignalCounter: Int,
    isActive: Boolean = true,
    isOnline: Boolean = true,
    onAdBlocked: () -> Unit,
    onOpenFullScreenAuthBrowser: (String) -> Unit,
    onOpenInCleanPlayer: (String) -> Unit,
    onEnterFullscreen: (View, WebChromeClient.CustomViewCallback) -> Unit,
    onExitFullscreen: () -> Unit,
    modifier: Modifier = Modifier
) {
    val latestSettings by rememberUpdatedState(shieldSettings)
    val latestOnAdBlocked by rememberUpdatedState(onAdBlocked)
    val latestOnOpenAuthBrowser by rememberUpdatedState(onOpenFullScreenAuthBrowser)
    val latestOnEnterFs by rememberUpdatedState(onEnterFullscreen)
    val latestOnExitFs by rememberUpdatedState(onExitFullscreen)

    val mainHandler = remember { Handler(Looper.getMainLooper()) }
    var webViewRef by remember { mutableStateOf<WebView?>(null) }
    var canGoBack by remember { mutableStateOf(false) }
    var pageProgress by remember { mutableIntStateOf(0) }
    var detectedVideoId by remember { mutableStateOf<String?>(null) }
    var lastLoadedUrl by remember { mutableStateOf("https://m.youtube.com") }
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
            kotlinx.coroutines.delay(waitMs)
        }
        isWaitingHandoff = false
    }

    val lifecycleOwner = LocalLifecycleOwner.current

    fun destroyWebViewSafely(view: WebView?) {
        WebViewStabilityHelper.destroyLiveWebView(view, "PurePlayBridge")
    }

    BackHandler(enabled = canGoBack) {
        webViewRef?.goBack()
    }

    LaunchedEffect(isActive, webViewRef) {
        val wv = webViewRef ?: return@LaunchedEffect
        runCatching {
            if (isActive) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    // Never waive shared Chromium renderer priority while active in foreground
                    wv.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
                }
                wv.onResume()
            } else {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    wv.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_BOUND, false)
                }
                wv.onPause()
            }
        }
    }

    LaunchedEffect(reloadSignalCounter) {
        if (reloadSignalCounter > 0) {
            hasNetworkError = false
            webViewRef?.reload()
        }
    }

    LaunchedEffect(isOnline) {
        if (isOnline && hasNetworkError && !rendererCrashed) {
            hasNetworkError = false
            webViewRef?.loadUrl(lastLoadedUrl)
        }
    }

    // Key ONLY on cosmetic filter flags so ad-counter updates never re-inject scripts
    LaunchedEffect(
        shieldSettings.cosmeticFilterEnabled,
        shieldSettings.hideShorts,
        shieldSettings.focusMode,
        shieldSettings.ecoModeEnabled,
        webViewRef
    ) {
        val wv = webViewRef ?: return@LaunchedEffect
        if (rendererCrashed) return@LaunchedEffect
        val js = AdBlockerEngine.buildCosmeticFilterJs(shieldSettings)
        WebViewStabilityHelper.safeEvaluateJs(wv, js)
    }

    DisposableEffect(lifecycleOwner, webViewRef) {
        val observer = LifecycleEventObserver { _, event ->
            val wv = webViewRef ?: return@LifecycleEventObserver
            when (event) {
                Lifecycle.Event.ON_STOP -> runCatching {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        wv.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_BOUND, true)
                    }
                    wv.onPause()
                }
                Lifecycle.Event.ON_START -> if (isActive) runCatching {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        wv.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
                    }
                    wv.onResume()
                }
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
        }
    }

    DisposableEffect(Unit) {
        onDispose {
            isDisposed = true
            mainHandler.removeCallbacksAndMessages(null)
            destroyWebViewSafely(webViewRef)
            webViewRef = null
        }
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            .testTag("web_youtube_screen")
    ) {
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
                        factory = { context ->
                            WebViewStabilityHelper.prepareMemoryForWebView(context)
                            WebView(context).apply {
                                layoutParams = ViewGroup.LayoutParams(
                                    ViewGroup.LayoutParams.MATCH_PARENT,
                                    ViewGroup.LayoutParams.MATCH_PARENT
                                )
                                setBackgroundColor(Color.parseColor("#060C18"))
                                WebViewStabilityHelper.applyStableWebViewConfig(this, isVideoSurface = true)
                                WebViewStabilityHelper.installDocumentStartRendererGuard(this)
                                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                                    setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
                                }
                                val cookieManager = CookieManager.getInstance()
                                cookieManager.setAcceptCookie(true)
                                cookieManager.setAcceptThirdPartyCookies(this, true)
                                runCatching {
                                    cookieManager.setCookie("https://www.youtube.com", "CONSENT=YES+cb; Path=/; Secure")
                                    cookieManager.setCookie("https://m.youtube.com", "CONSENT=YES+cb; Path=/; Secure")
                                }

                        settings.apply {
                            javaScriptEnabled = true
                            domStorageEnabled = true
                            mediaPlaybackRequiresUserGesture = false
                            useWideViewPort = true
                            loadWithOverviewMode = true
                            setSupportMultipleWindows(false)
                            javaScriptCanOpenWindowsAutomatically = false
                            cacheMode = WebSettings.LOAD_DEFAULT
                            allowFileAccess = false
                            allowContentAccess = false
                            setGeolocationEnabled(false)
                            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                            userAgentString = userAgentString
                                .replace("; wv", "")
                                .replace(Regex("Version/\\d+\\.\\d+\\s"), "")
                        }
                        WebViewStabilityHelper.applySecurityHardening(this)

                        val activeTabTrusted = java.util.concurrent.atomic.AtomicBoolean(false)
                        addJavascriptInterface(
                            WebTabJsBridge(
                                isTrustedOrigin = { activeTabTrusted.get() },
                                onBlocked = { post { latestOnAdBlocked() } }
                            ),
                            "PurePlayBridge"
                        )

                        webViewClient = object : WebViewClient() {
                            override fun shouldOverrideUrlLoading(
                                view: WebView?,
                                request: WebResourceRequest?
                            ): Boolean {
                                val url = request?.url?.toString() ?: return true
                                // Enforce HTTPS-only navigation inside bridged WebView
                                if (!url.startsWith("https://", ignoreCase = true)) {
                                    return true
                                }
                                if (AuthUrlMatcher.isAuthOrConsentUrl(url)) {
                                    view?.post { latestOnOpenAuthBrowser(url) }
                                    return true
                                }
                                // Block arbitrary third-party sites from loading inside the bridged YouTube WebView
                                if (request.isForMainFrame && !AuthUrlMatcher.isTrustedWebYouTubeUrl(url)) {
                                    return true
                                }
                                return false
                            }

                            override fun onReceivedSslError(
                                view: WebView?,
                                handler: SslErrorHandler?,
                                error: SslError?
                            ) {
                                // Strictly fail closed on TLS/certificate errors
                                handler?.cancel()
                                activeTabTrusted.set(false)
                                pageProgress = 0
                                hasNetworkError = true
                            }

                            private var earlyGuardPageUrl: String? = null

                            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                                super.onPageStarted(view, url, favicon)
                                val trusted = AuthUrlMatcher.isTrustedWebYouTubeUrl(url)
                                activeTabTrusted.set(trusted)
                                earlyGuardPageUrl = null
                                if (view != null && trusted) {
                                    val guardJs = WebViewStabilityHelper.buildLowMemoryRendererGuardJs(
                                        constrainVideoQuality = WebViewStabilityHelper.shouldConstrainSoftwareVideoResolution()
                                    )
                                    WebViewStabilityHelper.safeEvaluateJs(view, guardJs)
                                }
                            }

                            override fun onLoadResource(view: WebView?, url: String?) {
                                super.onLoadResource(view, url)
                                if (view != null && activeTabTrusted.get()) {
                                    val pageUrl = view.url
                                    if (!pageUrl.isNullOrBlank() && pageUrl != earlyGuardPageUrl &&
                                        AuthUrlMatcher.isTrustedWebYouTubeUrl(pageUrl)
                                    ) {
                                        earlyGuardPageUrl = pageUrl
                                        val guardJs = WebViewStabilityHelper.buildLowMemoryRendererGuardJs(
                                            constrainVideoQuality = WebViewStabilityHelper.shouldConstrainSoftwareVideoResolution()
                                        )
                                        WebViewStabilityHelper.safeEvaluateJs(view, guardJs)
                                    }
                                }
                            }

                            override fun shouldInterceptRequest(
                                view: WebView?,
                                request: WebResourceRequest?
                            ): WebResourceResponse? {
                                val url = request?.url?.toString() ?: return null
                                if (AdBlockerEngine.shouldBlockUrl(url, latestSettings)) {
                                    view?.post { latestOnAdBlocked() }
                                    return AdBlockerEngine.createEmptyResponse()
                                }
                                if (WebViewStabilityHelper.shouldBlockResourceForStability(url)) {
                                    return AdBlockerEngine.createEmptyResponse()
                                }
                                return super.shouldInterceptRequest(view, request)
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

                            private var lastInjectedUrl: String? = null
                            private var lastInjectedTimeMs: Long = 0L

                            private fun applyTabScriptsOnce(view: WebView, url: String?) {
                                val now = android.os.SystemClock.elapsedRealtime()
                                if (url == lastInjectedUrl && now - lastInjectedTimeMs < 350L) return
                                lastInjectedUrl = url
                                lastInjectedTimeMs = now
                                val js = AdBlockerEngine.buildCosmeticFilterJs(latestSettings)
                                WebViewStabilityHelper.safeEvaluateJs(view, js)
                                val guardJs = WebViewStabilityHelper.buildLowMemoryRendererGuardJs(
                                    constrainVideoQuality = WebViewStabilityHelper.shouldConstrainSoftwareVideoResolution()
                                )
                                WebViewStabilityHelper.safeEvaluateJs(view, guardJs)
                            }

                            override fun onPageFinished(view: WebView?, url: String?) {
                                super.onPageFinished(view, url)
                                autoRecoveryAttempts = 0
                                val trusted = AuthUrlMatcher.isTrustedWebYouTubeUrl(url)
                                activeTabTrusted.set(trusted)
                                if (trusted && !url.isNullOrBlank()) {
                                    lastLoadedUrl = url
                                }
                                canGoBack = view?.canGoBack() == true
                                detectedVideoId = if (trusted) YouTubeUrlParser.extractVideoId(url) else null
                                if (view != null && trusted) {
                                    applyTabScriptsOnce(view, url)
                                }
                            }

                            override fun doUpdateVisitedHistory(
                                view: WebView?,
                                url: String?,
                                isReload: Boolean
                            ) {
                                super.doUpdateVisitedHistory(view, url, isReload)
                                val trusted = AuthUrlMatcher.isTrustedWebYouTubeUrl(url)
                                activeTabTrusted.set(trusted)
                                if (trusted && !url.isNullOrBlank()) {
                                    lastLoadedUrl = url
                                }
                                canGoBack = view?.canGoBack() == true
                                detectedVideoId = if (trusted) YouTubeUrlParser.extractVideoId(url) else null
                                if (view != null && trusted) {
                                    applyTabScriptsOnce(view, url)
                                }
                            }

                            override fun onRenderProcessGone(
                                view: WebView?,
                                detail: RenderProcessGoneDetail?
                            ): Boolean {
                                WebViewStabilityHelper.recordRendererCrash()
                                WebViewStabilityHelper.destroyAfterRendererGone(view, mainHandler, "PurePlayBridge")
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
                            override fun getDefaultVideoPoster(): Bitmap {
                                return WebViewStabilityHelper.createSafeDefaultVideoPoster()
                            }
                            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                                pageProgress = newProgress
                            }

                            override fun onShowCustomView(
                                view: View?,
                                callback: CustomViewCallback?
                            ) {
                                if (view != null && callback != null) {
                                    latestOnEnterFs(view, callback)
                                }
                            }

                            override fun onHideCustomView() {
                                latestOnExitFs()
                            }
                        }

                        webViewRef = this
                        loadUrl(lastLoadedUrl)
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
                    Button(
                        onClick = {
                            autoRecoveryAttempts = 0
                            rendererCrashed = false
                            isRecoveringRenderer = false
                            hasNetworkError = false
                            recoveryKey += 1
                        },
                        modifier = Modifier.testTag("web_yt_renderer_retry_button")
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
                            color = MaterialTheme.colorScheme.onBackground
                        )
                        Button(
                            onClick = {
                                hasNetworkError = false
                                webViewRef?.loadUrl(lastLoadedUrl) ?: run { recoveryKey += 1 }
                            },
                            modifier = Modifier.testTag("web_yt_network_retry_button")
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

        // One-Handed Bottom Browser Controls Bar (easy thumb reach right above bottom navigation)
        Surface(
            color = MaterialTheme.colorScheme.surface,
            tonalElevation = 3.dp
        ) {
            Column(modifier = Modifier.fillMaxWidth()) {
                if (pageProgress in 1..99) {
                    LinearProgressIndicator(
                        progress = { pageProgress / 100f },
                        modifier = Modifier.fillMaxWidth(),
                        color = MaterialTheme.colorScheme.primary,
                        trackColor = MaterialTheme.colorScheme.surfaceVariant
                    )
                }

                AnimatedVisibility(visible = detectedVideoId != null) {
                    val vid = detectedVideoId
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 12.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.End
                    ) {
                        Button(
                            onClick = {
                                if (vid != null) {
                                    webViewRef?.evaluateJavascript(
                                        "(function(){ var v=document.querySelector('video'); if(v) v.pause(); })();",
                                        null
                                    )
                                    onOpenInCleanPlayer(vid)
                                }
                            },
                            colors = ButtonDefaults.buttonColors(
                                containerColor = MaterialTheme.colorScheme.primary
                            ),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.testTag("web_yt_open_clean_player")
                        ) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Filled.OpenInNew,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp)
                            )
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(
                                text = stringResource(R.string.web_yt_extract_clean),
                                style = MaterialTheme.typography.labelLarge
                            )
                        }
                    }
                }

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 6.dp, vertical = 5.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    GlassIconButton(
                        icon = Icons.AutoMirrored.Filled.ArrowBack,
                        contentDescription = stringResource(R.string.web_yt_back),
                        onClick = { if (webViewRef?.canGoBack() == true) webViewRef?.goBack() },
                        enabled = canGoBack,
                        tileSize = 36.dp,
                        iconSize = 19.dp,
                        modifier = Modifier.testTag("web_yt_back_button")
                    )
                    GlassIconButton(
                        icon = Icons.Filled.Home,
                        contentDescription = stringResource(R.string.web_yt_home),
                        onClick = { webViewRef?.loadUrl("https://m.youtube.com") },
                        tileSize = 36.dp,
                        iconSize = 19.dp,
                        modifier = Modifier.testTag("web_yt_home_button")
                    )
                    GlassIconButton(
                        icon = Icons.Filled.Refresh,
                        contentDescription = stringResource(R.string.web_yt_reload),
                        onClick = { webViewRef?.reload() },
                        tileSize = 36.dp,
                        iconSize = 19.dp,
                        modifier = Modifier.testTag("web_yt_reload_button")
                    )
                }
            }
        }
    }
}
