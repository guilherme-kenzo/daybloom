package com.daybloom.mobile;

import android.app.Activity;
import android.app.Instrumentation;
import android.net.Uri;
import android.os.Bundle;
import java.io.File;
import java.io.IOException;
import org.json.JSONObject;

/** Opt-in check on the isolated .relaycheck package. No QR or token in arguments or output. */
public final class RelayProbe extends Instrumentation {
    private String action;
    @Override public void onCreate(Bundle extras) {
        super.onCreate(extras);
        action=extras.getString("action","pair");
        start();
    }

    @Override public void onStart() {
        Bundle out = new Bundle();
        String step = "isolation";
        try {
            waitForIdleSync();
            Daybloom app = (Daybloom)getTargetContext().getApplicationContext();
            if (!app.getPackageName().equals("com.daybloom.mobile.relaycheck")) throw new AssertionError();
            if (action.equals("village")) {
                step="village credential";
                if (!Connection.villageKey("id","secret").equals(
                    "453e6c29dd6e0734ca8310a898da2feed5e05b348b3e1bd0042a0fb22ba9d42d"))
                    throw new AssertionError();
                out.putString("result","VILLAGE_PASS");
                finish(Activity.RESULT_OK,out);
                return;
            }
            if (action.equals("revoked") || action.equals("live")) {
                step = "authenticated profile";
                JSONObject info;
                try {
                    info=(JSONObject)app.connection.call("pip_profile",new JSONObject());
                } catch (IOException error) {
                    if (!action.equals("revoked") || !error.getMessage().contains("Access denied")) throw error;
                    out.putString("result","REVOKED");
                    finish(Activity.RESULT_OK,out);
                    return;
                }
                if(action.equals("revoked")) throw new AssertionError();
                step="synthetic task through Codex";
                JSONObject context=new JSONObject().put("tasks",new org.json.JSONArray())
                    .put("projects",new org.json.JSONArray()).put("today","2026-12-14").put("tomorrow","2026-12-15")
                    .put("request","Create one task called Water basil for tomorrow. No tool calls.");
                JSONObject input=new JSONObject().put("profile",info.getJSONObject("profile")).put("context",context.toString());
                JSONObject result=new JSONObject((String)app.connection.call("ask_agent",input));
                JSONObject task=result.getJSONArray("actions").getJSONObject(0);
                if(!task.getString("kind").equals("create") || !task.getString("date").equals("2026-12-15"))
                    throw new AssertionError();
                out.putString("result","LIVE_PASS");
                finish(Activity.RESULT_OK,out);
                return;
            }
            step = "origin policy";
            if (PipCode.relay("https://100.64.0.2:4749") || !PipCode.relay("https://pip.example.org"))
                throw new AssertionError();
            for (String url : new String[] {"https://127.0.0.1", "https://localhost", "https://user@host.test",
                "http://pip.example.org", "https://host.test:8443", "https://host.test/",
                "https://pip.example.org?x", "https://pip.example.org#f", "https://bad.local"}) {
                try { PipCode.origin(url); throw new AssertionError(); }
                catch (IOException expected) { /* ignored */ }
            }
            step = "QR image";
            File file = app.file("test-pip.png");
            PipCode code = PipCode.read(app.getContentResolver(), Uri.fromFile(file));
            if (!code.qr || !file.delete()) throw new AssertionError();
            JSONObject ticket = new JSONObject(code.text);
            if (!PipCode.relay(ticket.getString("url"))) throw new AssertionError();
            step = "wrong pin";
            JSONObject bad = new JSONObject(code.text).put("pin","AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=");
            try { app.connection.call("pip_connect",bad); throw new AssertionError(); }
            catch (IOException expected) { /* No credential should have been sent. */ }
            step = "redeem";
            JSONObject paired=(JSONObject)app.connection.call("pip_connect",ticket);
            String device=paired.getString("device");
            if (paired.has("token") || !device.matches("[0-9a-f]{16}")) throw new AssertionError();
            step = "reject replay";
            try { app.connection.call("pip_connect",ticket); throw new AssertionError(); }
            catch (IOException expected) { /* prior pairing must survive */ }
            step = "Android Keystore and authenticated profile";
            Connection reopened = new Connection(app);
            JSONObject profile=(JSONObject)reopened.call("pip_profile",new JSONObject());
            if (!device.equals(profile.getString("device")) ||
                reopened.call("sync_settings",new JSONObject())!=null) throw new AssertionError();
            out.putString("result","PASS");
            out.putString("device",device);
            finish(Activity.RESULT_OK,out);
        } catch (Throwable e) {
            out.putString("failed",step+" ("+e.getClass().getSimpleName()+") "+e.getStackTrace()[0]);
            finish(Activity.RESULT_CANCELED,out);
        }
    }
}
