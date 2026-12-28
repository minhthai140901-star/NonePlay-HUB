package com.example

import android.app.PictureInPictureParams
import android.content.BroadcastReceiver
import android.content.ComponentCallbacks2
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import android.util.Rational
import android.view.WindowManager
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.runtime.getValue
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.player.AppAudioEqualizerManager
import com.example.player.BackgroundPlaybackService
import com.example.ui.PurePlayApp
import com.example.ui.PurePlayViewModel
import com.example.util.DevicePerformanceProfile
import com.example.util.DisplayOptimizationHelper
import kotlinx.coroutines.flow.MutableStateFlow

class MainActivity : ComponentActivity() {

    private val viewModel: PurePlayViewModel by viewModels()
    private val isInPipModeFlow = MutableStateFlow(false)
    private var shouldAutoEnterPip: Boolean = false

    private val stopPlaybackReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            when (intent?.action) {
                BackgroundPlaybackService.BROADCAST_STOP_PLAYBACK -> viewModel.closePlayer()
                BackgroundPlaybackService.BROADCAST_TOGGLE_PLAY_PAUSE -> viewModel.togglePlayPause()
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        configureDisplayCutoutMode()
        DisplayOptimizationHelper.applyOptimalDisplaySettings(this, ecoModeEnabled = false)
        handleIncomingIntent(intent)

        val playbackFilter = IntentFilter().apply {
            addAction(BackgroundPlaybackService.BROADCAST_STOP_PLAYBACK)
            addAction(BackgroundPlaybackService.BROADCAST_TOGGLE_PLAY_PAUSE)
        }
        ContextCompat.registerReceiver(
            this,
            stopPlaybackReceiver,
            playbackFilter,
            ContextCompat.RECEIVER_NOT_EXPORTED
        )

        setContent {
            val isInPip by isInPipModeFlow.collectAsStateWithLifecycle()
            PurePlayApp(
                viewModel = viewModel,
                isInPipMode = isInPip,
                onRequestEnterPip = ::enterVideoPipMode,
                onUpdateAutoPip = ::updateAutoPipState
            )
        }
    }

    override fun onResume() {
        super.onResume()
        AppAudioEqualizerManager.onActivityResume(this)
    }

    override fun onStop() {
        AppAudioEqualizerManager.onActivityStop(this)
        super.onStop()
    }

    override fun onDestroy() {
        runCatching { unregisterReceiver(stopPlaybackReceiver) }
        super.onDestroy()
    }

    @Suppress("DEPRECATION")
    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW) {
            viewModel.trimMemoryCaches()
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleIncomingIntent(intent)
    }

    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        if (Build.VERSION.SDK_INT in Build.VERSION_CODES.O until Build.VERSION_CODES.S &&
            shouldAutoEnterPip
        ) {
            enterVideoPipMode()
        }
    }

    override fun onPictureInPictureModeChanged(
        isInPictureInPictureMode: Boolean,
        newConfig: Configuration
    ) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
        isInPipModeFlow.value = isInPictureInPictureMode
    }

    private fun configureDisplayCutoutMode() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            runCatching {
                val lp = window.attributes
                lp.layoutInDisplayCutoutMode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                } else {
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
                }
                window.attributes = lp
            }
        }
    }

    private fun isPipSupportedOnDevice(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
        if (DevicePerformanceProfile.init(this).isLowRamDevice) return false
        return runCatching {
            packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)
        }.getOrDefault(false)
    }

    private fun updateAutoPipState(enabled: Boolean) {
        shouldAutoEnterPip = enabled
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && isPipSupportedOnDevice()) {
            runCatching {
                val params = PictureInPictureParams.Builder()
                    .setAspectRatio(Rational(16, 9))
                    .setAutoEnterEnabled(enabled)
                    .build()
                setPictureInPictureParams(params)
            }
        }
    }

    private fun enterVideoPipMode() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || !isPipSupportedOnDevice()) {
            Toast.makeText(this, getString(R.string.pip_not_supported), Toast.LENGTH_SHORT).show()
            return
        }
        val entered = runCatching {
            val builder = PictureInPictureParams.Builder()
                .setAspectRatio(Rational(16, 9))
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                builder.setAutoEnterEnabled(shouldAutoEnterPip)
            }
            enterPictureInPictureMode(builder.build())
        }.getOrDefault(false)
        if (!entered) {
            Toast.makeText(this, getString(R.string.pip_not_supported), Toast.LENGTH_SHORT).show()
        }
    }

    private fun handleIncomingIntent(intent: Intent?) {
        if (intent == null) return
        when (intent.action) {
            Intent.ACTION_SEND -> {
                if (intent.type == "text/plain") {
                    val sharedText = intent.getStringExtra(Intent.EXTRA_TEXT)?.take(2048)
                    viewModel.handleSharedText(sharedText)
                }
            }
            Intent.ACTION_VIEW -> {
                val url = (intent.dataString ?: intent.data?.toString())?.take(2048)
                if (!url.isNullOrBlank()) {
                    viewModel.handleSharedText(url)
                }
            }
        }
    }
}
