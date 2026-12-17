package com.example.data.remote

import android.content.Context
import com.example.util.DevicePerformanceProfile
import com.example.util.DeviceRuntimeProfile
import okhttp3.Cache
import okhttp3.ConnectionPool
import okhttp3.Dispatcher
import okhttp3.OkHttpClient
import okhttp3.Protocol
import java.io.File
import java.util.concurrent.TimeUnit

/**
 * Process-wide singleton OkHttpClient shared by discovery, YouTube account APIs, diagnostics, and Coil.
 * Eliminates duplicate thread pools, connection pools, enforces hard call timeouts so cellular
 * handoffs never hang, and dynamically scales cache & concurrency to match the phone's RAM/CPU tier.
 */
object SharedHttpClient {

    @Volatile
    private var instance: OkHttpClient? = null

    fun init(
        context: Context,
        profile: DeviceRuntimeProfile = DevicePerformanceProfile.init(context)
    ): OkHttpClient {
        return instance ?: synchronized(this) {
            instance ?: buildClient(context.applicationContext, profile).also { instance = it }
        }
    }

    fun get(): OkHttpClient {
        return instance ?: synchronized(this) {
            instance ?: buildClient(null, DevicePerformanceProfile.current()).also { instance = it }
        }
    }

    fun evictIdleConnections() {
        runCatching {
            instance?.connectionPool?.evictAll()
        }
    }

    fun clearHttpCache() {
        runCatching {
            instance?.cache?.evictAll()
        }
    }

    private fun buildClient(appContext: Context?, profile: DeviceRuntimeProfile): OkHttpClient {
        val dispatcher = Dispatcher().apply {
            maxRequests = profile.maxHttpRequests
            maxRequestsPerHost = profile.maxHttpRequestsPerHost
        }
        val maxIdleConnections = if (profile.isLowRam) 3 else 5
        val builder = OkHttpClient.Builder()
            .dispatcher(dispatcher)
            .protocols(listOf(Protocol.HTTP_2, Protocol.HTTP_1_1))
            .connectionPool(ConnectionPool(maxIdleConnections, 3, TimeUnit.MINUTES))
            .connectTimeout(10, TimeUnit.SECONDS)
            .readTimeout(14, TimeUnit.SECONDS)
            .writeTimeout(10, TimeUnit.SECONDS)
            .callTimeout(22, TimeUnit.SECONDS)
            .retryOnConnectionFailure(true)
            .followRedirects(true)
            .followSslRedirects(true)

        if (appContext != null) {
            val cacheDir = File(appContext.cacheDir, "http_cache")
            builder.cache(Cache(cacheDir, profile.httpCacheMb * 1024L * 1024L))
        }
        return builder.build()
    }
}
