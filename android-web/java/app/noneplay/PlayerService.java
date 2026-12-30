package app.noneplay;

import android.annotation.TargetApi;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;

/** Keeps sound alive with the screen off, and shows play/pause on the lock screen, headset and floating window. */
public class PlayerService extends Service {
    private static final String CHANNEL = "player";
    private static final int NOTE = 1;
    private static PlayerService live;
    private static boolean playing;
    private static String title = "";

    private MediaSession session;

    /** Main thread only. Starting is allowed because playback begins while the app is on screen. */
    static void update(Context c, boolean nowPlaying, String nowTitle) {
        playing = nowPlaying;
        title = nowTitle;
        if (live != null) {
            live.show();
        } else if (nowPlaying) {
            try {
                c.startService(new Intent(c, PlayerService.class));
            } catch (RuntimeException e) {
                Log.w("NonePlay", "Player controls unavailable: " + e.getMessage());
            }
        }
    }

    static void stop(Context c) {
        c.stopService(new Intent(c, PlayerService.class));
    }

    @Override
    public void onCreate() {
        super.onCreate();
        live = this;
        if (Build.VERSION.SDK_INT >= 26) createChannel();
        session = new MediaSession(this, "NonePlay");
        session.setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS | MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS);
        session.setCallback(new MediaSession.Callback() {
            @Override
            public void onPlay() {
                MainActivity.control("play");
            }

            @Override
            public void onPause() {
                MainActivity.control("pause");
            }

            @Override
            public void onStop() {
                MainActivity.control("pause");
                stopSelf();
            }
        });
        session.setActive(true);
        show();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int id) {
        String action = intent == null ? null : intent.getAction();
        if ("play".equals(action) || "pause".equals(action)) {
            MainActivity.control(action);
        } else if ("close".equals(action)) {
            MainActivity.control("pause");
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    @TargetApi(26)
    private void createChannel() {
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Trình phát", NotificationManager.IMPORTANCE_LOW);
        ch.setShowBadge(false);
        ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).createNotificationChannel(ch);
    }

    private Notification.Builder builder() {
        return Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
    }

    private PendingIntent press(String action) {
        return PendingIntent.getService(this, action.hashCode(),
                new Intent(this, PlayerService.class).setAction(action), PendingIntent.FLAG_IMMUTABLE);
    }

    private void show() {
        session.setMetadata(new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, "NonePlay").build());
        session.setPlaybackState(new PlaybackState.Builder()
                .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE
                        | PlaybackState.ACTION_STOP)
                .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                        PlaybackState.PLAYBACK_POSITION_UNKNOWN, 1f).build());
        Intent open = new Intent(this, MainActivity.class).setAction(Intent.ACTION_MAIN)
                .addCategory(Intent.CATEGORY_LAUNCHER).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        Notification n = builder()
                .setSmallIcon(com.aistudio.pureplay.vqnxrt.R.drawable.ic_stat_noneplay)
                .setContentTitle(title)
                .setContentText("NonePlay")
                .setOngoing(playing)
                .setShowWhen(false)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setContentIntent(PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE))
                .setDeleteIntent(press("close"))
                .addAction(playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
                        playing ? "Tạm dừng" : "Phát", press(playing ? "pause" : "play"))
                .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Đóng", press("close"))
                .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken())
                        .setShowActionsInCompactView(0, 1))
                .build();
        try {
            startForeground(NOTE, n);
        } catch (RuntimeException e) {
            Log.w("NonePlay", "Background playback refused: " + e.getMessage());
        }
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        stopSelf();
    }

    @Override
    public void onDestroy() {
        live = null;
        session.release();
        stopForeground(true);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
