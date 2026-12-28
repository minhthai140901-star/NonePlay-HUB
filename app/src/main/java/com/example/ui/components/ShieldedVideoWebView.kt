package com.example.ui.components

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.Message
import android.view.MotionEvent
import android.view.ScaleGestureDetector
import android.view.VelocityTracker
import android.view.View
import android.view.ViewConfiguration
import android.view.ViewGroup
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
import android.widget.FrameLayout
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.FastForward
import androidx.compose.material.icons.filled.FastRewind
import androidx.compose.material.icons.filled.Fullscreen
import androidx.compose.material.icons.filled.FullscreenExit
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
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
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.example.R
import com.example.data.prefs.ShieldSettings
import com.example.player.AdBlockerEngine
import com.example.player.YouTubeUrlParser
import com.example.ui.PlayerMode
import com.example.ui.SeekCommand
import com.example.util.WebViewStabilityHelper
import kotlin.math.abs
import kotlin.math.roundToInt

private sealed interface GestureHudState {
    data object Idle : GestureHudState
    data class Seeking(val deltaSeconds: Int) : GestureHudState
    data object SwipeUpFullscreen : GestureHudState
    data object SwipeDownShrink : GestureHudState
    data class PinchZoom(val fillScreen: Boolean) : GestureHudState
}

/**
 * Lightweight native FrameLayout wrapper around WebView that intercepts ONLY intentional swipes & pinches:
 * - Single taps pass straight through to WebView controls untouched.
 * - Horizontal drags scrub playback time smoothly (+/- seconds).
 * - Vertical drags stream live finger offset (dy) + release velocity for 1:1 bouncy shrink/zoom.
 * - 2-finger pinch smoothly zooms between 16:9 Fit and Fill/Fullscreen with spring release.
 */
private class PlayerGestureContainer(context: Context) : FrameLayout(context) {

    var gesturesEnabled: Boolean = true
    var onGestureHudChanged: ((GestureHudState) -> Unit)? = null
    var onCommitSeekSeconds: ((Int) -> Unit)? = null
    var onSwipeUpFullscreen: (() -> Unit)? = null
    var onSwipeDownShrink: (() -> Unit)? = null
    var onVerticalDragProgress: ((Float) -> Unit)? = null
    var onVerticalDragEnd: ((Float, Float) -> Unit)? = null
    var onPinchScaleLive: ((Float) -> Unit)? = null
    var onPinchScaleEnd: ((Float) -> Unit)? = null

    private val touchSlop = (ViewConfiguration.get(context).scaledTouchSlop * 1.5f).coerceAtLeast(22f)
    private val density = context.resources.displayMetrics.density
    private val verticalCommitPx = 56f * density
    private val pxPerSecond = 6f * density

    private var downX = 0f
    private var downY = 0f
    private var activeAxis = 0 // 0 = none, 1 = horizontal seek, 2 = vertical scale/minimize, 3 = pinch zoom
    private var pendingSeekSeconds = 0
    private var lastVerticalDir = 0 // -1 = up, 1 = down
    private var currentPinchScale = 1f
    private var velocityTracker: VelocityTracker? = null

    private val scaleDetector = ScaleGestureDetector(
        context,
        object : ScaleGestureDetector.SimpleOnScaleGestureListener() {
            override fun onScaleBegin(detector: ScaleGestureDetector): Boolean {
                if (!gesturesEnabled) return false
                activeAxis = 3
                currentPinchScale = 1f
                parent?.requestDisallowInterceptTouchEvent(true)
                return true
            }

            override fun onScale(detector: ScaleGestureDetector): Boolean {
                currentPinchScale = (currentPinchScale * detector.scaleFactor).coerceIn(0.76f, 1.55f)
                onPinchScaleLive?.invoke(currentPinchScale)
                if (currentPinchScale > 1.07f) {
                    onGestureHudChanged?.invoke(GestureHudState.PinchZoom(fillScreen = true))
                } else if (currentPinchScale < 0.93f) {
                    onGestureHudChanged?.invoke(GestureHudState.PinchZoom(fillScreen = false))
                }
                return true
            }

            override fun onScaleEnd(detector: ScaleGestureDetector) {
                val finalScale = currentPinchScale
                onPinchScaleEnd?.invoke(finalScale)
                currentPinchScale = 1f
                resetGesture()
            }
        }
    )

    override fun onInterceptTouchEvent(ev: MotionEvent): Boolean {
        if (!gesturesEnabled) return false
        if (ev.pointerCount >= 2) {
            scaleDetector.onTouchEvent(ev)
            if (scaleDetector.isInProgress) {
                activeAxis = 3
                parent?.requestDisallowInterceptTouchEvent(true)
                return true
            }
        }
        when (ev.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                downX = ev.rawX
                downY = ev.rawY
                activeAxis = 0
                pendingSeekSeconds = 0
                lastVerticalDir = 0
                velocityTracker?.recycle()
                velocityTracker = VelocityTracker.obtain().apply { addMovement(ev) }
                return false
            }
            MotionEvent.ACTION_MOVE -> {
                if (ev.pointerCount > 1) return false
                velocityTracker?.addMovement(ev)
                val dx = ev.rawX - downX
                val dy = ev.rawY - downY
                val absDx = abs(dx)
                val absDy = abs(dy)
                if (absDx > touchSlop && absDx > absDy * 1.25f) {
                    activeAxis = 1
                    parent?.requestDisallowInterceptTouchEvent(true)
                    return true
                } else if (absDy > touchSlop * 1.15f && absDy > absDx * 1.3f) {
                    activeAxis = 2
                    parent?.requestDisallowInterceptTouchEvent(true)
                    return true
                }
            }
            MotionEvent.ACTION_CANCEL, MotionEvent.ACTION_UP -> {
                activeAxis = 0
                velocityTracker?.recycle()
                velocityTracker = null
            }
        }
        return false
    }

    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(ev: MotionEvent): Boolean {
        if (activeAxis == 3 || ev.pointerCount >= 2) {
            scaleDetector.onTouchEvent(ev)
            if (ev.actionMasked == MotionEvent.ACTION_UP || ev.actionMasked == MotionEvent.ACTION_CANCEL) {
                if (activeAxis == 3) {
                    onPinchScaleEnd?.invoke(currentPinchScale)
                    currentPinchScale = 1f
                    resetGesture()
                }
            }
            return true
        }
        if (activeAxis == 0) return super.onTouchEvent(ev)
        velocityTracker?.addMovement(ev)
        when (ev.actionMasked) {
            MotionEvent.ACTION_MOVE -> {
                val dx = ev.rawX - downX
                val dy = ev.rawY - downY
                if (activeAxis == 1) {
                    val seconds = (dx / pxPerSecond).roundToInt().coerceIn(-180, 180)
                    if (seconds != pendingSeekSeconds) {
                        pendingSeekSeconds = seconds
                        onGestureHudChanged?.invoke(GestureHudState.Seeking(seconds))
                    }
                } else if (activeAxis == 2) {
                    onVerticalDragProgress?.invoke(dy)
                    if (dy < -verticalCommitPx * 0.55f) {
                        if (lastVerticalDir != -1) {
                            lastVerticalDir = -1
                            onGestureHudChanged?.invoke(GestureHudState.SwipeUpFullscreen)
                        }
                    } else if (dy > verticalCommitPx * 0.55f) {
                        if (lastVerticalDir != 1) {
                            lastVerticalDir = 1
                            onGestureHudChanged?.invoke(GestureHudState.SwipeDownShrink)
                        }
                    } else if (lastVerticalDir != 0) {
                        lastVerticalDir = 0
                        onGestureHudChanged?.invoke(GestureHudState.Idle)
                    }
                }
                return true
            }
            MotionEvent.ACTION_UP -> {
                val dy = ev.rawY - downY
                velocityTracker?.computeCurrentVelocity(1000)
                val velocityY = velocityTracker?.yVelocity ?: 0f
                if (activeAxis == 1 && pendingSeekSeconds != 0) {
                    onCommitSeekSeconds?.invoke(pendingSeekSeconds)
                } else if (activeAxis == 2) {
                    val handledByLiveDrag = onVerticalDragEnd != null
                    onVerticalDragEnd?.invoke(dy, velocityY)
                    if (!handledByLiveDrag) {
                        if (dy < -verticalCommitPx || velocityY < -900f) {
                            onSwipeUpFullscreen?.invoke()
                        } else if (dy > verticalCommitPx || velocityY > 900f) {
                            onSwipeDownShrink?.invoke()
                        }
                    }
                }
                resetGesture()
                return true
            }
            MotionEvent.ACTION_CANCEL -> {
                if (activeAxis == 2) {
                    onVerticalDragEnd?.invoke(0f, 0f)
                }
                resetGesture()
                return true
            }
        }
        return true
    }

    private fun resetGesture() {
        activeAxis = 0
        pendingSeekSeconds = 0
        lastVerticalDir = 0
        velocityTracker?.recycle()
        velocityTracker = null
        parent?.requestDisallowInterceptTouchEvent(false)
        onGestureHudChanged?.invoke(GestureHudState.Idle)
    }
}

internal class PurePlayJsBridge(
    private val isTrustedOrigin: () -> Boolean,
    private val onBlocked: () -> Unit,
    private val onEnded: () -> Unit,
    private val onPlaybackChanged: (Boolean) -> Unit,
    private val notifyEmbedRestricted: () -> Unit,
    private val notifyNeedsWebVerification: () -> Unit
) {
    @JavascriptInterface
    fun onCosmeticAdSkipped() {
        if (!isTrustedOrigin()) return
        onBlocked()
    }

    @JavascriptInterface
    fun onVideoEnded() {
        if (!isTrustedOrigin()) return
        onEnded()
    }

    @JavascriptInterface
    fun onPlaybackStateChanged(isPlaying: Boolean) {
        if (!isTrustedOrigin()) return
        onPlaybackChanged(isPlaying)
    }

    @JavascriptInterface
    fun onEmbedRestricted() {
        if (!isTrustedOrigin()) return
        notifyEmbedRestricted()
    }

    @JavascriptInterface
    fun onNeedsWebVerification() {
        if (!isTrustedOrigin()) return
        notifyNeedsWebVerification()
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun ShieldedVideoWebView(
    videoId: String,
    mode: PlayerMode,
    shieldSettings: ShieldSettings,
    playbackSpeed: Float,
    isLooping: Boolean,
    audioOnlyMode: Boolean,
    isFullscreen: Boolean,
    pureFocusMode: Boolean = false,
    videoFillMode: Boolean = false,
    gesturesEnabled: Boolean,
    pauseSignalCounter: Int,
    playPauseToggleCounter: Int,
    reloadSignalCounter: Int,
    seekCommand: SeekCommand,
    isOnline: Boolean = true,
    onAdBlocked: () -> Unit,
    onVideoEnded: () -> Unit,
    onPlaybackStateChanged: (Boolean) -> Unit,
    onOpenFullScreenAuthBrowser: (String) -> Unit,
    onAutoSwitchToCleanWeb: () -> Unit = {},
    onAutoFallbackToEmbed: () -> Unit = {},
    onGestureSeekSeconds: (Int) -> Unit,
    onSwipeUpFullscreen: () -> Unit,
    onSwipeDownShrink: () -> Unit,
    onVerticalDragProgress: ((Float) -> Unit)? = null,
    onVerticalDragEnd: ((Float, Float) -> Unit)? = null,
    onPinchScaleLive: ((Float) -> Unit)? = null,
    onPinchScaleEnd: ((Float) -> Unit)? = null,
    onEnterFullscreen: (View, WebChromeClient.CustomViewCallback) -> Unit,
    onExitFullscreen: () -> Unit,
    modifier: Modifier = Modifier
) {
    val latestSettings by rememberUpdatedState(shieldSettings)
    val latestSpeed by rememberUpdatedState(playbackSpeed)
    val latestLoop by rememberUpdatedState(isLooping)
    val latestAudioOnly by rememberUpdatedState(audioOnlyMode)
    val latestPureFocus by rememberUpdatedState(pureFocusMode)
    val latestVideoFill by rememberUpdatedState(videoFillMode)
    val latestVideoId by rememberUpdatedState(videoId)
    val latestMode by rememberUpdatedState(mode)
    val latestOnAdBlocked by rememberUpdatedState(onAdBlocked)
    val latestOnVideoEnded by rememberUpdatedState(onVideoEnded)
    val latestOnPlaybackChanged by rememberUpdatedState(onPlaybackStateChanged)
    val latestOnOpenAuthBrowser by rememberUpdatedState(onOpenFullScreenAuthBrowser)
    val latestOnAutoSwitchToCleanWeb by rememberUpdatedState(onAutoSwitchToCleanWeb)
    val latestOnAutoFallbackToEmbed by rememberUpdatedState(onAutoFallbackToEmbed)
    val latestOnGestureSeek by rememberUpdatedState(onGestureSeekSeconds)
    val latestOnSwipeUp by rememberUpdatedState(onSwipeUpFullscreen)
    val latestOnSwipeDown by rememberUpdatedState(onSwipeDownShrink)
    val latestOnVerticalDragProgress by rememberUpdatedState(onVerticalDragProgress)
    val latestOnVerticalDragEnd by rememberUpdatedState(onVerticalDragEnd)
    val latestOnPinchScaleLive by rememberUpdatedState(onPinchScaleLive)
    val latestOnPinchScaleEnd by rememberUpdatedState(onPinchScaleEnd)
    val latestOnEnterFs by rememberUpdatedState(onEnterFullscreen)
    val latestOnExitFs by rememberUpdatedState(onExitFullscreen)

    val lifecycleOwner = LocalLifecycleOwner.current
    val mainHandler = remember { Handler(Looper.getMainLooper()) }
    var webViewRef by remember { mutableStateOf<WebView?>(null) }
    var gestureContainerRef by remember { mutableStateOf<PlayerGestureContainer?>(null) }
    var isLoading by remember { mutableStateOf(true) }
    var hasLoadedPageOnce by remember { mutableStateOf(false) }
    var lastLoadedKey by remember { mutableStateOf("") }
    var lastFallbackVideoId by remember { mutableStateOf("") }
    var hudState by remember { mutableStateOf<GestureHudState>(GestureHudState.Idle) }
    var recoveryKey by remember { mutableIntStateOf(0) }
    var autoRecoveryAttempts by remember { mutableIntStateOf(0) }
    var rendererCrashed by remember { mutableStateOf(false) }
    var isRecoveringRenderer by remember { mutableStateOf(false) }
    var isWaitingHandoff by remember {
        mutableStateOf(WebViewStabilityHelper.remainingTeardownCooldownMs() > 0L)
    }
    var hasNetworkError by remember { mutableStateOf(false) }
    var needsWebVerification by remember { mutableStateOf(false) }
    var isDisposed by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        val waitMs = WebViewStabilityHelper.remainingTeardownCooldownMs()
        if (waitMs > 0L) {
            kotlinx.coroutines.delay(waitMs)
        }
        isWaitingHandoff = false
    }

    fun destroyWebViewSafely(view: WebView?) {
        WebViewStabilityHelper.destroyLiveWebView(view, "PurePlayBridge")
    }

    fun isDeviceAudioAudible(context: Context): Boolean {
        return runCatching {
            val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
            if (audioManager == null) true
            else audioManager.getStreamVolume(AudioManager.STREAM_MUSIC) > 0
        }.getOrDefault(true)
    }

    fun injectRuntimeEnhancements(
        view: WebView,
        modeForPage: PlayerMode,
        speed: Float,
        loop: Boolean,
        bgEnabled: Boolean,
        audioOnly: Boolean,
        pureFocus: Boolean,
        fillMode: Boolean
    ) {
        val clampedSpeed = speed.coerceIn(0.25f, 3.0f)
        val shouldAutoUnmute = isDeviceAudioAudible(view.context)
        val objectFitValue = if (fillMode) "cover" else "contain"
        val safeVideoIdForJs = latestVideoId.replace("'", "")

        val bgJs = if (bgEnabled) {
            """
            if (!window.__nonePlayBgHooked) {
              window.__nonePlayBgHooked = true;
              try {
                Object.defineProperty(document, 'hidden', { configurable: true, get: function() { return false; } });
                Object.defineProperty(document, 'webkitHidden', { configurable: true, get: function() { return false; } });
                Object.defineProperty(document, 'visibilityState', { configurable: true, get: function() { return 'visible'; } });
                document.addEventListener('visibilitychange', function(e) { e.stopImmediatePropagation(); }, true);
              } catch (e) {}
            }
            """.trimIndent()
        } else ""

        // Force edge-to-edge 100vw x 100vh framing so m.youtube.com & embed never shrink the video
        // into a tiny letterboxed rectangle with black side/bottom bars, and support 16:9 Fit / Fill toggle.
        val framingCss = if (modeForPage == PlayerMode.CLEAN_WEB) {
            "ytm-mobile-topbar-renderer, .mobile-topbar-header, ytm-pivot-bar-renderer, ytm-consent-bump-v2-renderer, ytm-mealbar-promo-renderer, ytm-promoted-sparkles-web-renderer, .watch-below-the-player, .open-app-button, ytm-app > .sticky-player-spacer { display: none !important; } html, body, ytm-app, ytm-watch { background: #000 !important; margin: 0 !important; padding: 0 !important; width: 100% !important; height: 100% !important; overflow: hidden !important; touch-action: manipulation !important; } #player-container-id, .player-container, #player, .player-size, #movie_player, .html5-video-player, .html5-video-container { position: fixed !important; top: 0 !important; left: 0 !important; right: 0 !important; bottom: 0 !important; width: 100vw !important; height: 100vh !important; max-width: 100vw !important; max-height: 100vh !important; min-height: 100vh !important; margin: 0 !important; padding: 0 !important; background: #000 !important; } video.html5-main-video, #movie_player video, video { position: fixed !important; top: 0 !important; left: 0 !important; width: 100vw !important; height: 100vh !important; max-width: 100vw !important; max-height: 100vh !important; object-fit: $objectFitValue !important; background: #000 !important; } .player-controls-content, .ytp-chrome-bottom, .ytp-chrome-top, .player-controls-top, .player-controls-bottom, .player-controls-middle { z-index: 20 !important; }"
        } else {
            "html, body, #player, #movie_player, .html5-video-player, .html5-video-container { margin: 0 !important; padding: 0 !important; width: 100vw !important; height: 100vh !important; overflow: hidden !important; background: #000 !important; } video.html5-main-video, video { position: fixed !important; top: 0 !important; left: 0 !important; width: 100vw !important; height: 100vh !important; object-fit: $objectFitValue !important; background: #000 !important; }"
        }

        val cleanWebViewportJs = """
            var vpStyleId = 'noneplay-clean-web-vp';
            var vpStyle = document.getElementById(vpStyleId);
            if (!vpStyle) {
              vpStyle = document.createElement('style');
              vpStyle.id = vpStyleId;
              (document.head || document.documentElement).appendChild(vpStyle);
            }
            vpStyle.textContent = '$framingCss';
            var enforceVideoFraming = function() {
              try {
                var vEl = document.querySelector('video.html5-main-video') || document.querySelector('video');
                if (vEl) {
                  vEl.style.setProperty('position', 'fixed', 'important');
                  vEl.style.setProperty('top', '0px', 'important');
                  vEl.style.setProperty('left', '0px', 'important');
                  vEl.style.setProperty('width', '100vw', 'important');
                  vEl.style.setProperty('height', '100vh', 'important');
                  vEl.style.setProperty('object-fit', '$objectFitValue', 'important');
                }
                var pc = document.getElementById('player-container-id') || document.querySelector('.player-container');
                if (pc) {
                  pc.style.setProperty('position', 'fixed', 'important');
                  pc.style.setProperty('top', '0px', 'important');
                  pc.style.setProperty('left', '0px', 'important');
                  pc.style.setProperty('width', '100vw', 'important');
                  pc.style.setProperty('height', '100vh', 'important');
                }
              } catch (e) {}
            };
            enforceVideoFraming();
            if (!window.__nonePlayFramingObserverArmed) {
              window.__nonePlayFramingObserverArmed = true;
              window.addEventListener('resize', enforceVideoFraming);
              setTimeout(enforceVideoFraming, 350);
              setTimeout(enforceVideoFraming, 1100);
              setTimeout(enforceVideoFraming, 2400);
            }
        """.trimIndent() + if (modeForPage == PlayerMode.CLEAN_WEB) {
            """
            if (!window.__nonePlayDomPrunerArmed) {
              window.__nonePlayDomPrunerArmed = true;
              var pruneHeavyDom = function() {
                try {
                  var below = document.querySelectorAll('.watch-below-the-player, ytm-comment-section-renderer, ytm-engagement-panel-section-list-renderer');
                  for (var i = 0; i < below.length; i++) {
                    if (below[i] && below[i].parentNode) below[i].parentNode.removeChild(below[i]);
                  }
                } catch (e) {}
              };
              setTimeout(pruneHeavyDom, 1400);
              setTimeout(pruneHeavyDom, 3500);
            }
            """.trimIndent()
        } else ""

        // Auto-unmute on video open whenever Android STREAM_MUSIC volume > 0 so users never have to tap
        // YouTube's "NHẤN ĐỂ BẬT TIẾNG" overlay every time they play a video, while still respecting
        // manual mute toggles after initial startup.
        val autoUnmuteJs = if (shouldAutoUnmute) {
            """
            if (window.__nonePlayUnmuteVideoId !== '$safeVideoIdForJs') {
              window.__nonePlayUnmuteVideoId = '$safeVideoIdForJs';
              window.__nonePlayUnmuteUntil = Date.now() + 4000;
              window.__nonePlayUserMutedManually = false;
            }
            var performAutoUnmute = function() {
              try {
                if (window.__nonePlayUserMutedManually) return;
                if (Date.now() > (window.__nonePlayUnmuteUntil || 0)) return;
                var vid = document.querySelector('video');
                var mp = document.getElementById('movie_player');
                var wasMuted = (vid && (vid.muted || vid.volume < 0.05)) || (mp && typeof mp.isMuted === 'function' && mp.isMuted());
                if (mp && typeof mp.unMute === 'function') {
                  try { mp.unMute(); } catch (e) {}
                  if (typeof mp.setVolume === 'function') { try { mp.setVolume(100); } catch (e) {} }
                }
                if (vid) {
                  if (vid.muted) vid.muted = false;
                  if (vid.volume < 0.05) vid.volume = 1.0;
                }
                var unmuteBtns = document.querySelectorAll('.ytp-unmute, button.ytp-unmute, .ytm-mute-button, .ytp-muted-autoplay-endscreen-overlay, button[aria-label*="bật tiếng" i], button[aria-label*="unmute" i]');
                for (var b = 0; b < unmuteBtns.length; b++) {
                  var btn = unmuteBtns[b];
                  if (btn && btn.offsetParent !== null) {
                    var label = ((btn.getAttribute('aria-label') || '') + ' ' + (btn.innerText || '')).toLowerCase();
                    if (btn.classList.contains('ytp-unmute') || label.indexOf('bật tiếng') >= 0 || label.indexOf('unmute') >= 0 || wasMuted) {
                      try { btn.click(); } catch (e) {}
                    }
                  }
                }
                if (vid && vid.muted) vid.muted = false;
                if (vid && vid.paused && vid.readyState >= 2) {
                  try { var pr = vid.play(); if (pr && pr.catch) pr.catch(function(){}); } catch (e) {}
                }
              } catch (e) {}
            };
            performAutoUnmute();
            setTimeout(performAutoUnmute, 300);
            setTimeout(performAutoUnmute, 900);
            setTimeout(performAutoUnmute, 1800);
            """.trimIndent()
        } else ""

        // Auto-detect restricted embeds (including Vietnamese "Video này không hoạt động / Mã lỗi: 152 - 4")
        // OR robot/sign-in gates without false-positiving on YouTube's normal "Watch on YouTube" badge!
        val embedCheckJs = if (modeForPage == PlayerMode.CLEAN_EMBED) {
            """
            if (!window.__nonePlayEmbedCheckArmed) {
              window.__nonePlayEmbedCheckArmed = true;
              var checkEmbedHealth = function() {
                try {
                  var v = document.querySelector('video');
                  if (v && (v.readyState >= 2 || v.currentTime > 0)) {
                    return;
                  }
                  var errEl = document.querySelector('.ytp-error, .ytp-error-content-wrap, .ytp-error-content-wrap-reason, .ytp-error-content-wrap-subreason');
                  var errText = (errEl && errEl.offsetParent !== null) ? (errEl.innerText || '').trim().toLowerCase() : '';
                  var hasVisibleError = errText.length > 0;
                  var bodyText = (document.body && document.body.innerText || '').toLowerCase();
                  var looksLikeError = hasVisibleError ||
                    bodyText.indexOf('mã lỗi') >= 0 ||
                    bodyText.indexOf('152 - 4') >= 0 ||
                    bodyText.indexOf('152-4') >= 0 ||
                    bodyText.indexOf('error 150') >= 0 ||
                    bodyText.indexOf('error 152') >= 0 ||
                    bodyText.indexOf('error 153') >= 0 ||
                    bodyText.indexOf('error 101') >= 0 ||
                    bodyText.indexOf('video này không hoạt động') >= 0 ||
                    bodyText.indexOf('video không khả dụng') >= 0 ||
                    bodyText.indexOf('video unavailable') >= 0 ||
                    bodyText.indexOf('playback on other websites') >= 0 ||
                    bodyText.indexOf('không phải là robot') >= 0 ||
                    bodyText.indexOf('not a bot') >= 0 ||
                    bodyText.indexOf('đăng nhập để xác nhận') >= 0 ||
                    bodyText.indexOf('sign in to confirm') >= 0;
                  if (looksLikeError && window.PurePlayBridge && !window.__nonePlayFallbackSent) {
                    window.__nonePlayFallbackSent = true;
                    window.PurePlayBridge.onEmbedRestricted();
                  }
                } catch (e) {}
              };
              setTimeout(checkEmbedHealth, 900);
              setTimeout(checkEmbedHealth, 2200);
              setTimeout(checkEmbedHealth, 4200);
            }
            """.trimIndent()
        } else {
            """
            if (!window.__nonePlayWebBotCheckArmed) {
              window.__nonePlayWebBotCheckArmed = true;
              var checkWebGate = function() {
                try {
                  var bodyText = (document.body && document.body.innerText || '').toLowerCase();
                  var hasRobotGate = bodyText.indexOf('không phải là robot') >= 0 ||
                    bodyText.indexOf('not a bot') >= 0 ||
                    bodyText.indexOf('đăng nhập để xác nhận') >= 0 ||
                    bodyText.indexOf('sign in to confirm') >= 0;
                  if (hasRobotGate && window.PurePlayBridge && !window.__nonePlayWebVerifySent) {
                    window.__nonePlayWebVerifySent = true;
                    window.PurePlayBridge.onNeedsWebVerification();
                  }
                } catch (e) {}
              };
              setTimeout(checkWebGate, 1500);
              setTimeout(checkWebGate, 3500);
            }
            """.trimIndent()
        }

        val visibilityValue = if (audioOnly) "hidden" else "visible"
        val pureFocusCss = if (pureFocus) {
            ".ytp-ce-element, .ytp-endscreen-content, .ytp-endscreen-previous, .ytp-endscreen-next, .ytp-pause-overlay, .ytp-pause-overlay-container, .ytp-suggestion-set, .ytp-scroll-min, .ytp-chrome-top, .ytp-chrome-top-buttons, .ytp-watermark, .ytp-youtube-button, .ytp-title, .ytp-share-button, .ytp-watch-later-button, .ytp-cards-teaser, .ytp-paid-content-overlay, .ytp-videowall-still, .ytp-autonav-endscreen-upnext-container, .ytm-autonav-bar, .player-controls-top, ytm-related-chip-cloud-renderer, .related-chips-slot-renderer, .watch-below-the-player, ytm-item-section-renderer { display: none !important; visibility: hidden !important; opacity: 0 !important; pointer-events: none !important; } html, body, #player-container-id, .player-container, .html5-video-player { background: #000 !important; }"
        } else {
            ""
        }
        val pureFocusStyleJs = """
            var pfStyleId = 'noneplay-pure-focus-style';
            var pfStyle = document.getElementById(pfStyleId);
            if (!pfStyle) {
              pfStyle = document.createElement('style');
              pfStyle.id = pfStyleId;
              (document.head || document.documentElement).appendChild(pfStyle);
            }
            pfStyle.textContent = '$pureFocusCss';
        """.trimIndent()

        val js = """
            (function() {
              try {
                window.__nonePlayTargetSpeed = $clampedSpeed;
                $bgJs
                $cleanWebViewportJs
                $pureFocusStyleJs
                $embedCheckJs
                $autoUnmuteJs
                var v = document.querySelector('video');
                if (v) {
                  v.playbackRate = window.__nonePlayTargetSpeed;
                  v.loop = $loop;
                  v.style.visibility = '$visibilityValue';
                  if (!v.__nonePlayEndedHooked) {
                    v.__nonePlayEndedHooked = true;
                    v.addEventListener('ended', function() {
                      if (!v.loop && window.PurePlayBridge) {
                        window.PurePlayBridge.onVideoEnded();
                      }
                    });
                    v.addEventListener('play', function() {
                      if (window.__nonePlayTargetSpeed && Math.abs(v.playbackRate - window.__nonePlayTargetSpeed) > 0.02) {
                        v.playbackRate = window.__nonePlayTargetSpeed;
                      }
                      if (typeof performAutoUnmute === 'function') performAutoUnmute();
                      if (window.PurePlayBridge) window.PurePlayBridge.onPlaybackStateChanged(true);
                    });
                    v.addEventListener('loadedmetadata', function() {
                      if (window.__nonePlayTargetSpeed) v.playbackRate = window.__nonePlayTargetSpeed;
                      if (typeof performAutoUnmute === 'function') performAutoUnmute();
                      if (typeof enforceVideoFraming === 'function') enforceVideoFraming();
                    });
                    v.addEventListener('canplay', function() {
                      if (typeof performAutoUnmute === 'function') performAutoUnmute();
                      if (typeof enforceVideoFraming === 'function') enforceVideoFraming();
                    });
                    v.addEventListener('ratechange', function() {
                      if (window.__nonePlayTargetSpeed && Math.abs(v.playbackRate - window.__nonePlayTargetSpeed) > 0.02) {
                        v.playbackRate = window.__nonePlayTargetSpeed;
                      }
                    });
                    v.addEventListener('pause', function() {
                      if (window.PurePlayBridge) window.PurePlayBridge.onPlaybackStateChanged(false);
                    });
                    if (window.PurePlayBridge) {
                      window.PurePlayBridge.onPlaybackStateChanged(!v.paused);
                    }
                  }
                }
              } catch (e) {}
            })();
        """.trimIndent()
        WebViewStabilityHelper.safeEvaluateJs(view, js)
        val rendererGuardJs = WebViewStabilityHelper.buildLowMemoryRendererGuardJs(
            constrainVideoQuality = WebViewStabilityHelper.shouldConstrainSoftwareVideoResolution()
        )
        WebViewStabilityHelper.safeEvaluateJs(view, rendererGuardJs)
    }

    LaunchedEffect(gesturesEnabled, gestureContainerRef) {
        gestureContainerRef?.gesturesEnabled = gesturesEnabled
    }

    LaunchedEffect(videoId, mode, webViewRef) {
        val wv = webViewRef ?: return@LaunchedEffect
        val key = "$videoId|${mode.name}"
        if (lastLoadedKey != key) {
            lastLoadedKey = key
            hasNetworkError = false
            needsWebVerification = false
            isLoading = true
            runCatching { wv.stopLoading() }
            WebViewStabilityHelper.trimWebViewMemoryOnNavigation(wv, wv.context)
            when (mode) {
                PlayerMode.CLEAN_EMBED -> {
                    val url = YouTubeUrlParser.buildCleanEmbedUrl(videoId)
                    wv.loadUrl(url, mapOf("Referer" to "https://www.youtube.com/"))
                }
                PlayerMode.CLEAN_WEB -> {
                    val url = YouTubeUrlParser.buildMobileWatchUrl(videoId)
                    wv.loadUrl(url)
                }
            }
        }
    }

    // Automatically recover playback when phone reconnects to Wi-Fi / 4G
    LaunchedEffect(isOnline) {
        if (isOnline && hasNetworkError && !rendererCrashed) {
            val wv = webViewRef ?: return@LaunchedEffect
            hasNetworkError = false
            needsWebVerification = false
            isLoading = true
            when (latestMode) {
                PlayerMode.CLEAN_EMBED -> {
                    val url = YouTubeUrlParser.buildCleanEmbedUrl(latestVideoId)
                    wv.loadUrl(url, mapOf("Referer" to "https://www.youtube.com/"))
                }
                PlayerMode.CLEAN_WEB -> {
                    val url = YouTubeUrlParser.buildMobileWatchUrl(latestVideoId)
                    wv.loadUrl(url)
                }
            }
        }
    }

    LaunchedEffect(
        playbackSpeed,
        isLooping,
        audioOnlyMode,
        pureFocusMode,
        videoFillMode,
        shieldSettings.backgroundPlayEnabled,
        mode,
        webViewRef
    ) {
        val wv = webViewRef ?: return@LaunchedEffect
        if (!hasLoadedPageOnce || rendererCrashed) return@LaunchedEffect
        injectRuntimeEnhancements(
            wv,
            mode,
            playbackSpeed,
            isLooping,
            shieldSettings.backgroundPlayEnabled,
            audioOnlyMode,
            pureFocusMode,
            videoFillMode
        )
    }

    LaunchedEffect(pauseSignalCounter) {
        if (pauseSignalCounter > 0 && !rendererCrashed) {
            WebViewStabilityHelper.safeEvaluateJs(
                webViewRef,
                "(function(){ var v = document.querySelector('video'); if (v) v.pause(); })();"
            )
        }
    }

    LaunchedEffect(playPauseToggleCounter) {
        if (playPauseToggleCounter > 0 && !rendererCrashed) {
            WebViewStabilityHelper.safeEvaluateJs(
                webViewRef,
                "(function(){ var v = document.querySelector('video'); if (v) { if (v.paused) v.play(); else v.pause(); } })();"
            )
        }
    }

    LaunchedEffect(reloadSignalCounter) {
        if (reloadSignalCounter > 0) {
            val wv = webViewRef ?: return@LaunchedEffect
            hasNetworkError = false
            needsWebVerification = false
            isLoading = true
            when (latestMode) {
                PlayerMode.CLEAN_EMBED -> {
                    val url = YouTubeUrlParser.buildCleanEmbedUrl(latestVideoId)
                    wv.loadUrl(url, mapOf("Referer" to "https://www.youtube.com/"))
                }
                PlayerMode.CLEAN_WEB -> {
                    val url = YouTubeUrlParser.buildMobileWatchUrl(latestVideoId)
                    wv.loadUrl(url)
                }
            }
        }
    }

    LaunchedEffect(seekCommand.id) {
        if (seekCommand.id != 0L && seekCommand.deltaSeconds != 0 && !rendererCrashed) {
            val delta = seekCommand.deltaSeconds
            WebViewStabilityHelper.safeEvaluateJs(
                webViewRef,
                "(function(){ var v = document.querySelector('video'); if (v && isFinite(v.currentTime)) { v.currentTime = Math.max(0, v.currentTime + ($delta)); } })();"
            )
        }
    }

    // Key ONLY on cosmetic-filter-relevant booleans (never totalAdsBlocked!) to prevent JS re-injection storms
    LaunchedEffect(
        shieldSettings.cosmeticFilterEnabled,
        shieldSettings.hideShorts,
        shieldSettings.focusMode,
        shieldSettings.ecoModeEnabled,
        webViewRef
    ) {
        val wv = webViewRef ?: return@LaunchedEffect
        if (!hasLoadedPageOnce || rendererCrashed) return@LaunchedEffect
        val js = AdBlockerEngine.buildCosmeticFilterJs(shieldSettings)
        WebViewStabilityHelper.safeEvaluateJs(wv, js)
    }

    // Lifecycle-aware pause/resume to conserve CPU & battery when app is backgrounded without background play
    DisposableEffect(lifecycleOwner, webViewRef) {
        val observer = LifecycleEventObserver { _, event ->
            val wv = webViewRef ?: return@LifecycleEventObserver
            when (event) {
                Lifecycle.Event.ON_STOP -> {
                    if (!latestSettings.backgroundPlayEnabled) {
                        runCatching {
                            wv.evaluateJavascript(
                                "(function(){ var v=document.querySelector('video'); if(v) v.pause(); })();",
                                null
                            )
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                                wv.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_BOUND, true)
                            }
                            wv.onPause()
                        }
                    }
                }
                Lifecycle.Event.ON_START -> {
                    runCatching {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            wv.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
                        }
                        wv.onResume()
                    }
                }
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
        }
    }

    // Leak-free, race-free native Chromium cleanup on disposal (no about:blank IPC right before destroy)
    DisposableEffect(Unit) {
        onDispose {
            isDisposed = true
            mainHandler.removeCallbacksAndMessages(null)
            destroyWebViewSafely(webViewRef)
            webViewRef = null
            gestureContainerRef = null
        }
    }

    Box(
        modifier = modifier.background(androidx.compose.ui.graphics.Color.Black),
        contentAlignment = Alignment.Center
    ) {
        if (!rendererCrashed && !isRecoveringRenderer && !isWaitingHandoff) {
            key(recoveryKey) {
                AndroidView(
            modifier = Modifier.fillMaxSize(),
            onRelease = { container ->
                val childWv = (0 until container.childCount)
                    .mapNotNull { container.getChildAt(it) as? WebView }
                    .firstOrNull()
                if (childWv != null) {
                    destroyWebViewSafely(childWv)
                    if (webViewRef === childWv) {
                        webViewRef = null
                    }
                }
                if (gestureContainerRef === container) {
                    gestureContainerRef = null
                }
            },
            factory = { context ->
                val container = PlayerGestureContainer(context).apply {
                    layoutParams = ViewGroup.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                    )
                    this.gesturesEnabled = gesturesEnabled
                    this.onGestureHudChanged = { hudState = it }
                    this.onCommitSeekSeconds = { delta -> latestOnGestureSeek(delta) }
                    this.onSwipeUpFullscreen = { latestOnSwipeUp() }
                    this.onSwipeDownShrink = { latestOnSwipeDown() }
                    this.onVerticalDragProgress = { dy -> latestOnVerticalDragProgress?.invoke(dy) }
                    this.onVerticalDragEnd = { dy, velocityY ->
                        val liveEnd = latestOnVerticalDragEnd
                        if (liveEnd != null) {
                            liveEnd.invoke(dy, velocityY)
                        } else {
                            if (dy < -56f * resources.displayMetrics.density || velocityY < -900f) {
                                latestOnSwipeUp()
                            } else if (dy > 56f * resources.displayMetrics.density || velocityY > 900f) {
                                latestOnSwipeDown()
                            }
                        }
                    }
                    this.onPinchScaleLive = { scale -> latestOnPinchScaleLive?.invoke(scale) }
                    this.onPinchScaleEnd = { scale -> latestOnPinchScaleEnd?.invoke(scale) }
                }

                WebViewStabilityHelper.prepareMemoryForWebView(context)
                val webView = WebView(context).apply {
                    layoutParams = FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                    )
                    setBackgroundColor(Color.BLACK)
                    WebViewStabilityHelper.applyStableWebViewConfig(this, isVideoSurface = true)
                    WebViewStabilityHelper.installDocumentStartRendererGuard(this)
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        // Protect active foreground video renderer from aggressive LMKD termination
                        setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
                    }
                    val cookieManager = CookieManager.getInstance()
                    cookieManager.setAcceptCookie(true)
                    cookieManager.setAcceptThirdPartyCookies(this, true)
                    // Pre-seed consent cookies so YouTube never hijacks the 16:9 viewport with Terms/Consent walls
                    runCatching {
                        cookieManager.setCookie("https://www.youtube.com", "CONSENT=YES+cb; Path=/; Secure")
                        cookieManager.setCookie("https://m.youtube.com", "CONSENT=YES+cb; Path=/; Secure")
                        cookieManager.setCookie("https://www.youtube-nocookie.com", "CONSENT=YES+cb; Path=/; Secure")
                    }

                    settings.apply {
                        javaScriptEnabled = true
                        domStorageEnabled = true
                        mediaPlaybackRequiresUserGesture = false
                        // Match exact WebView DIP viewport (1:1) so m.youtube.com never shrinks into a tiny centered box
                        useWideViewPort = false
                        loadWithOverviewMode = false
                        builtInZoomControls = false
                        displayZoomControls = false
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

                    val activePageTrusted = java.util.concurrent.atomic.AtomicBoolean(false)
                    addJavascriptInterface(
                        PurePlayJsBridge(
                            isTrustedOrigin = { activePageTrusted.get() },
                            onBlocked = { post { latestOnAdBlocked() } },
                            onEnded = { post { latestOnVideoEnded() } },
                            onPlaybackChanged = { playing ->
                                post {
                                    if (playing) needsWebVerification = false
                                    latestOnPlaybackChanged(playing)
                                }
                            },
                            notifyEmbedRestricted = {
                                post {
                                    if (latestMode == PlayerMode.CLEAN_EMBED && lastFallbackVideoId != latestVideoId) {
                                        lastFallbackVideoId = latestVideoId
                                        latestOnAutoSwitchToCleanWeb()
                                    }
                                }
                            },
                            notifyNeedsWebVerification = {
                                post {
                                    needsWebVerification = true
                                }
                            }
                        ),
                        "PurePlayBridge"
                    )

                    fun reloadCurrentVideoCleanly(view: WebView) {
                        when (latestMode) {
                            PlayerMode.CLEAN_EMBED -> {
                                val cleanUrl = YouTubeUrlParser.buildCleanEmbedUrl(latestVideoId)
                                view.loadUrl(cleanUrl, mapOf("Referer" to "https://www.youtube.com/"))
                            }
                            PlayerMode.CLEAN_WEB -> {
                                val cleanUrl = YouTubeUrlParser.buildMobileWatchUrl(latestVideoId)
                                view.loadUrl(cleanUrl)
                            }
                        }
                    }

                    fun handleNonPlaybackNavigation(view: WebView, url: String?) {
                        if (url.isNullOrBlank() || url == "about:blank") return
                        if (AuthUrlMatcher.isPolicyOrHelpUrl(url) || !AuthUrlMatcher.isAllowedVideoPlayerUrl(url)) {
                            view.stopLoading()
                            view.post {
                                if (AuthUrlMatcher.isAuthOrConsentUrl(url) && !AuthUrlMatcher.isPolicyOrHelpUrl(url)) {
                                    latestOnOpenAuthBrowser(url)
                                }
                                if (latestMode == PlayerMode.CLEAN_EMBED && lastFallbackVideoId != latestVideoId) {
                                    lastFallbackVideoId = latestVideoId
                                    latestOnAutoSwitchToCleanWeb()
                                } else {
                                    reloadCurrentVideoCleanly(view)
                                }
                            }
                        }
                    }

                    webViewClient = object : WebViewClient() {
                        override fun shouldOverrideUrlLoading(
                            view: WebView?,
                            request: WebResourceRequest?
                        ): Boolean {
                            val url = request?.url?.toString() ?: return true
                            // Strictly enforce HTTPS-only navigation inside video player WebView
                            if (!url.startsWith("https://", ignoreCase = true)) {
                                return true
                            }
                            val isMainFrame = request.isForMainFrame
                            // Never allow Google Terms of Service, Privacy, or Help pages inside the 16:9 video box
                            if (AuthUrlMatcher.isPolicyOrHelpUrl(url)) {
                                return true
                            }
                            if (AuthUrlMatcher.isAuthOrConsentUrl(url)) {
                                view?.post { latestOnOpenAuthBrowser(url) }
                                return true
                            }
                            if (isMainFrame) {
                                // If user taps "Watch on YouTube" inside Clean Embed, seamlessly switch to Clean Web
                                if (latestMode == PlayerMode.CLEAN_EMBED &&
                                    url.contains("/watch", ignoreCase = true) &&
                                    AuthUrlMatcher.isAllowedVideoPlayerUrl(url)
                                ) {
                                    view?.post { latestOnAutoSwitchToCleanWeb() }
                                    return true
                                }
                                // Lock the 16:9 video box strictly to YouTube playback URLs
                                if (!AuthUrlMatcher.isAllowedVideoPlayerUrl(url)) {
                                    return true
                                }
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
                            activePageTrusted.set(false)
                            isLoading = false
                            hasNetworkError = true
                        }

                        private var earlyGuardPageUrl: String? = null

                        override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                            super.onPageStarted(view, url, favicon)
                            val trusted = AuthUrlMatcher.isAllowedVideoPlayerUrl(url)
                            activePageTrusted.set(trusted)
                            earlyGuardPageUrl = null
                            if (view != null) {
                                if (!url.isNullOrBlank() && url != "about:blank" && !trusted) {
                                    handleNonPlaybackNavigation(view, url)
                                    return
                                }
                                if (trusted) {
                                    val guardJs = WebViewStabilityHelper.buildLowMemoryRendererGuardJs(
                                        constrainVideoQuality = WebViewStabilityHelper.shouldConstrainSoftwareVideoResolution()
                                    )
                                    WebViewStabilityHelper.safeEvaluateJs(view, guardJs)
                                }
                            }
                        }

                        override fun onLoadResource(view: WebView?, url: String?) {
                            super.onLoadResource(view, url)
                            if (view != null && activePageTrusted.get()) {
                                val pageUrl = view.url
                                if (!pageUrl.isNullOrBlank() && pageUrl != earlyGuardPageUrl &&
                                    AuthUrlMatcher.isAllowedVideoPlayerUrl(pageUrl)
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
                            if (WebViewStabilityHelper.shouldBlockResourceForStability(url, isEmbeddedPlayerWebView = true)) {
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
                                val errorCode = error?.errorCode ?: WebViewClient.ERROR_UNKNOWN
                                // Ignore benign aborted navigations when switching URLs intentionally
                                if (errorCode != WebViewClient.ERROR_UNSUPPORTED_SCHEME) {
                                    isLoading = false
                                    hasNetworkError = true
                                }
                            }
                        }

                        private var lastInjectedUrl: String? = null
                        private var lastInjectedTimeMs: Long = 0L

                        private fun applyPageScriptsOnce(view: WebView, url: String?) {
                            val now = android.os.SystemClock.elapsedRealtime()
                            if (url == lastInjectedUrl && now - lastInjectedTimeMs < 350L) return
                            lastInjectedUrl = url
                            lastInjectedTimeMs = now
                            val filterJs = AdBlockerEngine.buildCosmeticFilterJs(latestSettings)
                            WebViewStabilityHelper.safeEvaluateJs(view, filterJs)
                            injectRuntimeEnhancements(
                                view,
                                latestMode,
                                latestSpeed,
                                latestLoop,
                                latestSettings.backgroundPlayEnabled,
                                latestAudioOnly,
                                latestPureFocus,
                                latestVideoFill
                            )
                        }

                        override fun onPageFinished(view: WebView?, url: String?) {
                            super.onPageFinished(view, url)
                            isLoading = false
                            hasLoadedPageOnce = true
                            autoRecoveryAttempts = 0
                            if (view != null) {
                                val trusted = AuthUrlMatcher.isAllowedVideoPlayerUrl(url)
                                activePageTrusted.set(trusted)
                                if (!url.isNullOrBlank() && url != "about:blank" && !trusted) {
                                    handleNonPlaybackNavigation(view, url)
                                    return
                                }
                                applyPageScriptsOnce(view, url)
                            }
                        }

                        override fun doUpdateVisitedHistory(
                            view: WebView?,
                            url: String?,
                            isReload: Boolean
                        ) {
                            super.doUpdateVisitedHistory(view, url, isReload)
                            if (view != null) {
                                val trusted = AuthUrlMatcher.isAllowedVideoPlayerUrl(url)
                                activePageTrusted.set(trusted)
                                if (!url.isNullOrBlank() && url != "about:blank" && !trusted) {
                                    handleNonPlaybackNavigation(view, url)
                                    return
                                }
                                applyPageScriptsOnce(view, url)
                            }
                        }

                        override fun onRenderProcessGone(
                            view: WebView?,
                            detail: RenderProcessGoneDetail?
                        ): Boolean {
                            // Never let a Chromium renderer crash or LMK kill terminate the app process.
                            // Tear down dead WebView without dead-renderer IPC and reclaim memory first.
                            WebViewStabilityHelper.recordRendererCrash()
                            WebViewStabilityHelper.destroyAfterRendererGone(view, mainHandler, "PurePlayBridge")
                            if (webViewRef === view) {
                                webViewRef = null
                            }
                            hasLoadedPageOnce = false
                            lastLoadedKey = ""
                            val maxRetries = WebViewStabilityHelper.maxAutoRecoveryAttempts()
                            if (autoRecoveryAttempts < maxRetries) {
                                autoRecoveryAttempts += 1
                                isLoading = true
                                // Unmount dead AndroidView immediately during cooldown so no stale host lingers
                                isRecoveringRenderer = true
                                // Immediately fall back from heavy m.youtube.com SPA to lightweight Embed
                                // on the VERY FIRST renderer crash (unless this video failed embed restrictions).
                                if (latestMode == PlayerMode.CLEAN_WEB &&
                                    lastFallbackVideoId != latestVideoId
                                ) {
                                    latestOnAutoFallbackToEmbed()
                                }
                                val backoffMs = WebViewStabilityHelper.computeRecoveryDelayMs(autoRecoveryAttempts)
                                mainHandler.postDelayed({
                                    if (!isDisposed) {
                                        isRecoveringRenderer = false
                                        recoveryKey += 1
                                    }
                                }, backoffMs)
                            } else {
                                isLoading = false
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
                        override fun onCreateWindow(
                            view: WebView?,
                            isDialog: Boolean,
                            isUserGesture: Boolean,
                            resultMsg: Message?
                        ): Boolean {
                            // Block non-user-gesture background script popups so rogue WebViews never spawn
                            if (!isUserGesture) return false
                            val hitUrl = view?.hitTestResult?.extra
                            if (!hitUrl.isNullOrBlank() && hitUrl.startsWith("https://", ignoreCase = true)) {
                                if (AuthUrlMatcher.isAuthOrConsentUrl(hitUrl) && !AuthUrlMatcher.isPolicyOrHelpUrl(hitUrl)) {
                                    view.post { latestOnOpenAuthBrowser(hitUrl) }
                                } else if (latestMode == PlayerMode.CLEAN_EMBED &&
                                    hitUrl.contains("/watch", ignoreCase = true) &&
                                    AuthUrlMatcher.isAllowedVideoPlayerUrl(hitUrl)
                                ) {
                                    view.post { latestOnAutoSwitchToCleanWeb() }
                                }
                                return false
                            }
                            val transport = resultMsg?.obj as? WebView.WebViewTransport ?: return false
                            val tempWebView = WebView(context).apply {
                                settings.javaScriptEnabled = false
                                WebViewStabilityHelper.applySecurityHardening(this)
                            }
                            var destroyed = false
                            fun destroyPopupSafely() {
                                if (!destroyed) {
                                    destroyed = true
                                    runCatching {
                                        tempWebView.webViewClient = WebViewClient()
                                        tempWebView.webChromeClient = null
                                        tempWebView.stopLoading()
                                        tempWebView.removeAllViews()
                                        tempWebView.destroy()
                                    }
                                }
                            }
                            tempWebView.webViewClient = object : WebViewClient() {
                                override fun shouldOverrideUrlLoading(
                                    popupView: WebView?,
                                    request: WebResourceRequest?
                                ): Boolean {
                                    val popupUrl = request?.url?.toString()
                                    if (!popupUrl.isNullOrBlank() && popupUrl.startsWith("https://", ignoreCase = true)) {
                                        if (AuthUrlMatcher.isAuthOrConsentUrl(popupUrl) && !AuthUrlMatcher.isPolicyOrHelpUrl(popupUrl)) {
                                            view?.post { latestOnOpenAuthBrowser(popupUrl) }
                                        } else if (latestMode == PlayerMode.CLEAN_EMBED &&
                                            popupUrl.contains("/watch", ignoreCase = true) &&
                                            AuthUrlMatcher.isAllowedVideoPlayerUrl(popupUrl)
                                        ) {
                                            view?.post { latestOnAutoSwitchToCleanWeb() }
                                        }
                                    }
                                    // Defer destroy off Chromium's synchronous navigation callback stack
                                    mainHandler.post { destroyPopupSafely() }
                                    return true
                                }

                                override fun onReceivedSslError(
                                    popupView: WebView?,
                                    handler: SslErrorHandler?,
                                    error: SslError?
                                ) {
                                    handler?.cancel()
                                    mainHandler.post { destroyPopupSafely() }
                                }

                                override fun onRenderProcessGone(
                                    popupView: WebView?,
                                    detail: RenderProcessGoneDetail?
                                ): Boolean {
                                    destroyed = true
                                    WebViewStabilityHelper.destroyAfterRendererGone(popupView, mainHandler)
                                    return true
                                }
                            }
                            // Guard against blank popups leaking a Chromium WebView instance
                            tempWebView.postDelayed({ destroyPopupSafely() }, 5_000L)
                            transport.webView = tempWebView
                            resultMsg.sendToTarget()
                            return true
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
                }

                container.addView(webView)
                webViewRef = webView
                gestureContainerRef = container
                container
            }
                )
            }
        } else if (rendererCrashed) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
                modifier = Modifier.padding(16.dp)
            ) {
                Text(
                    text = stringResource(R.string.error_network),
                    style = MaterialTheme.typography.bodyMedium,
                    color = androidx.compose.ui.graphics.Color.White
                )
                Spacer(modifier = Modifier.height(10.dp))
                Button(
                    onClick = {
                        autoRecoveryAttempts = 0
                        rendererCrashed = false
                        isRecoveringRenderer = false
                        lastLoadedKey = ""
                        isLoading = true
                        recoveryKey += 1
                    },
                    modifier = Modifier.testTag("player_renderer_retry_button")
                ) {
                    Icon(
                        imageVector = Icons.Filled.Refresh,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp)
                    )
                    Spacer(modifier = Modifier.size(6.dp))
                    Text(text = stringResource(R.string.action_retry))
                }
            }
        }

        if (hasNetworkError && !rendererCrashed) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(androidx.compose.ui.graphics.Color(0xE6050B16)),
                contentAlignment = Alignment.Center
            ) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.Center,
                    modifier = Modifier.padding(16.dp)
                ) {
                    Text(
                        text = stringResource(R.string.error_network),
                        style = MaterialTheme.typography.bodyMedium,
                        color = androidx.compose.ui.graphics.Color.White
                    )
                    Spacer(modifier = Modifier.height(10.dp))
                    Button(
                        onClick = {
                            hasNetworkError = false
                            isLoading = true
                            val wv = webViewRef
                            if (wv != null) {
                                when (latestMode) {
                                    PlayerMode.CLEAN_EMBED -> {
                                        val url = YouTubeUrlParser.buildCleanEmbedUrl(latestVideoId)
                                        wv.loadUrl(url, mapOf("Referer" to "https://www.youtube.com/"))
                                    }
                                    PlayerMode.CLEAN_WEB -> {
                                        val url = YouTubeUrlParser.buildMobileWatchUrl(latestVideoId)
                                        wv.loadUrl(url)
                                    }
                                }
                            } else {
                                lastLoadedKey = ""
                                recoveryKey += 1
                            }
                        },
                        modifier = Modifier.testTag("player_network_retry_button")
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Refresh,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(modifier = Modifier.size(6.dp))
                        Text(text = stringResource(R.string.action_retry))
                    }
                }
            }
        }

        if (needsWebVerification && !rendererCrashed && !hasNetworkError) {
            Surface(
                color = androidx.compose.ui.graphics.Color(0xE80A1931),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .padding(horizontal = 12.dp, vertical = 10.dp)
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text(
                        text = stringResource(R.string.player_verify_account_hint),
                        style = MaterialTheme.typography.bodySmall,
                        color = androidx.compose.ui.graphics.Color.White,
                        modifier = Modifier.weight(1f)
                    )
                    Button(
                        onClick = {
                            needsWebVerification = false
                            latestOnOpenAuthBrowser(AuthUrlMatcher.DEFAULT_YOUTUBE_WEB_SIGNIN_URL)
                        },
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.testTag("player_verify_account_button")
                    ) {
                        Text(
                            text = stringResource(R.string.player_verify_account_action),
                            style = MaterialTheme.typography.labelMedium
                        )
                    }
                }
            }
        }

        if (isLoading && !rendererCrashed && !hasNetworkError) {
            CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
        }

        // Live Gesture HUD Overlay (visual-only, zero touch interception)
        AnimatedVisibility(
            visible = hudState !is GestureHudState.Idle,
            enter = fadeIn(),
            exit = fadeOut()
        ) {
            Surface(
                color = androidx.compose.ui.graphics.Color.Black.copy(alpha = 0.78f),
                shape = RoundedCornerShape(16.dp)
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    when (val state = hudState) {
                        is GestureHudState.Seeking -> {
                            val forward = state.deltaSeconds >= 0
                            Icon(
                                imageVector = if (forward) Icons.Filled.FastForward else Icons.Filled.FastRewind,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(22.dp)
                            )
                            val sign = if (forward) "+" else ""
                            Text(
                                text = "${sign}${state.deltaSeconds}s",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                                color = androidx.compose.ui.graphics.Color.White
                            )
                        }
                        GestureHudState.SwipeUpFullscreen -> {
                            Icon(
                                imageVector = Icons.Filled.Fullscreen,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.secondary,
                                modifier = Modifier.size(22.dp)
                            )
                            Text(
                                text = stringResource(R.string.gesture_hud_fullscreen),
                                style = MaterialTheme.typography.titleSmall,
                                color = androidx.compose.ui.graphics.Color.White
                            )
                        }
                        GestureHudState.SwipeDownShrink -> {
                            Icon(
                                imageVector = if (isFullscreen) Icons.Filled.FullscreenExit else Icons.Filled.KeyboardArrowDown,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.secondary,
                                modifier = Modifier.size(22.dp)
                            )
                            Text(
                                text = stringResource(
                                    if (isFullscreen) R.string.action_exit_fullscreen
                                    else R.string.gesture_hud_minimize
                                ),
                                style = MaterialTheme.typography.titleSmall,
                                color = androidx.compose.ui.graphics.Color.White
                            )
                        }
                        is GestureHudState.PinchZoom -> {
                            Icon(
                                imageVector = if (state.fillScreen) Icons.Filled.Fullscreen else Icons.Filled.FullscreenExit,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.secondary,
                                modifier = Modifier.size(22.dp)
                            )
                            Text(
                                text = stringResource(
                                    if (state.fillScreen) R.string.player_aspect_fill
                                    else R.string.player_aspect_fit
                                ),
                                style = MaterialTheme.typography.titleSmall,
                                color = androidx.compose.ui.graphics.Color.White
                            )
                        }
                        GestureHudState.Idle -> Unit
                    }
                }
            }
        }
    }
}
