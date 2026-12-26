package org.ansitou.quran;

import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static MainActivity instance;
    private static String pendingPlaybackAction;
    private static Context appContext;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(PlaybackPlugin.class);
        super.onCreate(savedInstanceState);
        instance = this;
        appContext = getApplicationContext();
        EdgeToEdge.enable(this);
        String action = getIntent() != null ? getIntent().getStringExtra("playback_action") : null;
        if (action != null) {
            pendingPlaybackAction = action;
            new Handler(getMainLooper()).postDelayed(MainActivity::dispatchPendingPlaybackAction, 900);
        }
    }

    static void dispatchPlaybackAction(String action) {
        dispatchPlaybackAction(appContext, action);
    }

    static void dispatchPlaybackAction(Context context, String action) {
        if (action == null) return;
        String safeAction;
        switch (action) {
            case "play":
            case "pause":
            case "toggle":
            case "next":
            case "previous":
                safeAction = action;
                break;
            default:
                return;
        }
        MainActivity activity = instance;
        Bridge bridge = activity != null ? activity.getBridge() : null;
        WebView webView = bridge != null ? bridge.getWebView() : null;
        if (activity == null || activity.isDestroyed() || webView == null) {
            pendingPlaybackAction = safeAction;
            Context ctx = context != null ? context.getApplicationContext() : appContext;
            if (activity == null && ctx != null) {
                Intent launch = new Intent(ctx, MainActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                    .putExtra("playback_action", safeAction);
                ctx.startActivity(launch);
            }
            return;
        }
        activity.runOnUiThread(() -> {
            Bridge currentBridge = activity.getBridge();
            WebView currentWebView = currentBridge != null ? currentBridge.getWebView() : null;
            if (currentWebView != null && !activity.isDestroyed()) {
                currentWebView.evaluateJavascript(
                    "window.QuranPlayer&&window.QuranPlayer.handleNativeAction('" + safeAction + "')", null);
            }
        });
    }

    private static void dispatchPendingPlaybackAction() {
        String action = pendingPlaybackAction;
        pendingPlaybackAction = null;
        if (action != null) dispatchPlaybackAction(appContext, action);
    }

    @Override
    public void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String action = intent != null ? intent.getStringExtra("playback_action") : null;
        if (action != null) {
            pendingPlaybackAction = action;
            new Handler(getMainLooper()).postDelayed(MainActivity::dispatchPendingPlaybackAction, 900);
        }
    }

    @Override
    public void onDestroy() {
        if (instance == this) instance = null;
        if (isFinishing() && !PlaybackKeepAliveService.isPlaybackActive()) {
            stopService(new Intent(this, PlaybackKeepAliveService.class));
        }
        super.onDestroy();
    }
}
