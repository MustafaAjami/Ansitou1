package org.ansitou.quran;

import android.content.Intent;
import android.util.Log;
import androidx.core.content.ContextCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "Playback")
public class PlaybackPlugin extends Plugin {
    private static final String TAG = "PlaybackPlugin";

    private void dispatchService(PluginCall call, boolean defaultPlaying, boolean forceStopped) {
        Intent intent = new Intent(getContext(), PlaybackKeepAliveService.class);
        intent.putExtra("title", call.getString("title", "آنصتوا"));
        intent.putExtra("artist", call.getString("artist", "تلاوة القرآن الكريم"));
        intent.putExtra("playing", !forceStopped && Boolean.TRUE.equals(call.getBoolean("playing", defaultPlaying)));
        try {
            ContextCompat.startForegroundService(getContext(), intent);
        } catch (Exception e) {
            Log.w(TAG, "Unable to update foreground playback service", e);
        }
        call.resolve();
    }

    @PluginMethod
    public void start(PluginCall call) {
        dispatchService(call, true, false);
    }

    @PluginMethod
    public void update(PluginCall call) {
        dispatchService(call, false, false);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        dispatchService(call, false, true);
    }
}
