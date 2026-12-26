package org.ansitou.quran;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class PlaybackActionReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        String action = intent == null ? "" : intent.getAction();
        if (action == null) return;
        if (action.endsWith(".previous")) MainActivity.dispatchPlaybackAction(context, "previous");
        else if (action.endsWith(".next")) MainActivity.dispatchPlaybackAction(context, "next");
        else if (action.endsWith(".toggle")) MainActivity.dispatchPlaybackAction(context, "toggle");
    }
}
