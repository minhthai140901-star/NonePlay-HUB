package com.example.data.local

import android.content.Context
import android.webkit.WebStorage
import coil.annotation.ExperimentalCoilApi
import coil.imageLoader
import com.example.data.remote.SharedHttpClient
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.util.Locale

data class CacheClearResult(
    val freedBytes: Long,
    val remainingBytes: Long
)

object CacheManager {

    suspend fun measureCacheBytes(context: Context): Long = withContext(Dispatchers.IO) {
        directorySize(context.cacheDir) + directorySize(context.codeCacheDir)
    }

    @OptIn(ExperimentalCoilApi::class)
    suspend fun clearAllCache(context: Context): CacheClearResult {
        val beforeBytes = measureCacheBytes(context)

        // Clear Coil memory & disk cache + shared HTTP cache
        runCatching {
            context.imageLoader.memoryCache?.clear()
            withContext(Dispatchers.IO) {
                context.imageLoader.diskCache?.clear()
                SharedHttpClient.clearHttpCache()
                SharedHttpClient.evictIdleConnections()
            }
        }

        // Clear WebView WebStorage on Main thread
        withContext(Dispatchers.Main.immediate) {
            runCatching {
                WebStorage.getInstance().deleteAllData()
            }
        }

        // Delete cached files safely inside app cache directories only
        withContext(Dispatchers.IO) {
            clearDirectoryChildren(context.cacheDir)
            clearDirectoryChildren(context.codeCacheDir)
        }

        val afterBytes = measureCacheBytes(context)
        val freed = (beforeBytes - afterBytes).coerceAtLeast(0L)
        return CacheClearResult(freedBytes = freed, remainingBytes = afterBytes)
    }

    fun formatBytes(bytes: Long): String {
        if (bytes <= 0L) return "0 KB"
        val kb = bytes / 1024.0
        if (kb < 1024.0) {
            return String.format(Locale.US, "%.0f KB", kb.coerceAtLeast(1.0))
        }
        val mb = kb / 1024.0
        return String.format(Locale.US, "%.1f MB", mb)
    }

    private fun directorySize(dir: File?): Long {
        if (dir == null || !dir.exists()) return 0L
        var total = 0L
        val files = dir.listFiles() ?: return 0L
        for (file in files) {
            total += if (file.isDirectory) directorySize(file) else file.length()
        }
        return total
    }

    // Active Chromium WebView directories hold open FDs/mmap indexes; deleting them directly while
    // a WebView renderer is alive can trigger SIGBUS / aw_browser_terminator crash (code -1).
    private val protectedChromiumDirs = setOf(
        "webview",
        "org.chromium.android_webview",
        "webviewchromium",
        "app_webview"
    )

    internal fun isProtectedCacheEntry(name: String): Boolean {
        val lowerName = name.lowercase(Locale.US)
        return lowerName in protectedChromiumDirs ||
            lowerName.contains("chromium") ||
            lowerName.contains("webview")
    }

    internal fun isSafelyContainedChild(rootDir: File, candidate: File): Boolean {
        return runCatching {
            val rootCanonical = rootDir.canonicalPath
            val childCanonical = candidate.canonicalPath
            val prefix = if (rootCanonical.endsWith(File.separator)) rootCanonical else rootCanonical + File.separator
            childCanonical.startsWith(prefix)
        }.getOrDefault(false)
    }

    private fun clearDirectoryChildren(dir: File?) {
        if (dir == null || !dir.exists()) return
        val children = dir.listFiles() ?: return
        for (child in children) {
            if (isProtectedCacheEntry(child.name)) {
                continue
            }
            if (!isSafelyContainedChild(dir, child)) {
                continue
            }
            runCatching {
                child.deleteRecursively()
            }
        }
    }
}
