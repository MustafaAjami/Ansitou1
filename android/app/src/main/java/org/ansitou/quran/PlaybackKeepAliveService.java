package org.ansitou.quran;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.app.PendingIntent;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.media.MediaMetadata;
import android.os.PowerManager;
import android.os.Build;
import android.os.IBinder;

public class PlaybackKeepAliveService extends Service {
    private static final String CHANNEL = "ansitou_playback";
    private static final int NOTIFICATION_ID = 2401;
    private PowerManager.WakeLock wakeLock;
    private MediaSession mediaSession;
    private static volatile boolean activePlayback;
    private String title = "آنصتوا", artist = "تلاوة القرآن الكريم";
    private boolean playing = true;

    @Override public void onCreate() {
        super.onCreate();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, "تشغيل آنصتوا", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("إشعار أثناء تشغيل التلاوة في الخلفية");
            getSystemService(NotificationManager.class).createNotificationChannel(channel);
        }
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Ansitou:QuranPlayback");
        wakeLock.setReferenceCounted(false);
        mediaSession = new MediaSession(this, "AnsitouPlayback");
        mediaSession.setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS | MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS);
        mediaSession.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { MainActivity.dispatchPlaybackAction(getApplicationContext(), "play"); }
            @Override public void onPause() { MainActivity.dispatchPlaybackAction(getApplicationContext(), "pause"); }
            @Override public void onSkipToNext() { MainActivity.dispatchPlaybackAction(getApplicationContext(), "next"); }
            @Override public void onSkipToPrevious() { MainActivity.dispatchPlaybackAction(getApplicationContext(), "previous"); }
            @Override public void onStop() { MainActivity.dispatchPlaybackAction(getApplicationContext(), "pause"); }
        });
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null) {
            if (intent.hasExtra("title")) title = intent.getStringExtra("title");
            if (intent.hasExtra("artist")) artist = intent.getStringExtra("artist");
            playing = intent.getBooleanExtra("playing", true);
        }
        activePlayback = playing;
        if (playing && !wakeLock.isHeld()) wakeLock.acquire();
        else if (!playing && wakeLock.isHeld()) wakeLock.release();
        long actions = PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE
            | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS | PlaybackState.ACTION_STOP;
        mediaSession.setMetadata(new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, title)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, artist)
            .putString(MediaMetadata.METADATA_KEY_ALBUM, "آنصتوا — القرآن الكريم")
            .build());
        mediaSession.setPlaybackState(new PlaybackState.Builder()
            .setActions(actions)
            .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, PlaybackState.PLAYBACK_POSITION_UNKNOWN, 1f)
            .build());
        mediaSession.setActive(true);
        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
        Notification notification = builder
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle(title).setContentText(artist)
            .setCategory(Notification.CATEGORY_TRANSPORT)
            .setVisibility(Notification.VISIBILITY_PUBLIC).setOngoing(playing).setOnlyAlertOnce(true)
            .setStyle(new Notification.MediaStyle().setMediaSession(mediaSession.getSessionToken())
                .setShowActionsInCompactView(0, 1, 2))
            .addAction(new Notification.Action.Builder(android.R.drawable.ic_media_previous, "السابق", action("previous")).build())
            .addAction(new Notification.Action.Builder(playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
                playing ? "إيقاف مؤقت" : "استئناف", action("toggle")).build())
            .addAction(new Notification.Action.Builder(android.R.drawable.ic_media_next, "التالي", action("next")).build())
            .build();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
        return START_NOT_STICKY;
    }

    private PendingIntent action(String command) {
        Intent i = new Intent(this, PlaybackActionReceiver.class).setAction("org.ansitou.quran." + command);
        return PendingIntent.getBroadcast(this, command.hashCode(), i,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    public static boolean isPlaybackActive() { return activePlayback; }
    @Override public void onTaskRemoved(Intent rootIntent) {
        if (!playing) { stopForeground(STOP_FOREGROUND_REMOVE); stopSelf(); }
        super.onTaskRemoved(rootIntent);
    }

    @Override public void onDestroy() { activePlayback = false; if (wakeLock != null && wakeLock.isHeld()) wakeLock.release(); if (mediaSession != null) { mediaSession.setActive(false); mediaSession.release(); } stopForeground(STOP_FOREGROUND_REMOVE); super.onDestroy(); }
    @Override public IBinder onBind(Intent intent) { return null; }
}
