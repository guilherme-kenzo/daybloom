package com.daybloom.mobile;

import android.content.Intent;
import android.net.Uri;
import androidx.media3.common.*;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.session.*;
import org.json.*;
import java.util.*;

public final class RadioService extends MediaSessionService {
    private MediaSession session;

    @Override public void onCreate() {
        super.onCreate();
        ExoPlayer player = new ExoPlayer.Builder(this)
                .setAudioAttributes(AudioAttributes.DEFAULT,true)
                .setHandleAudioBecomingNoisy(true)
                .setWakeMode(C.WAKE_MODE_NETWORK).build();
        player.setRepeatMode(Player.REPEAT_MODE_ALL);
        session=new MediaSession.Builder(this,player).setSessionActivity(Today.open(this,"radio")).build();
    }
    @Override public MediaSession onGetSession(MediaSession.ControllerInfo client) { return session; }
    @Override public void onDestroy() {
        session.getPlayer().release();
        session.release();
        super.onDestroy();
    }

    static void command(Player player,String method,JSONObject args) throws Exception {
        if(method.equals("radio_pause")) {
            player.pause();
            player.clearMediaItems();
            return;
        }
        if(method.equals("radio_state")) return;
        player.setVolume(Math.max(0,Math.min(1,(float)args.getDouble("volume"))));
        if(method.equals("radio_volume")) return;
        if(!method.equals("radio_play")) throw new IllegalArgumentException();
        List<MediaItem> items=new ArrayList<>();
        JSONArray stations=args.getJSONArray("stations");
        for(int i=0;i<stations.length();i++){
            JSONObject station=stations.getJSONObject(i);
            Uri uri=Uri.parse(station.getString("url"));
            if(!("https".equals(uri.getScheme()) || "http".equals(uri.getScheme())) || uri.getHost()==null || uri.getUserInfo()!=null)
                throw new IllegalArgumentException();
            MediaMetadata metadata=new MediaMetadata.Builder().setTitle(station.getString("name")).setArtist("Daybloom Radio").build();
            items.add(new MediaItem.Builder().setUri(uri).setMediaId(uri.toString()).setMediaMetadata(metadata).build());
        }
        player.setMediaItems(items,args.getInt("station"),C.TIME_UNSET);
        player.prepare();
        player.play();
    }
}
