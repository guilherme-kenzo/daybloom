package com.daybloom.mobile;

import android.app.*;
import android.content.*;
import android.net.Uri;
import android.speech.RecognizerIntent;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.TextView;
import androidx.webkit.*;
import androidx.media3.common.*;
import androidx.media3.session.*;
import org.json.*;
import java.io.*;
import java.util.*;
import static java.nio.charset.StandardCharsets.UTF_8;

public final class MainActivity extends androidx.activity.ComponentActivity {
    private static final String ORIGIN="https://appassets.androidplatform.net";
    private Daybloom app;
    private WebView web;
    private JavaScriptReplyProxy channel;
    private String shortcut, shared;
    private int speechId;
    private MediaController controller;
    private int documentId, permissionId;
    private String export;
    private boolean ready;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        app=(Daybloom)getApplication();
        readIntent(getIntent());
        if(!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            TextView error=new TextView(this);
            error.setText("Update Android System WebView to use Daybloom.");
            error.setGravity(Gravity.CENTER);
            setContentView(error);
            return;
        }
        web=new WebView(this);
        web.setBackgroundColor(0xff19171f);
        if(Build.VERSION.SDK_INT>=30) {
            getWindow().setDecorFitsSystemWindows(false);
            web.setOnApplyWindowInsetsListener((v,insets)->{
                android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.ime()|WindowInsets.Type.displayCutout());
                ViewGroup.MarginLayoutParams p=(ViewGroup.MarginLayoutParams)v.getLayoutParams();
                if(p.leftMargin!=bars.left || p.rightMargin!=bars.right || p.topMargin!=bars.top || p.bottomMargin!=bars.bottom) {
                    p.setMargins(bars.left,bars.top,bars.right,bars.bottom);
                    v.setLayoutParams(p);
                }
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(web);
        getOnBackPressedDispatcher().addCallback(this,new androidx.activity.OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() { goBack(); }
        });
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setBlockNetworkLoads(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebChromeClient(new WebChromeClient());
        WebViewAssetLoader assets=new WebViewAssetLoader.Builder()
                .addPathHandler("/",new WebViewAssetLoader.AssetsPathHandler(this)).build();
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){ return true; }
            @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r) {
                WebResourceResponse res=assets.shouldInterceptRequest(r.getUrl());
                return res==null?new WebResourceResponse("text/plain","UTF-8",403,"Forbidden",Collections.emptyMap(),null):res;
            }
            @Override public boolean onRenderProcessGone(WebView w,RenderProcessGoneDetail detail) {
                recreate();
                return true;
            }
        });
        WebViewCompat.addWebMessageListener(web,"DaybloomNative", Collections.singleton(ORIGIN),
            (view,message,origin,mainFrame,reply)->{
                if(!mainFrame || !ORIGIN.equals(origin.toString())) return;
                channel=reply;
                try {
                    JSONObject req=new JSONObject(message.getData());
                    dispatch(req.getInt("id"),req.getString("method"),req.getJSONObject("args"));
                } catch(Exception ignored) {}
            });
        web.loadUrl(ORIGIN+"/index.html");
    }

    private void send(String key,Object id,Object value,String error) {
        runOnUiThread(()->{
            if(channel==null || isDestroyed()) return;
            try { channel.postMessage(new JSONObject().put(key,id).put("value",value==null?JSONObject.NULL:value).put("error",error).toString()); }
            catch(Exception ignored) {}
        });
    }
    private void reply(int id,Object value){ send("id",id,value,null); }
    private void fail(int id,Exception e){
        send("id",id,null,e instanceof IOException && e.getMessage()!=null?e.getMessage():"Daybloom could not complete this action.");
    }

    @Override public void onNewIntent(Intent intent){
        super.onNewIntent(intent);
        readIntent(intent);
        if(ready) deliver();
    }
    private void readIntent(Intent intent) {
        shortcut=intent.getAction();
        if(Intent.ACTION_SEND.equals(shortcut)){
            shortcut=null;
            if(!"text/plain".equals(intent.getType()))return;
            String text=intent.getStringExtra(Intent.EXTRA_TEXT);
            if(text!=null && !text.trim().isEmpty())shared=text.substring(0,Math.min(20000,text.length()));
        }
    }
    private void deliver(){
        if(shared!=null) {send("event","share",shared,null); shared=null;}
        if(shortcut!=null && !Intent.ACTION_MAIN.equals(shortcut)) send("event","shortcut",shortcut,null);
        shortcut=null;
    }

    private void goBack(){
        if(ready) send("event","back",null,null);
        else moveTaskToBack(true);
    }
    @Override public void onDestroy(){
        channel=null;
        if(controller!=null) controller.release();
        if(web!=null){ ((ViewGroup)web.getParent()).removeView(web); web.destroy(); }
        super.onDestroy();
    }

    private void radioState() {
        if(controller==null) return;
        String state=controller.getPlayerError()!=null?"failed":!controller.getPlayWhenReady()?"idle":
            controller.getPlaybackState()==Player.STATE_BUFFERING?"loading":controller.isPlaying()?"playing":"idle";
        MediaItem item=controller.getCurrentMediaItem();
        try { send("event","radio",new JSONObject().put("status",state).put("url",item==null?"":item.mediaId),null); }
        catch(JSONException ignored){}
    }

    private void radio(int id,String method,JSONObject args) throws Exception {
        if(controller==null) {
            var init=new MediaController.Builder(this,new SessionToken(this,new ComponentName(this,RadioService.class))).buildAsync();
            init.addListener(()->{
                try {
                    MediaController target=init.get();
                    if(isDestroyed()){target.release(); return;}
                    if(controller==null) {
                        controller=target;
                        controller.addListener(new Player.Listener(){
                            @Override public void onEvents(Player p,Player.Events events){radioState();}
                        });
                    } else target.release();
                    radio(id,method,args);
                } catch(Exception e){fail(id,e);}
            },getMainExecutor());
            return;
        }
        RadioService.command(controller,method,args);
        if(method.equals("radio_state")) radioState();
        reply(id,null);
    }

    private void dispatch(int id,String method,JSONObject args) {
        try {
            switch(method){
                case "ready": ready=true; deliver(); reply(id,null); break;
                case "background": moveTaskToBack(true); reply(id,null); break;
                case "dictate":
                    if(speechId!=0)throw new IOException("Dictation is already open.");
                    speechId=id;
                    try {
                        Intent voice=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                            .putExtra(RecognizerIntent.EXTRA_LANGUAGE,args.getString("locale"))
                            .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE,true)
                            .putExtra(RecognizerIntent.EXTRA_PROMPT,"Dictate a draft for Pip");
                        startActivityForResult(voice,34);
                    } catch(Exception e){
                        speechId=0;
                        throw new IOException("No speech service available. Install a speech provider or use your keyboard’s microphone.");
                    }
                    break;
                case "dictate_stop":
                    if(speechId!=0){finishActivity(34);reply(speechId,"");speechId=0;}
                    reply(id,null);
                    break;
                case "update_check":
                    app.network.execute(()->{
                        try { reply(id,Updates.check()); } catch(Exception e){ fail(id,e); }
                    });
                    break;
                case "update_install":
                    if (!getPackageManager().canRequestPackageInstalls()) {
                        startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:" + getPackageName())));
                        reply(id,"permission");
                        break;
                    }
                    app.network.execute(()->{
                        try {
                            Intent install = Updates.installer(app, args.getString("version"));
                            runOnUiThread(()->{
                                try { startActivity(install); reply(id,"installer"); }
                                catch(Exception e){ fail(id,new IOException("Could not open the Android installer.")); }
                            });
                        } catch(Exception e){fail(id,e);}
                    });
                    break;
                case "reminders": reply(id,Today.enabled(this)); break;
                case "reminders_set":
                    boolean on=args.getBoolean("on");
                    if(on && Build.VERSION.SDK_INT>=33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=android.content.pm.PackageManager.PERMISSION_GRANTED){
                        permissionId=id;
                        requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},42);
                    } else reminders(id,on);
                    break;
                case "scan_pip":
                    if(documentId!=0)throw new IOException("A picker is already open.");
                    documentId=id;
                    try {
                        Intent scan=new com.journeyapps.barcodescanner.ScanOptions()
                            .setDesiredBarcodeFormats(com.journeyapps.barcodescanner.ScanOptions.QR_CODE)
                            .setPrompt("Scan the QR code from your Pip server")
                            .setBeepEnabled(false).setOrientationLocked(false)
                            .setBarcodeImageEnabled(false).createScanIntent(this);
                        startActivityForResult(scan,35);
                    } catch(Exception e) {
                        documentId=0;
                        throw new IOException("Camera unavailable. Choose a private pairing file instead.");
                    }
                    break;
                case "import_workspace": case "pair": case "pair_pip": case "export_workspace":
                    document(id,method,args.optString("data",null)); break;
                case "sync_backups": recovery(id); break;
                default:
                    if(method.startsWith("radio_")) { radio(id,method,args); return; }
                    boolean remote=method.startsWith("sync_") || method.endsWith("_agent") || method.endsWith("pip_profile") || method.equals("pip_server") || method.equals("pip_disconnect");
                    (remote?app.network:app.disk).execute(()->{
                        try { reply(id,remote?app.connection.call(method,args):app.local(method,args)); }
                        catch(Exception e){fail(id,e);}
                    });
            }
        } catch(Exception e){fail(id,e);}
    }

    private void reminders(int id,boolean on){
        getSharedPreferences("reminders",0).edit().putBoolean("on",on).putLong("checked",System.currentTimeMillis()).apply();
        sendBroadcast(new Intent(this,Today.class));
        reply(id,Today.enabled(this));
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] result){
        super.onRequestPermissionsResult(code,permissions,result);
        if(code==42) reminders(permissionId,result.length>0 && result[0]==android.content.pm.PackageManager.PERMISSION_GRANTED);
    }

    private void recovery(int id) throws Exception {
        File dir=app.file("recovery");
        String[] names=dir.list((d,n)->n.endsWith(".json"));
        if(names==null || names.length==0) throw new IOException("No recovery copies yet.");
        Arrays.sort(names,Collections.reverseOrder());
        new AlertDialog.Builder(this).setTitle("Export a recovery copy")
            .setItems(names,(d,i)->app.disk.execute(()->{
                try {
                    String copy=new JSONObject(Daybloom.read(new File(dir,names[i]))).toString();
                    runOnUiThread(()->document(id,"export_workspace",copy));
                } catch(Exception e){fail(id,e);}
            })).setOnCancelListener(d->reply(id,null)).show();
    }
    private void document(int id,String method,String output) {
        if(documentId!=0){fail(id,new IOException("File picker already open."));return;}
        documentId=id;
        export=output;
        boolean pair=method.equals("pair");
        Intent intent=new Intent(output!=null?Intent.ACTION_CREATE_DOCUMENT:Intent.ACTION_OPEN_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE).setType(output!=null?"application/json":"*/*");
        if(output!=null) intent.putExtra(Intent.EXTRA_TITLE,"daybloom-backup.json");
        try { startActivityForResult(intent,pair?31:method.equals("pair_pip")?33:32); }
        catch(Exception e){documentId=0;fail(id,e);}
    }

    @Override public void onActivityResult(int code,int result,Intent intent){
        super.onActivityResult(code,result,intent);
        if(code==34) {
            ArrayList<String> values=result==RESULT_OK && intent!=null
                ? intent.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS) : null;
            if(speechId!=0)reply(speechId,values==null || values.isEmpty()?"":values.get(0));
            speechId=0;
            return;
        }
        if(code==35) {
            int id=documentId;
            documentId=0;
            if(id==0)return;
            if(result!=RESULT_OK || intent==null){reply(id,null);return;}
            try { confirmPip(id,intent.getStringExtra("SCAN_RESULT"),true); }
            catch(Exception e){ fail(id,new IOException("Invalid Pip QR. Generate a new code on your server.")); }
            return;
        }
        if(code!=31 && code!=32 && code!=33)return;
        int id=documentId;
        String output=export;
        documentId=0; export=null;
        if(result!=RESULT_OK || intent==null || intent.getData()==null){reply(id,null);return;}
        Uri uri=intent.getData();
        if(!"content".equals(uri.getScheme())) {fail(id,new IOException("Select a document."));return;}
        app.network.execute(()->{
            try{
                if(output!=null){
                    try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){out.write(output.getBytes(UTF_8));}
                    reply(id,true);
                } else {
                    if(code==33){
                        try {
                            PipCode codeData=PipCode.read(getContentResolver(),uri);
                            confirmPip(id,codeData.text,codeData.qr);
                        } catch(Exception e) {
                            fail(id,new IOException("Choose the Pip server’s QR image or private pairing file."));
                        }
                        return;
                    }
                    String raw;
                    try(InputStream in=getContentResolver().openInputStream(uri)){raw=Connection.readStream(in,code!=32?16384:32*1024*1024);}
                    if(code==32) { reply(id,raw); return; }
                    JSONObject pairing=new JSONObject(raw);
                    pairing.getString("server");
                    java.net.URI address=new java.net.URI(pairing.getString("url"));
                    if(!"https".equals(address.getScheme()) || address.getHost()==null || address.getUserInfo()!=null)
                        throw new IOException("Invalid HTTPS pairing file.");
                    String origin=address.getHost()+(address.getPort()<0?"":":"+address.getPort());
                    runOnUiThread(()->new AlertDialog.Builder(this)
                        .setTitle("Merge this workspace?")
                        .setMessage("Tasks, goals, projects and farm progress will sync with "+origin+". Only continue if you recognize this address.")
                        .setNegativeButton("Cancel",(dialog,which)->reply(id,null))
                        .setOnCancelListener(dialog->reply(id,null))
                        .setPositiveButton("Connect and merge",(dialog,which)->app.network.execute(()->{
                            try{ reply(id,app.connection.call("sync_connect",pairing)); }
                            catch(Exception e){ fail(id,e); }
                        })).show());
                }
            } catch(Exception e){fail(id,e);}
        });
    }

    private void confirmPip(int id,String raw,boolean qr) throws Exception {
        if(raw==null || raw.length()>16384)throw new IOException();
        JSONObject pairing=new JSONObject(raw);
        if(qr && !"daybloom-pip-v1".equals(pairing.optString("pairing")))throw new IOException();
        pairing.getString("daybloom-pip-v1".equals(pairing.optString("pairing"))?"pin":"certificate");
        pairing.getString("token");
        String origin=PipCode.origin(pairing.getString("url"));
        runOnUiThread(()->new AlertDialog.Builder(this)
            .setTitle("Connect Pip?")
            .setMessage("Your prompts, recent messages and task context will go to "+origin+
                " and Codex when you chat. Only connect a server you recognize. Task sync stays separate.")
            .setNegativeButton("Cancel",(dialog,which)->reply(id,null))
            .setOnCancelListener(dialog->reply(id,null))
            .setPositiveButton("Connect",(dialog,which)->app.network.execute(()->{
                try { reply(id,app.connection.call("pip_connect",pairing)); }
                catch(Exception e){fail(id,e);}
            })).show());
    }
}
