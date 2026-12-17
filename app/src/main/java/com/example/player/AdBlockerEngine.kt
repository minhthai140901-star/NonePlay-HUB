package com.example.player

import android.webkit.WebResourceResponse
import com.example.data.prefs.ShieldSettings
import java.io.ByteArrayInputStream
import java.util.concurrent.ConcurrentHashMap

/**
 * Low-overhead ad & tracker blocker optimized for minimal CPU and memory allocation:
 * - Fast-path host extraction & allowlist skip Uri.parse/lowercase on thumbnails & fonts.
 * - Reuses empty byte buffer and headers for blocked responses.
 * - Caches generated cosmetic CSS/JS by bitmask and debounces DOM MutationObserver to save battery.
 */
object AdBlockerEngine {

    private val EMPTY_BYTES = ByteArray(0)
    private val EMPTY_HEADERS = mapOf("Cache-Control" to "no-store")
    private val cosmeticJsCache = ConcurrentHashMap<Int, String>()

    // Static media/font hosts that never serve ads — bypass expensive checks immediately
    private val fastAllowHosts = setOf(
        "i.ytimg.com",
        "i9.ytimg.com",
        "s.ytimg.com",
        "yt3.ggpht.com",
        "yt3.googleusercontent.com",
        "fonts.gstatic.com",
        "fonts.googleapis.com"
    )

    private val blockedHosts = setOf(
        "doubleclick.net",
        "ad.doubleclick.net",
        "static.doubleclick.net",
        "pubads.g.doubleclick.net",
        "securepubads.g.doubleclick.net",
        "googleads.g.doubleclick.net",
        "stats.g.doubleclick.net",
        "cm.g.doubleclick.net",
        "googlesyndication.com",
        "pagead2.googlesyndication.com",
        "tpc.googlesyndication.com",
        "ade.googlesyndication.com",
        "googleadservices.com",
        "www.googleadservices.com",
        "adservice.google.com",
        "adservice.google.com.vn",
        "google-analytics.com",
        "www.google-analytics.com",
        "ssl.google-analytics.com",
        "googletagmanager.com",
        "www.googletagmanager.com",
        "fundingchoicesmessages.google.com",
        "ads.youtube.com",
        "s0.2mdn.net",
        "s1.2mdn.net",
        "imasdk.googleapis.com"
    )

    private val blockedHostSuffixes = arrayOf(
        ".doubleclick.net",
        ".googlesyndication.com",
        ".googleadservices.com",
        ".2mdn.net",
        ".adservice.google.com"
    )

    private val blockedUrlPatterns = arrayOf(
        "/api/stats/ads",
        "/api/stats/atr",
        "/pagead/",
        "/ptracking",
        "/get_midroll_info",
        "/youtubei/v1/player/ad_break",
        "/youtubei/v1/log_event",
        "adformat=",
        "ad_type=",
        "ad_cpn=",
        "ctier=l",
        "&oad=",
        "el=adunit",
        "doubleclick.net"
    )

    fun shouldBlockUrl(url: String, settings: ShieldSettings): Boolean {
        if (!settings.adBlockerEnabled || url.isEmpty()) return false

        val host = extractHostLowercase(url) ?: return false
        if (host in fastAllowHosts) return false

        if (host in blockedHosts) return true
        for (suffix in blockedHostSuffixes) {
            if (host.endsWith(suffix)) return true
        }

        // Check YouTube-specific ad/tracking endpoints without breaking video stream googlevideo.com
        if (host.contains("youtube.com") || host.contains("youtube-nocookie.com") || host.contains("google.com")) {
            val lower = url.lowercase()
            for (pattern in blockedUrlPatterns) {
                if (lower.contains(pattern)) return true
            }
            return false
        }

        // Block googlevideo ad-tagged segments specifically
        if (host.contains("googlevideo.com")) {
            return url.contains("&oad=", ignoreCase = true) ||
                url.contains("ctier=L", ignoreCase = true)
        }

        return false
    }

    /**
     * Zero-Uri-allocation host extractor for http(s) URLs.
     */
    private fun extractHostLowercase(url: String): String? {
        val schemeIdx = url.indexOf("://")
        if (schemeIdx < 0) return null
        val hostStart = schemeIdx + 3
        if (hostStart >= url.length) return null
        var hostEnd = url.length
        for (i in hostStart until url.length) {
            val c = url[i]
            if (c == '/' || c == '?' || c == '#' || c == ':') {
                hostEnd = i
                break
            }
        }
        if (hostEnd <= hostStart) return null
        return url.substring(hostStart, hostEnd).lowercase()
    }

    fun createEmptyResponse(): WebResourceResponse {
        return WebResourceResponse(
            "text/plain",
            "utf-8",
            204,
            "No Content",
            EMPTY_HEADERS,
            ByteArrayInputStream(EMPTY_BYTES)
        )
    }

    fun buildCosmeticFilterJs(settings: ShieldSettings): String {
        if (!settings.cosmeticFilterEnabled && !settings.hideShorts && !settings.focusMode) {
            return ""
        }

        val cacheKey = (if (settings.cosmeticFilterEnabled) 1 else 0) or
            (if (settings.hideShorts) 2 else 0) or
            (if (settings.focusMode) 4 else 0) or
            (if (settings.ecoModeEnabled) 8 else 0)

        return cosmeticJsCache.getOrPut(cacheKey) {
            compileCosmeticFilterJs(
                cosmetic = settings.cosmeticFilterEnabled,
                hideShorts = settings.hideShorts,
                focusMode = settings.focusMode,
                ecoMode = settings.ecoModeEnabled
            )
        }
    }

    private fun compileCosmeticFilterJs(
        cosmetic: Boolean,
        hideShorts: Boolean,
        focusMode: Boolean,
        ecoMode: Boolean
    ): String {
        val cssSelectors = mutableListOf<String>()
        if (cosmetic) {
            cssSelectors += listOf(
                "ytm-promoted-sparkles-web-renderer",
                "ytm-promoted-sparkles-text-search-renderer",
                "ytm-promoted-video-renderer",
                "ytm-companion-ad-renderer",
                "ytm-ad-slot-renderer",
                "ad-slot-renderer",
                "ytm-mealbar-promo-renderer",
                "ytm-statement-banner-renderer",
                "ytm-banner-promo-renderer",
                "ytd-ad-slot-renderer",
                "ytd-promoted-sparkles-web-renderer",
                "ytd-display-ad-renderer",
                "ytd-banner-promo-renderer",
                ".ytp-ad-module",
                ".ytp-ad-overlay-container",
                ".ytp-ad-text-overlay",
                ".ytp-ad-image-overlay",
                ".ytp-ad-progress-list",
                ".ytp-paid-content-overlay",
                ".ad-interrupting .ytp-ad-player-overlay",
                ".video-ads",
                "ytm-in-feed-ad-layout-renderer",
                ".masthead-ad-control"
            )
        }
        if (hideShorts) {
            cssSelectors += listOf(
                "ytm-reel-shelf-renderer",
                "a[href*='/shorts/']"
            )
        }
        if (focusMode) {
            cssSelectors += listOf(
                "ytm-comment-section-renderer",
                "ytm-item-section-renderer[section-identifier='comment-item-section']"
            )
        }

        val combinedCss = cssSelectors.joinToString(", ") +
            " { display: none !important; visibility: hidden !important; height: 0 !important; opacity: 0 !important; pointer-events: none !important; }"

        val debounceMs = if (ecoMode) 800 else 450
        val intervalMs = if (ecoMode) 3500 else 2200

        val autoSkipJs = if (cosmetic) {
            """
            var skipSelector = '.ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-skip-ad-button, button.ytp-ad-overlay-close-button';
            function purePlaySweepAds() {
              try {
                if (document.hidden) return;
                var btn = document.querySelector(skipSelector);
                if (btn && btn.offsetParent !== null) {
                  btn.click();
                  if (window.PurePlayBridge) window.PurePlayBridge.onCosmeticAdSkipped();
                }
                var player = document.querySelector('.html5-video-player');
                if (player && (player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting'))) {
                  var video = document.querySelector('video');
                  if (video && isFinite(video.duration) && video.duration > 0) {
                    video.muted = true;
                    video.currentTime = video.duration;
                    if (window.PurePlayBridge) window.PurePlayBridge.onCosmeticAdSkipped();
                  }
                }
              } catch (e) {}
            }
            """.trimIndent()
        } else {
            "function purePlaySweepAds() {}"
        }

        val escapedCss = combinedCss.replace("\\", "\\\\").replace("'", "\\'")

        return """
            (function() {
              var styleId = 'pureplay-shield-style';
              var styleEl = document.getElementById(styleId);
              if (!styleEl) {
                styleEl = document.createElement('style');
                styleEl.id = styleId;
                (document.head || document.documentElement).appendChild(styleEl);
              }
              styleEl.textContent = '$escapedCss';
              $autoSkipJs
              purePlaySweepAds();
              if (!window.__purePlayObserverAttached) {
                window.__purePlayObserverAttached = true;
                var sweepPending = false;
                var scheduleSweep = function() {
                  if (sweepPending || document.hidden) return;
                  sweepPending = true;
                  setTimeout(function() {
                    sweepPending = false;
                    purePlaySweepAds();
                  }, $debounceMs);
                };
                var target = document.getElementById('movie_player') ||
                  document.getElementById('player-container-id') ||
                  document.querySelector('.html5-video-player');
                var observer = null;
                if (target) {
                  observer = new MutationObserver(scheduleSweep);
                  observer.observe(target, { childList: true, subtree: true });
                }
                var timerId = setInterval(function() {
                  if (document.hidden) return;
                  var v = document.querySelector('video');
                  if (v && !v.paused) {
                    purePlaySweepAds();
                  }
                }, $intervalMs);
                window.addEventListener('pagehide', function() {
                  try { if (observer) observer.disconnect(); clearInterval(timerId); } catch (e) {}
                }, { once: true });
              }
            })();
        """.trimIndent()
    }
}
