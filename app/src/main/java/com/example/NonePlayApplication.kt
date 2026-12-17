package com.example

import android.app.Application
import android.content.ComponentCallbacks2
import android.graphics.Bitmap
import coil.ImageLoader
import coil.ImageLoaderFactory
import coil.disk.DiskCache
import coil.memory.MemoryCache
import coil.imageLoader
import com.example.data.remote.SharedHttpClient
import com.example.player.AppAudioEqualizerManager
import com.example.util.DevicePerformanceProfile
import com.example.util.WebViewStabilityHelper
import java.io.File

/**
 * Custom Application class configuring adaptive hardware-aware Coil image loading (RGB_565 bitmaps,
 * safe hardware-bitmap gating when DRM rendernodes are absent, tier-scaled memory/disk caches,
 * shared OkHttpClient), process-wide persisted Audio EQ, and automatic memory trimming on pressure.
 */
class NonePlayApplication : Application(), ImageLoaderFactory {

    override fun onCreate() {
        super.onCreate()
        WebViewStabilityHelper.purgeCorruptVariationsSeedFiles(this)
        val profile = DevicePerformanceProfile.init(this)
        SharedHttpClient.init(this, profile)
        AppAudioEqualizerManager.onAppStart(this)
    }

    override fun newImageLoader(): ImageLoader {
        val profile = DevicePerformanceProfile.init(this)
        val okHttp = SharedHttpClient.init(this, profile)
        return ImageLoader.Builder(this)
            .okHttpClient(okHttp)
            .bitmapConfig(profile.preferredBitmapConfig)
            .allowRgb565(profile.isLowRam)
            .allowHardware(WebViewStabilityHelper.shouldAllowHardwareBitmaps())
            .respectCacheHeaders(false)
            .crossfade(
                when {
                    !profile.enableCrossfadeAnimations -> 0
                    profile.isHighResDisplay -> 160
                    else -> 120
                }
            )
            .memoryCache {
                MemoryCache.Builder(this)
                    .maxSizePercent(profile.coilMemoryCachePercent)
                    .strongReferencesEnabled(true)
                    .weakReferencesEnabled(true)
                    .build()
            }
            .diskCache {
                DiskCache.Builder()
                    .directory(File(cacheDir, "image_cache"))
                    .maxSizeBytes(profile.coilDiskCacheMb * 1024L * 1024L)
                    .build()
            }
            .build()
    }

    @Suppress("DEPRECATION")
    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW) {
            runCatching {
                imageLoader.memoryCache?.clear()
            }
            SharedHttpClient.evictIdleConnections()
        }
    }

    override fun onLowMemory() {
        super.onLowMemory()
        runCatching {
            imageLoader.memoryCache?.clear()
        }
        SharedHttpClient.evictIdleConnections()
    }
}
