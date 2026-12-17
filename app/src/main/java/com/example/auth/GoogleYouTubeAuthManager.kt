package com.example.auth

import android.app.Activity
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.webkit.CookieManager
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.NoCredentialException
import com.example.BuildConfig
import com.example.data.model.YouTubeUserProfile
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.common.api.Scope
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

sealed interface YouTubeAuthStepResult {
    data class Authorized(val accessToken: String) : YouTubeAuthStepResult
    data class NeedsConsent(val pendingIntent: PendingIntent) : YouTubeAuthStepResult
}

object GoogleYouTubeAuthManager {

    const val YOUTUBE_READONLY_SCOPE = "https://www.googleapis.com/auth/youtube.readonly"

    private val authCookieMarkers = listOf(
        "SAPISID=",
        "__Secure-3PAPISID=",
        "__Secure-1PAPISID=",
        "APISID=",
        "SID=",
        "__Secure-1PSID=",
        "__Secure-3PSID=",
        "LOGIN_INFO=",
        "HSID=",
        "SSID="
    )

    data class WebYouTubeSessionCredentials(
        val cookieHeader: String,
        val authorizationHeader: String
    )

    /**
     * Checks whether the shared Android WebView CookieManager currently holds a real authenticated
     * YouTube/Google browser session (from Full-Screen Sign-In or Web Browser tab).
     */
    fun hasActiveWebYouTubeSession(): Boolean {
        return runCatching {
            val cm = CookieManager.getInstance()
            val combined = listOf(
                cm.getCookie("https://www.youtube.com").orEmpty(),
                cm.getCookie("https://m.youtube.com").orEmpty(),
                cm.getCookie("https://youtube.com").orEmpty(),
                cm.getCookie("https://accounts.google.com").orEmpty(),
                cm.getCookie("https://google.com").orEmpty()
            ).joinToString("; ")
            hasAuthCookieInString(combined)
        }.getOrDefault(false)
    }

    internal fun hasAuthCookieInString(combined: String): Boolean {
        if (combined.isBlank()) return false
        return authCookieMarkers.any { marker ->
            val idx = combined.indexOf(marker)
            if (idx < 0) false
            else {
                val valueStart = idx + marker.length
                val valueEnd = combined.indexOf(';', valueStart).let { if (it < 0) combined.length else it }
                val value = combined.substring(valueStart, valueEnd).trim()
                value.length >= 6 && !value.equals("deleted", ignoreCase = true)
            }
        }
    }

    /**
     * Extracts merged YouTube WebView cookies and builds YouTube's standard SAPISIDHASH
     * authorization header for authenticated InnerTube calls. Kept strictly in memory.
     */
    fun extractWebYouTubeSessionCredentials(): WebYouTubeSessionCredentials? {
        return runCatching {
            val cm = CookieManager.getInstance()
            cm.flush()
            val sources = listOf(
                cm.getCookie("https://youtube.com").orEmpty(),
                cm.getCookie("https://m.youtube.com").orEmpty(),
                cm.getCookie("https://www.youtube.com").orEmpty()
            )
            buildSessionCredentialsFromCookieStrings(sources)
        }.getOrNull()
    }

    internal fun buildSessionCredentialsFromCookieStrings(
        cookieStrings: List<String>,
        timestampSeconds: Long = System.currentTimeMillis() / 1000L,
        origin: String = "https://www.youtube.com"
    ): WebYouTubeSessionCredentials? {
        val merged = LinkedHashMap<String, String>()
        cookieStrings.forEach { raw ->
            raw.split(';').forEach { part ->
                val eq = part.indexOf('=')
                if (eq > 0) {
                    val key = part.substring(0, eq).trim()
                    val value = part.substring(eq + 1).trim()
                    if (key.isNotEmpty() && value.isNotEmpty() && !value.equals("deleted", ignoreCase = true)) {
                        merged[key] = value
                    }
                }
            }
        }
        if (merged.isEmpty()) return null
        val cookieHeader = merged.entries.joinToString("; ") { "${it.key}=${it.value}" }
        if (!hasAuthCookieInString(cookieHeader)) return null

        val authHeader = buildSapisidAuthorizationHeader(
            cookies = merged,
            timestampSeconds = timestampSeconds,
            origin = origin
        )
        return WebYouTubeSessionCredentials(
            cookieHeader = cookieHeader,
            authorizationHeader = authHeader
        )
    }

    internal fun buildSapisidAuthorizationHeader(
        cookies: Map<String, String>,
        timestampSeconds: Long = System.currentTimeMillis() / 1000L,
        origin: String = "https://www.youtube.com"
    ): String {
        val parts = mutableListOf<String>()
        val sapisid = cookies["SAPISID"] ?: cookies["__Secure-3PAPISID"] ?: cookies["__Secure-1PAPISID"]
        if (!sapisid.isNullOrBlank()) {
            parts.add("SAPISIDHASH ${timestampSeconds}_${sha1Hex("$timestampSeconds $sapisid $origin")}")
        }
        val p1 = cookies["__Secure-1PAPISID"]
        if (!p1.isNullOrBlank()) {
            parts.add("SAPISID1PHASH ${timestampSeconds}_${sha1Hex("$timestampSeconds $p1 $origin")}")
        }
        val p3 = cookies["__Secure-3PAPISID"]
        if (!p3.isNullOrBlank()) {
            parts.add("SAPISID3PHASH ${timestampSeconds}_${sha1Hex("$timestampSeconds $p3 $origin")}")
        }
        return parts.joinToString(" ")
    }

    private fun sha1Hex(input: String): String {
        val digest = java.security.MessageDigest.getInstance("SHA-1")
            .digest(input.toByteArray(Charsets.UTF_8))
        return buildString(digest.size * 2) {
            for (b in digest) {
                val v = b.toInt() and 0xFF
                append(HEX_CHARS[v ushr 4])
                append(HEX_CHARS[v and 0x0F])
            }
        }
    }

    private val HEX_CHARS = charArrayOf(
        '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'a', 'b', 'c', 'd', 'e', 'f'
    )

    fun isNativeOAuthConfigured(): Boolean = BuildConfig.OAUTH_CLIENT_ID.isNotBlank()

    /**
     * Detects Google Play Services / Identity errors caused by an unregistered debug/build SHA-1
     * or missing Cloud Console OAuth client (`UNREGISTERED_ON_API_CONSOLE`, `DEVELOPER_ERROR`, etc.)
     * so the app seamlessly falls back to the built-in full-screen Google/YouTube Sign-In browser
     * instead of exposing raw developer error codes to end users.
     */
    fun isApiConsoleUnregisteredError(throwable: Throwable?): Boolean {
        if (throwable == null) return false
        val msg = (throwable.message.orEmpty() + " " + throwable.cause?.message.orEmpty()).uppercase()
        return msg.contains("UNREGISTERED_ON_API_CONSOLE") ||
            msg.contains("DEVELOPER_ERROR") ||
            msg.contains("API_NOT_CONNECTED") ||
            msg.contains("STATUS=10") ||
            msg.contains("10:") ||
            msg.contains("STATUS=28444") ||
            msg.contains("28444") ||
            msg.contains("12500") ||
            msg.contains("SIGN_IN_FAILED") ||
            msg.contains("INTERNAL_ERROR") ||
            msg.contains("[8] UNKNOWN ERROR") ||
            msg.contains("8: [8]") ||
            msg.contains("OAUTH_CLIENT_ID")
    }

    /**
     * Maps raw Google Identity / Play Services exceptions into clean, actionable user-facing text.
     */
    fun toUserFriendlyAuthError(throwable: Throwable?, languageCode: String = "vi"): String {
        val isEn = languageCode.equals("en", ignoreCase = true)
        if (throwable == null) {
            return if (isEn) "Unable to sign in right now. Please try again."
            else "Chưa thể đăng nhập lúc này. Vui lòng thử lại."
        }
        val msg = throwable.message.orEmpty()
        return when {
            throwable is GetCredentialCancellationException ||
                msg.contains("cancel", ignoreCase = true) ||
                msg.contains("hủy", ignoreCase = true) -> {
                if (isEn) "Google sign-in was cancelled." else "Bạn đã hủy thao tác đăng nhập Google."
            }
            throwable is NoCredentialException -> {
                if (isEn) "No Google account found on this device. Use Web Sign-In below."
                else "Thiết bị chưa có tài khoản Google sẵn. Hãy dùng nút Đăng nhập tài khoản Google bên dưới."
            }
            isApiConsoleUnregisteredError(throwable) -> {
                if (isEn) "Switching to Google Web Sign-In..."
                else "Đang chuyển sang đăng nhập tài khoản Google..."
            }
            msg.contains("network", ignoreCase = true) || msg.contains("timeout", ignoreCase = true) -> {
                if (isEn) "Network error during sign-in. Please check your connection."
                else "Lỗi kết nối mạng khi đăng nhập. Hãy kiểm tra Wi-Fi hoặc 4G rồi thử lại."
            }
            msg.isNotBlank() && !msg.contains("Exception") && !msg.contains("status=") && !msg.contains("Unknown error") && msg.length <= 140 -> msg
            else -> {
                if (isEn) "Could not complete Google sign-in. Please try Web Sign-In below."
                else "Chưa thể hoàn tất đăng nhập nhanh. Hãy dùng nút Đăng nhập tài khoản Google bên dưới."
            }
        }
    }

    suspend fun signInWithGoogleProfile(activity: Activity): Result<YouTubeUserProfile> = runCatching {
        val clientId = BuildConfig.OAUTH_CLIENT_ID
        if (clientId.isBlank()) {
            error("UNREGISTERED_ON_API_CONSOLE")
        }

        val googleOption = GetSignInWithGoogleOption.Builder(clientId).build()
        val request = GetCredentialRequest.Builder()
            .addCredentialOption(googleOption)
            .build()

        val credentialManager = CredentialManager.create(activity)
        val response = try {
            credentialManager.getCredential(
                request = request,
                context = activity
            )
        } catch (e: GetCredentialCancellationException) {
            error("Bạn đã hủy thao tác đăng nhập Google.")
        } catch (e: NoCredentialException) {
            error("Điện thoại chưa có tài khoản Google sẵn. Hãy chọn Đăng nhập tài khoản Google bên dưới.")
        }
        val googleCred = GoogleIdTokenCredential.createFrom(response.credential.data)
        YouTubeUserProfile(
            displayName = googleCred.displayName ?: googleCred.id.substringBefore("@"),
            email = googleCred.id,
            avatarUrl = googleCred.profilePictureUri?.toString().orEmpty()
        )
    }

    suspend fun authorizeYouTubeReadOnly(activity: Activity): Result<YouTubeAuthStepResult> = runCatching {
        val authRequest = AuthorizationRequest.builder()
            .setRequestedScopes(
                listOf(
                    Scope("openid"),
                    Scope("email"),
                    Scope("profile"),
                    Scope(YOUTUBE_READONLY_SCOPE)
                )
            )
            .build()

        suspendCancellableCoroutine { cont ->
            Identity.getAuthorizationClient(activity)
                .authorize(authRequest)
                .addOnSuccessListener { result ->
                    if (!cont.isActive) return@addOnSuccessListener
                    val pending = result.pendingIntent
                    val token = result.accessToken
                    when {
                        result.hasResolution() && pending != null -> {
                            cont.resume(YouTubeAuthStepResult.NeedsConsent(pending))
                        }
                        !token.isNullOrBlank() -> {
                            cont.resume(YouTubeAuthStepResult.Authorized(token))
                        }
                        else -> {
                            cont.resumeWithException(
                                IllegalStateException("Không nhận được mã truy cập YouTube.")
                            )
                        }
                    }
                }
                .addOnFailureListener { exc ->
                    if (cont.isActive) {
                        cont.resumeWithException(exc)
                    }
                }
        }
    }

    fun isCancellationError(throwable: Throwable?): Boolean {
        if (throwable == null) return false
        val msg = (throwable.message.orEmpty() + " " + throwable.cause?.message.orEmpty()).lowercase()
        return throwable is GetCredentialCancellationException ||
            msg.contains("cancel") ||
            msg.contains("hủy") ||
            msg.contains("16:")
    }

    fun extractTokenFromIntent(context: Context, data: Intent?): Result<String> = runCatching {
        if (data == null) {
            error("Người dùng đã hủy thao tác đăng nhập.")
        }
        val result = Identity.getAuthorizationClient(context)
            .getAuthorizationResultFromIntent(data)
        val token = result.accessToken
        if (token.isNullOrBlank()) {
            error("Người dùng chưa cấp quyền truy cập YouTube.")
        }
        token
    }

    suspend fun signOut(context: Context) {
        runCatching {
            CredentialManager.create(context)
                .clearCredentialState(ClearCredentialStateRequest())
        }
        clearWebSessionStorage()
    }

    fun clearWebSessionStorage() {
        runCatching {
            val cm = CookieManager.getInstance()
            cm.removeAllCookies(null)
            cm.flush()
        }
        runCatching {
            android.webkit.WebStorage.getInstance().deleteAllData()
        }
    }
}
