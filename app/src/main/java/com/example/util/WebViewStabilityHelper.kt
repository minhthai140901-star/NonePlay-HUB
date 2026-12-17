package com.example.util

import android.content.Context
import android.os.Build
import android.os.Handler
import android.view.View
import android.view.ViewGroup
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import coil.imageLoader
import com.example.data.remote.SharedHttpClient
import java.io.File
import java.util.concurrent.atomic.AtomicInteger

/**
 * Centralized Chromium WebView & Graphics stability, missing-rendernode mitigation, memory
 * reclamation, and dead-renderer crash recovery helper.
 *
 * Addresses two linked runtime failure modes on virtualized/headless GPUs and low-RAM phones:
 * 1. `E/platform: Failed to open rendernode: No such file or directory` (no /dev/dri/renderD*
 *    hardware render node on headless/virtualized devices -> gralloc hardware bitmaps, offscreen
 *    GPU tile prerasterization, and hardware FBO layers fail to open a DRM render node).
 * 2. `E/chromium: Renderer process crash detected (code -1)` (LMKD/OOM kill or GPU/SwiftShader
 *    crash in the single shared Chromium sandboxed renderer process).
 *
 * On real physical phones (Qualcomm Adreno / ARM Mali / Exynos / PowerVR / Pixel DRM GPUs),
 * full hardware acceleration and hardware bitmaps remain active for peak video & scrolling FPS.
 */
object WebViewStabilityHelper {

    const val MAX_AUTO_RECOVERY_ATTEMPTS = 2
    private const val WEBVIEW_HANDOFF_COOLDOWN_MS = 260L

    private val rendererCrashCount = AtomicInteger(0)

    @Volatile
    private var lastWebViewDestroyedMs: Long = 0L

    @Volatile
    private var cachedSoftwareGpuEnv: Boolean? = null

    @Volatile
    private var cachedMissingRenderNode: Boolean? = null

    @Volatile
    private var serviceWorkerGuardConfigured: Boolean = false

    @Volatile
    private var cachedDefaultVideoPoster: android.graphics.Bitmap? = null

    /**
     * Detects virtualized/emulator or missing-GPU-node environments where hardware FBO layers,
     * hardware bitmaps, and offscreen GPU prerasterization are unstable.
     */
    fun isVirtualizedOrMissingRenderNode(): Boolean {
        cachedSoftwareGpuEnv?.let { return it }
        val detected = computeIsVirtualizedOrMissingRenderNode(
            fingerprint = Build.FINGERPRINT.orEmpty(),
            hardware = Build.HARDWARE.orEmpty(),
            model = Build.MODEL.orEmpty(),
            product = Build.PRODUCT.orEmpty(),
            hasRenderNode = hasHardwareGpuDeviceNode(),
            device = Build.DEVICE.orEmpty(),
            board = Build.BOARD.orEmpty(),
            manufacturer = Build.MANUFACTURER.orEmpty()
        )
        cachedSoftwareGpuEnv = detected
        return detected
    }

    /**
     * True specifically when the environment lacks a DRM/hardware GPU render node (e.g., cloud
     * emulators / headless SwiftShader containers where `/dev/dri/renderD*` does not exist).
     */
    fun isMissingRenderNodeEnvironment(): Boolean {
        cachedMissingRenderNode?.let { return it }
        val isEmulator = isEmulatorBuild(
            fingerprint = Build.FINGERPRINT.orEmpty(),
            hardware = Build.HARDWARE.orEmpty(),
            model = Build.MODEL.orEmpty(),
            product = Build.PRODUCT.orEmpty(),
            device = Build.DEVICE.orEmpty(),
            board = Build.BOARD.orEmpty(),
            manufacturer = Build.MANUFACTURER.orEmpty()
        )
        val hasDrm = hasDrmRenderNodeOnly()
        val hasAnyGpu = hasHardwareGpuDeviceNode()
        val missing = (isEmulator && !hasDrm) || (!isEmulator && !hasAnyGpu)
        cachedMissingRenderNode = missing
        return missing
    }

    /**
     * Coil `Bitmap.Config.HARDWARE` allocates `AHardwareBuffer`s via gralloc/minigbm which open
     * `/dev/dri/renderD128`. Disable hardware bitmaps on virtualized/missing-rendernode devices
     * while keeping them enabled on real physical phones.
     */
    fun shouldAllowHardwareBitmaps(): Boolean = !isVirtualizedOrMissingRenderNode()

    /**
     * Enables DCI-P3 Wide Color Gamut on physical OLED/AMOLED flagships while avoiding extra
     * EGL/DRM surface probing on headless emulators lacking `/dev/dri/renderD*`.
     */
    fun shouldEnableWideColorGamut(): Boolean = !isMissingRenderNodeEnvironment()

    internal fun computeIsVirtualizedOrMissingRenderNode(
        fingerprint: String,
        hardware: String,
        model: String,
        product: String,
        hasRenderNode: Boolean,
        device: String = "",
        board: String = "",
        manufacturer: String = ""
    ): Boolean {
        val isEmulatorLike = isEmulatorBuild(
            fingerprint = fingerprint,
            hardware = hardware,
            model = model,
            product = product,
            device = device,
            board = board,
            manufacturer = manufacturer
        )
        return isEmulatorLike || !hasRenderNode
    }

    internal fun isEmulatorBuild(
        fingerprint: String,
        hardware: String,
        model: String,
        product: String,
        device: String = "",
        board: String = "",
        manufacturer: String = ""
    ): Boolean {
        val fp = fingerprint.lowercase()
        val hw = hardware.lowercase()
        val mdl = model.lowercase()
        val prod = product.lowercase()
        val dev = device.lowercase()
        val brd = board.lowercase()
        val mfg = manufacturer.lowercase()
        return fp.contains("generic") ||
            fp.contains("emulator") ||
            fp.contains("vsoc") ||
            fp.contains("cuttlefish") ||
            hw.contains("goldfish") ||
            hw.contains("ranchu") ||
            hw.contains("cutf") ||
            hw.contains("vsoc") ||
            hw.contains("vbox") ||
            mdl.contains("emulator") ||
            mdl.contains("sdk_gphone") ||
            mdl.contains("cuttlefish") ||
            prod.contains("sdk_gphone") ||
            prod.contains("emulator") ||
            prod.contains("cf_x86") ||
            prod.contains("cf_arm") ||
            prod.contains("aosp_cf") ||
            dev.contains("emu") ||
            dev.contains("vsoc") ||
            dev.contains("generic") ||
            brd.contains("goldfish") ||
            brd.contains("cutf") ||
            mfg.contains("genymotion")
    }

    private fun hasDrmRenderNodeOnly(): Boolean {
        return runCatching {
            val driDir = File("/dev/dri")
            if (!driDir.exists()) return@runCatching false
            // On SELinux-restricted real devices listFiles() may return null -> check renderD128 directly
            val entries = driDir.listFiles()
            if (entries != null) {
                entries.any { it.name.startsWith("renderD") && it.canRead() }
            } else {
                val defaultNode = File("/dev/dri/renderD128")
                defaultNode.exists() && defaultNode.canRead()
            }
        }.getOrDefault(false)
    }

    /**
     * Checks for either a DRM render node (`/dev/dri/renderD*`) OR a native mobile GPU device node
     * (`/dev/kgsl-3d0` Qualcomm Adreno, `/dev/mali0` ARM Mali, `/dev/pvrsrvkm` PowerVR,
     * `/dev/nvhost-gpu` Tegra) so real physical Android phones are never misclassified.
     */
    private fun hasHardwareGpuDeviceNode(): Boolean {
        if (hasDrmRenderNodeOnly()) return true
        return runCatching {
            val mobileGpuNodes = listOf(
                "/dev/kgsl-3d0",
                "/dev/mali0",
                "/dev/mali",
                "/dev/pvrsrvkm",
                "/dev/pvr_sync",
                "/dev/nvhost-gpu"
            )
            if (mobileGpuNodes.any { File(it).exists() }) return@runCatching true
            // If /dev cannot be listed due to strict SELinux on a non-emulator real phone, assume real GPU
            val devDir = File("/dev")
            devDir.listFiles() == null
        }.getOrDefault(true)
    }

    fun recordRendererCrash(): Int = rendererCrashCount.incrementAndGet()

    fun getRendererCrashCount(): Int = rendererCrashCount.get()

    internal fun resetForTesting() {
        rendererCrashCount.set(0)
        lastWebViewDestroyedMs = 0L
        cachedSoftwareGpuEnv = null
        cachedMissingRenderNode = null
        serviceWorkerGuardConfigured = false
    }

    /**
     * Returns remaining milliseconds (0..260ms) to pause before spawning a fresh WebView right
     * after another WebView was destroyed, preventing same-frame Chromium renderer teardown races.
     */
    fun remainingTeardownCooldownMs(nowMs: Long = System.currentTimeMillis()): Long {
        val last = lastWebViewDestroyedMs
        if (last <= 0L) return 0L
        val elapsed = nowMs - last
        return if (elapsed in 0 until WEBVIEW_HANDOFF_COOLDOWN_MS) {
            WEBVIEW_HANDOFF_COOLDOWN_MS - elapsed
        } else {
            0L
        }
    }

    /**
     * Prefers the lightweight embed player (~70 MB renderer RAM) over the full m.youtube.com SPA
     * (~300 MB renderer RAM) on virtualized/missing-rendernode GPUs or after a renderer crash.
     * Real physical phones with hardware GPUs stay on the user's preferred mode.
     */
    fun shouldPreferLightweightEmbed(
        virtualizedEnv: Boolean = isVirtualizedOrMissingRenderNode(),
        crashCount: Int = rendererCrashCount.get()
    ): Boolean = virtualizedEnv || crashCount > 0

    /**
     * Limits automatic crash respawns to 1 on missing-rendernode/virtualized environments so a
     * broken headless GPU never thrashes in a multi-crash logcat loop, while physical phones allow 2.
     */
    fun maxAutoRecoveryAttempts(
        missingRenderNode: Boolean = isMissingRenderNodeEnvironment(),
        virtualizedEnv: Boolean = isVirtualizedOrMissingRenderNode()
    ): Int = if (missingRenderNode || virtualizedEnv) 1 else MAX_AUTO_RECOVERY_ATTEMPTS

    /**
     * Disables WebGL/WebGL2 shader probing, Service Worker registration, and heavy CSS blur/backdrop
     * layers when no DRM render node exists or after a renderer crash.
     */
    fun shouldDisableWebGlAndHeavyEffects(
        missingRenderNode: Boolean = isMissingRenderNodeEnvironment(),
        virtualizedEnv: Boolean = isVirtualizedOrMissingRenderNode(),
        crashCount: Int = rendererCrashCount.get()
    ): Boolean = missingRenderNode || virtualizedEnv || crashCount > 0

    /**
     * Selects safe WebView layer compositing:
     * - Video-playing WebViews MUST always use `LAYER_TYPE_NONE` (never `LAYER_TYPE_SOFTWARE`)
     *   because forcing software View layers on HTML5 `<video>` surfaces crashes Chromium's
     *   sandboxed renderer process (`code -1`) during MediaCodec / SwiftShader compositing.
     * - Non-video WebViews (e.g. sign-in pages) safely use `LAYER_TYPE_SOFTWARE` when the
     *   environment lacks a DRM render node, is virtualized, or has recovered from a crash.
     */
    fun shouldUseSoftwareLayer(
        isVideoSurface: Boolean,
        crashCount: Int = rendererCrashCount.get(),
        missingRenderNode: Boolean = isMissingRenderNodeEnvironment(),
        virtualizedEnv: Boolean = isVirtualizedOrMissingRenderNode()
    ): Boolean {
        if (isVideoSurface) return false
        return missingRenderNode || virtualizedEnv || crashCount > 0
    }

    /**
     * Progressive backoff before respawning a crashed Chromium renderer so LMKD and Chromium
     * completely finish reaping the dead sandboxed process before creating a fresh one.
     */
    fun computeRecoveryDelayMs(attemptNumber: Int): Long {
        return when (attemptNumber) {
            1 -> 1000L
            2 -> 2000L
            else -> 3000L
        }
    }

    /**
     * Returns a tiny 1x1 black software Bitmap for `WebChromeClient.getDefaultVideoPoster()` so
     * Chromium never allocates a hardware-backed default video poster surface on missing-rendernode GPUs.
     */
    fun createSafeDefaultVideoPoster(): android.graphics.Bitmap {
        val existing = cachedDefaultVideoPoster
        if (existing != null && !existing.isRecycled) return existing
        return android.graphics.Bitmap.createBitmap(1, 1, android.graphics.Bitmap.Config.ARGB_8888).apply {
            eraseColor(android.graphics.Color.BLACK)
            cachedDefaultVideoPoster = this
        }
    }

    /**
     * Lazily configures Android's Chromium ServiceWorkerController (API 24+) once on first WebView
     * creation to harden SW file access and prevent heavy background YouTube SW threads from
     * exhausting sandboxed renderer RAM on missing-rendernode/virtualized devices.
     */
    private fun configureServiceWorkerGuardOnce() {
        if (serviceWorkerGuardConfigured) return
        serviceWorkerGuardConfigured = true
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            runCatching {
                val swController = android.webkit.ServiceWorkerController.getInstance()
                swController.serviceWorkerWebSettings.apply {
                    allowFileAccess = false
                    allowContentAccess = false
                    if (shouldDisableWebGlAndHeavyEffects()) {
                        blockNetworkLoads = true
                    }
                }
            }
        }
    }

    /**
     * Applies low-VRAM, missing-rendernode-safe WebView layer & WebSettings configuration.
     */
    fun applyStableWebViewConfig(
        webView: WebView,
        isVideoSurface: Boolean
    ) {
        configureServiceWorkerGuardOnce()
        runCatching {
            val layerType = if (shouldUseSoftwareLayer(isVideoSurface)) {
                View.LAYER_TYPE_SOFTWARE
            } else {
                View.LAYER_TYPE_NONE
            }
            webView.setLayerType(layerType, null)
        }

        webView.settings.apply {
            // Disabling offscreenPreRaster prevents Chromium from allocating large offscreen GPU tiles
            // that trigger `Failed to open rendernode` & renderer OOM kills (code -1)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                offscreenPreRaster = false
            }
            setNeedInitialFocus(false)
            cacheMode = WebSettings.LOAD_DEFAULT
        }
        applySecurityHardening(webView)
    }

    private val YOUTUBE_DOCUMENT_START_ORIGINS = setOf(
        "https://www.youtube.com",
        "https://m.youtube.com",
        "https://www.youtube-nocookie.com"
    )

    /**
     * Installs the low-memory codec/WebGL/ServiceWorker renderer guard at Chromium `DOCUMENT_START`
     * (synchronously BEFORE any YouTube `<head>` script runs) so YouTube's player sees H.264-only
     * and WebGL-disabled capabilities on frame 0 instead of racing with `onPageStarted`.
     */
    fun installDocumentStartRendererGuard(webView: WebView) {
        if (!shouldDisableWebGlAndHeavyEffects() && !shouldConstrainSoftwareVideoResolution()) return
        runCatching {
            if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
                val guardJs = buildLowMemoryRendererGuardJs(
                    constrainVideoQuality = shouldConstrainSoftwareVideoResolution(),
                    disableWebGlAndHeavyEffects = shouldDisableWebGlAndHeavyEffects(),
                    ultraLowQuality = rendererCrashCount.get() > 0
                )
                WebViewCompat.addDocumentStartJavaScript(
                    webView,
                    guardJs,
                    YOUTUBE_DOCUMENT_START_ORIGINS
                )
            }
        }
    }

    /**
     * Enforces defense-in-depth WebView security invariants across every WebView instance:
     * - Blocks mixed HTTP/HTTPS content and cleartext subresources.
     * - Disables local file, content provider, file-URL, and universal cross-origin access.
     * - Disables legacy WebSQL/geolocation and enables Safe Browsing on Android 8+.
     */
    @Suppress("DEPRECATION")
    fun applySecurityHardening(webView: WebView) {
        webView.settings.apply {
            allowFileAccess = false
            allowContentAccess = false
            allowFileAccessFromFileURLs = false
            allowUniversalAccessFromFileURLs = false
            setGeolocationEnabled(false)
            databaseEnabled = false
            saveFormData = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                safeBrowsingEnabled = true
            }
        }
    }

    /**
     * Releases image/HTTP memory immediately when the Chromium renderer crashes or memory is tight,
     * giving the respawned sandboxed renderer process maximum headroom.
     */
    fun reclaimMemoryForRenderer(context: Context?) {
        val appCtx = context?.applicationContext ?: return
        runCatching {
            appCtx.imageLoader.memoryCache?.clear()
        }
        runCatching {
            SharedHttpClient.evictIdleConnections()
        }
    }

    /**
     * Proactively frees app-side image/socket buffers before spawning a WebView on virtualized,
     * missing-rendernode, or crash-recovering devices so LMKD does not SIGKILL (code -1) the
     * sandboxed Chromium renderer process under combined RAM pressure.
     */
    fun prepareMemoryForWebView(context: Context?) {
        if (isVirtualizedOrMissingRenderNode() || rendererCrashCount.get() > 0) {
            reclaimMemoryForRenderer(context)
        }
    }

    /**
     * Trims RAM-only WebView cache (`clearCache(false)`) and app image/socket buffers when switching
     * videos on virtualized/missing-rendernode environments so multi-video sessions stay flat in RAM.
     */
    fun trimWebViewMemoryOnNavigation(view: WebView?, context: Context?) {
        if (isVirtualizedOrMissingRenderNode() || rendererCrashCount.get() > 0) {
            runCatching { view?.clearCache(false) }
            reclaimMemoryForRenderer(context)
        }
    }

    /**
     * Removes stale or unsigned Chromium `variations_seed` / `variations_seed_new` files inside
     * `app_webview/` BEFORE Chromium WebView initializes (must only be called at app startup prior
     * to any `WebView` construction). Never touches cookies, local storage, or profile databases.
     */
    fun purgeCorruptVariationsSeedFiles(context: Context?) {
        val dataDirPath = context?.applicationContext?.applicationInfo?.dataDir ?: return
        purgeVariationsSeedFilesInDir(File(dataDirPath, "app_webview"))
    }

    internal fun purgeVariationsSeedFilesInDir(appWebViewDir: File): Int {
        if (!appWebViewDir.exists() || !appWebViewDir.isDirectory) return 0
        var removed = 0
        val seedFileNames = arrayOf("variations_seed", "variations_seed_new")
        for (name in seedFileNames) {
            val file = File(appWebViewDir, name)
            if (file.exists() && file.isFile) {
                if (runCatching { file.delete() }.getOrDefault(false)) {
                    removed += 1
                }
            }
        }
        return removed
    }

    /**
     * On virtualized/missing-DRM-rendernode GPUs (software VP9/AV1 decoding) or after a renderer
     * OOM crash, cap YouTube web playback to 360p/240p so software MediaCodec frame buffers do not
     * exhaust Chromium's sandboxed renderer RAM (~70% reduction). Real physical phones stay uncapped.
     */
    fun shouldConstrainSoftwareVideoResolution(
        virtualizedEnv: Boolean = isVirtualizedOrMissingRenderNode(),
        crashCount: Int = rendererCrashCount.get()
    ): Boolean = virtualizedEnv || crashCount > 0

    /**
     * Filters non-essential heavy YouTube background resources (Service Worker scripts, animated
     * WebP preview sprites, storyboard scrub sheets, QoE/attestation pings) that spike Chromium
     * renderer heap & SwiftShader texture memory on virtualized/missing-rendernode GPUs.
     * Never blocks core video streams (`googlevideo.com`), static thumbnails, or player scripts.
     */
    fun shouldBlockResourceForStability(
        url: String,
        restrictHeavyResources: Boolean = shouldDisableWebGlAndHeavyEffects(),
        isEmbeddedPlayerWebView: Boolean = false
    ): Boolean {
        if (!restrictHeavyResources || url.isEmpty()) return false
        val lower = url.lowercase()
        if (lower.contains("googlevideo.com")) return false
        if (isEmbeddedPlayerWebView && (lower.contains("/live_chat") || lower.contains("/youtubei/v1/live_chat"))) {
            return true
        }
        return lower.contains("/sw.js") ||
            lower.contains("sw.js_data") ||
            lower.contains("/an_webp/") ||
            lower.contains("storyboard") ||
            lower.contains("/api/stats/qoe") ||
            lower.contains("/api/stats/atr") ||
            lower.contains("/api/stats/watchtime") ||
            lower.contains("/youtubei/v1/att/") ||
            lower.contains("/youtubei/v1/log_event") ||
            lower.contains("/youtubei/v1/guide")
    }

    /**
     * Lightweight renderer-stability script that disables YouTube's GPU-heavy Ambient Mode
     * 60fps canvas blur (`ytm-cinematic-container-renderer`), optionally neutralizes WebGL/WebGL2,
     * OffscreenCanvas, heavy software AV1/VP9 codecs (forcing lightweight H.264), Service Worker
     * registration, & CSS backdrop-filter on missing-rendernode GPUs, and caps software-decoded
     * video quality to prevent `code -1` renderer crashes.
     */
    fun buildLowMemoryRendererGuardJs(
        constrainVideoQuality: Boolean,
        disableWebGlAndHeavyEffects: Boolean = shouldDisableWebGlAndHeavyEffects(),
        ultraLowQuality: Boolean = rendererCrashCount.get() > 0
    ): String {
        val targetQuality = if (ultraLowQuality) "small" else "medium"
        val webGlAndSwGuard = if (disableWebGlAndHeavyEffects) {
            """
            if (!window.__nonePlayGpuGuardHooked) {
              window.__nonePlayGpuGuardHooked = true;
              try {
                if (typeof window.OffscreenCanvas !== 'undefined') {
                  Object.defineProperty(window, 'OffscreenCanvas', { configurable: true, get: function() { return undefined; } });
                }
              } catch (e) {}
              try {
                if (window.HTMLCanvasElement && HTMLCanvasElement.prototype.getContext) {
                  var origGetContext = HTMLCanvasElement.prototype.getContext;
                  HTMLCanvasElement.prototype.getContext = function(type, attrs) {
                    var t = (type || '').toLowerCase();
                    if (t === 'webgl' || t === 'webgl2' || t === 'experimental-webgl' || t === 'bitmaprenderer' || t === 'webgpu') {
                      return null;
                    }
                    return origGetContext.call(this, type, attrs);
                  };
                }
              } catch (e) {}
              try {
                var isHeavySoftwareCodec = function(mime) {
                  var m = (mime || '').toLowerCase();
                  return m.indexOf('av01') >= 0 || m.indexOf('vp09') >= 0 || m.indexOf('vp9') >= 0;
                };
                if (window.MediaSource && typeof MediaSource.isTypeSupported === 'function') {
                  var origMseSupport = MediaSource.isTypeSupported.bind(MediaSource);
                  MediaSource.isTypeSupported = function(mime) {
                    if (isHeavySoftwareCodec(mime)) {
                      return false;
                    }
                    return origMseSupport(mime);
                  };
                }
                if (window.HTMLMediaElement && HTMLMediaElement.prototype.canPlayType) {
                  var origCanPlay = HTMLMediaElement.prototype.canPlayType;
                  HTMLMediaElement.prototype.canPlayType = function(mime) {
                    if (isHeavySoftwareCodec(mime)) {
                      return '';
                    }
                    return origCanPlay.call(this, mime);
                  };
                }
                if (navigator && navigator.mediaCapabilities && typeof navigator.mediaCapabilities.decodingInfo === 'function') {
                  var origDecodeInfo = navigator.mediaCapabilities.decodingInfo.bind(navigator.mediaCapabilities);
                  navigator.mediaCapabilities.decodingInfo = function(cfg) {
                    var ct = cfg && cfg.video && cfg.video.contentType || '';
                    if (isHeavySoftwareCodec(ct)) {
                      return Promise.resolve({ supported: false, smooth: false, powerEfficient: false });
                    }
                    return origDecodeInfo(cfg);
                  };
                }
              } catch (e) {}
              try {
                if (navigator && navigator.serviceWorker && navigator.serviceWorker.register) {
                  navigator.serviceWorker.register = function() {
                    return Promise.reject(new Error('ServiceWorker disabled for low-memory stability'));
                  };
                }
              } catch (e) {}
            }
            """.trimIndent()
        } else ""

        val extraBlurCss = if (disableWebGlAndHeavyEffects) {
            " *, *::before, *::after { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; } .ytp-ambient-mode-layer, ytm-cinematic-container-renderer { display: none !important; }"
        } else ""

        val qualityGuard = if (constrainVideoQuality) {
            """
            try {
              var exp = Date.now() + 86400000;
              var qVal = JSON.stringify({ data: '$targetQuality', expiration: exp, creation: Date.now() });
              if (window.localStorage) {
                window.localStorage.setItem('yt-player-quality', qVal);
                window.localStorage.setItem('yt-player-cinematics', 'false');
              }
            } catch (e) {}
            var capQuality = function() {
              try {
                var mp = document.getElementById('movie_player');
                if (mp) {
                  if (typeof mp.setPlaybackQualityRange === 'function') {
                    mp.setPlaybackQualityRange('tiny', '$targetQuality');
                  }
                  if (typeof mp.setPlaybackQuality === 'function') {
                    mp.setPlaybackQuality('$targetQuality');
                  }
                }
              } catch (e) {}
            };
            capQuality();
            if (!window.__nonePlayQualityCapScheduled) {
              window.__nonePlayQualityCapScheduled = true;
              setTimeout(capQuality, 900);
              setTimeout(capQuality, 2400);
            }
            """.trimIndent()
        } else ""

        return """
            (function() {
              try {
                $webGlAndSwGuard
                var cid = 'noneplay-renderer-guard-style';
                var cel = document.getElementById(cid);
                if (!cel) {
                  cel = document.createElement('style');
                  cel.id = cid;
                  (document.head || document.documentElement).appendChild(cel);
                }
                cel.textContent = 'ytm-cinematic-container-renderer, .ytp-cinematic-container, #cinematics, canvas.ytp-cinematic-canvas { display: none !important; visibility: hidden !important; }$extraBlurCss';
                $qualityGuard
              } catch (e) {}
            })();
        """.trimIndent()
    }

    private val destroyedWebViews = java.util.Collections.synchronizedSet(
        java.util.Collections.newSetFromMap(java.util.WeakHashMap<WebView, Boolean>())
    )

    /**
     * Marks a WebView as destroyed once; returns true only on the first call so
     * `onRenderProcessGone`, `AndroidView.onRelease`, and `DisposableEffect` never double-destroy.
     */
    private fun markDestroyedOnce(view: WebView): Boolean = destroyedWebViews.add(view)

    /**
     * Safe teardown specifically for `onRenderProcessGone`:
     * The native renderer process is ALREADY dead, so we MUST NOT call `stopLoading()` or
     * `onPause()` (which dispatch IPC to the dead process). Instead, detach immediately, clear
     * clients & JS interfaces, reclaim app memory, and defer `destroy()` off Chromium's callback stack.
     */
    fun destroyAfterRendererGone(
        view: WebView?,
        mainHandler: Handler,
        jsInterfaceName: String? = null
    ) {
        if (view == null || !markDestroyedOnce(view)) return
        lastWebViewDestroyedMs = System.currentTimeMillis()
        val ctx = view.context
        runCatching {
            view.webViewClient = WebViewClient()
            view.webChromeClient = null
            if (jsInterfaceName != null) {
                view.removeJavascriptInterface(jsInterfaceName)
            }
            (view.parent as? ViewGroup)?.removeView(view)
            view.removeAllViews()
        }
        reclaimMemoryForRenderer(ctx)
        mainHandler.post {
            runCatching { view.destroy() }
        }
    }

    /**
     * Safe teardown for normal live WebView disposal (leaving screen / closing player / AndroidView.onRelease).
     */
    fun destroyLiveWebView(
        view: WebView?,
        jsInterfaceName: String? = null
    ) {
        if (view == null || !markDestroyedOnce(view)) return
        lastWebViewDestroyedMs = System.currentTimeMillis()
        runCatching {
            view.webViewClient = WebViewClient()
            view.webChromeClient = null
            if (jsInterfaceName != null) {
                view.removeJavascriptInterface(jsInterfaceName)
            }
            view.stopLoading()
            view.onPause()
            (view.parent as? ViewGroup)?.removeView(view)
            view.removeAllViews()
            view.destroy()
        }
    }

    /**
     * Safe JS evaluation wrapper that quietly absorbs exceptions if a WebView is mid-teardown
     * or recovering from a renderer crash.
     */
    fun safeEvaluateJs(view: WebView?, script: String) {
        if (view == null || script.isEmpty() || destroyedWebViews.contains(view)) return
        runCatching {
            view.evaluateJavascript(script, null)
        }
    }
}
