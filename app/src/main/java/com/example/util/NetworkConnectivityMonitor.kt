package com.example.util

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.os.Build
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.io.InterruptedIOException
import java.net.ConnectException
import java.net.NoRouteToHostException
import java.net.SocketException
import java.net.SocketTimeoutException
import java.net.UnknownHostException
import javax.net.ssl.SSLException

enum class NetworkTransport {
    WIFI,
    CELLULAR,
    ETHERNET,
    VPN,
    OTHER,
    OFFLINE
}

data class NetworkStatus(
    val isOnline: Boolean = true,
    val transport: NetworkTransport = NetworkTransport.WIFI,
    val isMetered: Boolean = false
)

/**
 * Real-time Android ConnectivityManager monitor supporting Wi-Fi, 4G/5G Cellular, VPN, and
 * seamless offline/online transitions on physical phones (API 24+).
 */
class NetworkConnectivityMonitor(context: Context) {

    private val appContext = context.applicationContext
    private val connectivityManager =
        appContext.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
    private val mainHandler = android.os.Handler(android.os.Looper.getMainLooper())
    private val pendingOfflineRunnable = Runnable {
        val current = readCurrentStatus()
        _status.value = current
    }

    private val _status = MutableStateFlow(readCurrentStatus())
    val status: StateFlow<NetworkStatus> = _status.asStateFlow()

    @Volatile
    private var registered = false

    private val networkCallback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) {
            mainHandler.removeCallbacks(pendingOfflineRunnable)
            refresh()
        }

        override fun onLost(network: Network) {
            // Debounce transient route switches (Wi-Fi/Cellular/VPN/emulator) so the offline
            // banner does not flash falsely while the replacement network becomes active.
            mainHandler.removeCallbacks(pendingOfflineRunnable)
            mainHandler.postDelayed(pendingOfflineRunnable, 650L)
        }

        override fun onCapabilitiesChanged(
            network: Network,
            networkCapabilities: NetworkCapabilities
        ) {
            if (networkCapabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)) {
                mainHandler.removeCallbacks(pendingOfflineRunnable)
            }
            refresh()
        }

        override fun onUnavailable() {
            mainHandler.removeCallbacks(pendingOfflineRunnable)
            val current = readCurrentStatus()
            _status.value = if (current.isOnline) {
                current
            } else {
                NetworkStatus(
                    isOnline = false,
                    transport = NetworkTransport.OFFLINE,
                    isMetered = false
                )
            }
        }
    }

    fun start() {
        if (registered) return
        val cm = connectivityManager ?: return
        refresh()
        runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                cm.registerDefaultNetworkCallback(networkCallback)
            } else {
                val request = NetworkRequest.Builder()
                    .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                    .build()
                cm.registerNetworkCallback(request, networkCallback)
            }
            registered = true
        }
    }

    fun stop() {
        mainHandler.removeCallbacks(pendingOfflineRunnable)
        if (!registered) return
        val cm = connectivityManager ?: return
        runCatching {
            cm.unregisterNetworkCallback(networkCallback)
        }
        registered = false
    }

    fun refresh(): NetworkStatus {
        val current = readCurrentStatus()
        if (current.isOnline) {
            mainHandler.removeCallbacks(pendingOfflineRunnable)
        }
        _status.value = current
        return current
    }

    /**
     * Clears a stale offline state when an actual live network request succeeds
     * (e.g., on emulators or proxied Wi-Fi where ConnectivityManager lags behind).
     */
    fun markVerifiedOnline() {
        mainHandler.removeCallbacks(pendingOfflineRunnable)
        val refreshed = readCurrentStatus()
        _status.value = if (refreshed.isOnline) {
            refreshed
        } else {
            NetworkStatus(isOnline = true, transport = NetworkTransport.WIFI, isMetered = false)
        }
    }

    private fun statusFromCapabilities(caps: NetworkCapabilities?): NetworkStatus? {
        if (caps == null) return null
        val hasInternet = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
        val transport = when {
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> NetworkTransport.WIFI
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> NetworkTransport.CELLULAR
            caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> NetworkTransport.ETHERNET
            caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN) -> NetworkTransport.VPN
            hasInternet -> NetworkTransport.OTHER
            else -> NetworkTransport.OFFLINE
        }
        if (!hasInternet || transport == NetworkTransport.OFFLINE) return null
        val isMetered = !caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
        return NetworkStatus(
            isOnline = true,
            transport = transport,
            isMetered = isMetered
        )
    }

    @Suppress("DEPRECATION")
    private fun readCurrentStatus(): NetworkStatus {
        val cm = connectivityManager ?: return NetworkStatus(isOnline = true, transport = NetworkTransport.OTHER)
        return runCatching {
            val activeStatus = cm.activeNetwork?.let { net ->
                statusFromCapabilities(cm.getNetworkCapabilities(net))
            }
            if (activeStatus != null) return@runCatching activeStatus

            // Fallback: inspect all available networks in case activeNetwork is briefly null during handoff
            val fallbackStatus = cm.allNetworks.firstNotNullOfOrNull { net ->
                statusFromCapabilities(cm.getNetworkCapabilities(net))
            }
            fallbackStatus ?: NetworkStatus(isOnline = false, transport = NetworkTransport.OFFLINE)
        }.getOrDefault(NetworkStatus(isOnline = true, transport = NetworkTransport.OTHER))
    }

    companion object {
        fun isCurrentlyOnline(context: Context): Boolean {
            return NetworkConnectivityMonitor(context).readCurrentStatus().isOnline
        }
    }
}

/**
 * Translates raw OkHttp / JVM / HTTP network exceptions into clean, actionable messages
 * in Vietnamese or English so technical socket stack text never leaks into the UI.
 */
object NetworkErrorMapper {

    fun toUserMessage(throwable: Throwable?, languageCode: String = "vi"): String {
        val isEn = languageCode.equals("en", ignoreCase = true)
        if (throwable == null) {
            return if (isEn) "Network error. Please try again." else "Lỗi kết nối mạng. Vui lòng thử lại."
        }

        val raw = throwable.message.orEmpty()
        return when {
            throwable is UnknownHostException || throwable is NoRouteToHostException -> {
                if (isEn) {
                    "No internet connection. Please check Wi-Fi or mobile data and try again."
                } else {
                    "Không có kết nối mạng. Hãy kiểm tra Wi-Fi hoặc 4G rồi thử lại."
                }
            }
            throwable is SocketTimeoutException || throwable is InterruptedIOException -> {
                if (isEn) {
                    "Connection timed out because the network is slow. Please tap Retry."
                } else {
                    "Mạng phản hồi chậm. Vui lòng nhấn Thử lại."
                }
            }
            throwable is ConnectException || throwable is SocketException -> {
                if (isEn) {
                    "Could not reach YouTube right now. Please check your connection."
                } else {
                    "Chưa thể kết nối tới YouTube. Vui lòng kiểm tra lại mạng."
                }
            }
            throwable is SSLException -> {
                if (isEn) {
                    "Could not establish a secure connection. Please check your phone date and time."
                } else {
                    "Chưa thể kết nối an toàn. Hãy kiểm tra lại ngày giờ trên điện thoại."
                }
            }
            raw.contains("HTTP 429", ignoreCase = true) -> {
                if (isEn) {
                    "YouTube is temporarily busy. Please wait a few seconds and try again."
                } else {
                    "YouTube đang tạm giới hạn truy cập. Hãy chờ vài giây rồi thử lại."
                }
            }
            raw.contains("HTTP 5", ignoreCase = true) -> {
                if (isEn) {
                    "YouTube is temporarily unavailable. Please try again shortly."
                } else {
                    "YouTube đang tạm bận. Vui lòng thử lại sau giây lát."
                }
            }
            raw.isNotBlank() && !raw.contains("Exception") && !raw.contains("HTTP ") && raw.length <= 140 -> raw
            else -> if (isEn) {
                "Connection error. Please check your network and try again."
            } else {
                "Mất kết nối mạng. Vui lòng kiểm tra Wi-Fi / 4G và thử lại."
            }
        }
    }
}
