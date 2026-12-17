package com.example.util

import android.app.ActivityManager
import android.content.Context
import android.graphics.Bitmap
import android.os.Build

/**
 * Hardware performance tier detected at runtime so NonePlay automatically scales
 * image caches, HTTP concurrency, thumbnail resolution, bitmap color depth, LRU caches,
 * and animations across budget 2-3 GB Android Go phones, mid-range devices, and
 * flagship high-DPI / 90-144Hz OLED phones.
 */
enum class DeviceTier {
    LOW_RAM,
    STANDARD,
    HIGH_END
}

data class DeviceRuntimeProfile(
    val tier: DeviceTier,
    val totalRamMb: Long,
    val cpuCores: Int,
    val isLowRamDevice: Boolean,
    val densityDpi: Int = 420,
    val isHighResDisplay: Boolean = false,
    val preferredBitmapConfig: Bitmap.Config = Bitmap.Config.RGB_565,
    val coilMemoryCachePercent: Double,
    val coilDiskCacheMb: Long,
    val httpCacheMb: Long,
    val maxHttpRequests: Int,
    val maxHttpRequestsPerHost: Int,
    val categoryLruSize: Int,
    val channelFeedLruSize: Int,
    val defaultFeedLimit: Int,
    val ecoFeedLimit: Int,
    val thumbnailWidthPx: Int,
    val thumbnailHeightPx: Int,
    val enableCrossfadeAnimations: Boolean,
    val enableShimmerAnimations: Boolean
) {
    val isLowRam: Boolean get() = tier == DeviceTier.LOW_RAM
}

object DevicePerformanceProfile {

    @Volatile
    private var cachedProfile: DeviceRuntimeProfile? = null

    fun init(context: Context): DeviceRuntimeProfile {
        return cachedProfile ?: synchronized(this) {
            cachedProfile ?: detect(context.applicationContext).also { cachedProfile = it }
        }
    }

    fun current(): DeviceRuntimeProfile {
        return cachedProfile ?: buildProfile(
            tier = DeviceTier.STANDARD,
            totalRamMb = 4096L,
            cpuCores = 4,
            isLowRamDevice = false
        )
    }

    /**
     * Pure deterministic classifier used by both runtime detection and unit tests.
     */
    fun classify(
        isLowRamDevice: Boolean,
        totalRamMb: Long,
        cpuCores: Int
    ): DeviceTier {
        if (isLowRamDevice || totalRamMb in 1L..3584L || cpuCores <= 4 && totalRamMb <= 4096L) {
            return DeviceTier.LOW_RAM
        }
        if (totalRamMb >= 7168L && cpuCores >= 6) {
            return DeviceTier.HIGH_END
        }
        return DeviceTier.STANDARD
    }

    fun buildProfile(
        tier: DeviceTier,
        totalRamMb: Long,
        cpuCores: Int,
        isLowRamDevice: Boolean,
        densityDpi: Int = 420
    ): DeviceRuntimeProfile {
        val highRes = DisplayOptimizationHelper.isHighDensityDisplay(densityDpi)
        return when (tier) {
            DeviceTier.LOW_RAM -> DeviceRuntimeProfile(
                tier = tier,
                totalRamMb = totalRamMb,
                cpuCores = cpuCores,
                isLowRamDevice = isLowRamDevice,
                densityDpi = densityDpi,
                isHighResDisplay = false,
                preferredBitmapConfig = Bitmap.Config.RGB_565,
                coilMemoryCachePercent = 0.10,
                coilDiskCacheMb = 16L,
                httpCacheMb = 4L,
                maxHttpRequests = 8,
                maxHttpRequestsPerHost = 3,
                categoryLruSize = 4,
                channelFeedLruSize = 6,
                defaultFeedLimit = 14,
                ecoFeedLimit = 10,
                thumbnailWidthPx = 480,
                thumbnailHeightPx = 270,
                enableCrossfadeAnimations = false,
                enableShimmerAnimations = false
            )

            DeviceTier.STANDARD -> DeviceRuntimeProfile(
                tier = tier,
                totalRamMb = totalRamMb,
                cpuCores = cpuCores,
                isLowRamDevice = isLowRamDevice,
                densityDpi = densityDpi,
                isHighResDisplay = highRes,
                preferredBitmapConfig = if (highRes) Bitmap.Config.ARGB_8888 else Bitmap.Config.RGB_565,
                coilMemoryCachePercent = 0.16,
                coilDiskCacheMb = 36L,
                httpCacheMb = 10L,
                maxHttpRequests = 16,
                maxHttpRequestsPerHost = 5,
                categoryLruSize = 8,
                channelFeedLruSize = 12,
                defaultFeedLimit = 20,
                ecoFeedLimit = 14,
                thumbnailWidthPx = if (highRes) 800 else 640,
                thumbnailHeightPx = if (highRes) 450 else 360,
                enableCrossfadeAnimations = true,
                enableShimmerAnimations = true
            )

            DeviceTier.HIGH_END -> DeviceRuntimeProfile(
                tier = tier,
                totalRamMb = totalRamMb,
                cpuCores = cpuCores,
                isLowRamDevice = isLowRamDevice,
                densityDpi = densityDpi,
                isHighResDisplay = highRes,
                preferredBitmapConfig = Bitmap.Config.ARGB_8888,
                coilMemoryCachePercent = 0.24,
                coilDiskCacheMb = 64L,
                httpCacheMb = 16L,
                maxHttpRequests = 24,
                maxHttpRequestsPerHost = 6,
                categoryLruSize = 12,
                channelFeedLruSize = 18,
                defaultFeedLimit = 24,
                ecoFeedLimit = 16,
                thumbnailWidthPx = if (densityDpi >= 480) 1080 else 960,
                thumbnailHeightPx = if (densityDpi >= 480) 608 else 540,
                enableCrossfadeAnimations = true,
                enableShimmerAnimations = true
            )
        }
    }

    private fun detect(appContext: Context): DeviceRuntimeProfile {
        val am = runCatching {
            appContext.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
        }.getOrNull()

        val isLowRamDevice = runCatching { am?.isLowRamDevice == true }.getOrDefault(false)
        val totalRamMb = runCatching {
            val memInfo = ActivityManager.MemoryInfo()
            am?.getMemoryInfo(memInfo)
            memInfo.totalMem / (1024L * 1024L)
        }.getOrDefault(4096L).coerceAtLeast(512L)

        val cpuCores = runCatching {
            Runtime.getRuntime().availableProcessors()
        }.getOrDefault(4).coerceAtLeast(1)

        val densityDpi = runCatching {
            appContext.resources.displayMetrics.densityDpi
        }.getOrDefault(420).coerceAtLeast(160)

        // Older Android 7-8 devices or virtualized/missing-rendernode emulators benefit from
        // lean RGB_565 bitmaps & smaller Coil caches so Chromium's renderer keeps maximum RAM headroom.
        val isVirtualized = WebViewStabilityHelper.isVirtualizedOrMissingRenderNode()
        val adjustedLowRam = isLowRamDevice || (Build.VERSION.SDK_INT <= Build.VERSION_CODES.O_MR1 && totalRamMb <= 4096L)
        val tier = classify(
            isLowRamDevice = adjustedLowRam,
            totalRamMb = totalRamMb,
            cpuCores = cpuCores
        )
        val baseProfile = buildProfile(
            tier = tier,
            totalRamMb = totalRamMb,
            cpuCores = cpuCores,
            isLowRamDevice = adjustedLowRam,
            densityDpi = densityDpi
        )
        return if (isVirtualized) {
            baseProfile.copy(
                preferredBitmapConfig = Bitmap.Config.RGB_565,
                coilMemoryCachePercent = baseProfile.coilMemoryCachePercent.coerceAtMost(0.12),
                thumbnailWidthPx = baseProfile.thumbnailWidthPx.coerceAtMost(640),
                thumbnailHeightPx = baseProfile.thumbnailHeightPx.coerceAtMost(360)
            )
        } else {
            baseProfile
        }
    }
}
