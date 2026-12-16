package com.daybloom.mobile;

import android.security.keystore.*;
import android.util.Base64;
import java.io.*;
import java.net.*;
import java.security.*;
import java.util.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import javax.net.ssl.*;
import org.json.*;
import static java.nio.charset.StandardCharsets.UTF_8;

final class Connection {
    private static final int LIMIT=8*1024*1024+1024;
    private final Daybloom app;
    private final File config;
    private static final String KEY="daybloom.connection.v1";
    Connection(Daybloom app) { this.app=app; config=app.file("sync.enc"); }

    private SecretKey key() throws Exception {
        KeyStore store=KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if(store.containsAlias(KEY)) return (SecretKey)store.getKey(KEY,null);
        KeyGenerator gen=KeyGenerator.getInstance("AES","AndroidKeyStore");
        gen.init(new KeyGenParameterSpec.Builder(KEY,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return gen.generateKey();
    }

    private synchronized void save(File config,JSONObject data) throws Exception {
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE,key());
        byte[] encrypted=cipher.doFinal(data.toString().getBytes(UTF_8));
        Daybloom.write(config,Base64.encodeToString(cipher.getIV(),Base64.NO_WRAP)+"."+Base64.encodeToString(encrypted,Base64.NO_WRAP));
    }

    private synchronized JSONObject load(File config) throws Exception {
        if(!config.exists()) return null;
        String[] parts=Daybloom.read(config).split("\\.");
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(parts[0],Base64.DEFAULT)));
        return new JSONObject(new String(cipher.doFinal(Base64.decode(parts[1],Base64.DEFAULT)),UTF_8));
    }

    static String readStream(InputStream in,int limit) throws IOException {
        ByteArrayOutputStream out=new ByteArrayOutputStream();
        byte[] chunk=new byte[16384];
        int n;
        while((n=in.read(chunk))!=-1) {
            if(n+out.size()>limit) throw new IOException("File exceeds the size limit.");
            out.write(chunk,0,n);
        }
        return new String(out.toByteArray(),UTF_8);
    }

    static String villageKey(String server,String token) throws GeneralSecurityException {
        String context="daybloom-village-v1:"+server+":"+token;
        byte[] digest=MessageDigest.getInstance("SHA-256").digest(context.getBytes(UTF_8));
        StringBuilder derived=new StringBuilder();
        for(byte b:digest) derived.append(String.format(Locale.ROOT,"%02x",b&0xff));
        return derived.toString();
    }

    private static JSONObject post(JSONObject c,String action,JSONObject body) throws Exception {
        URL url=new URI(c.getString("url")+"/v1/"+action).toURL();
        if(!"https".equals(url.getProtocol()) || url.getHost().isEmpty() || url.getUserInfo()!=null || url.getQuery()!=null || url.getRef()!=null)
            throw new IOException("Use an HTTPS URL without credentials, query or fragment.");
        String token=c.getString("token");
        if(!token.matches("[!-~]{32,256}")) throw new IOException("Enter the full access token.");
        if(action.equals("village")) token=villageKey(c.getString("server"),token);
        HttpsURLConnection http=(HttpsURLConnection)url.openConnection();
        try {
            if(action.equals("pair") || c.has("certificate")) {
                // Use the exact leaf pin on every request. The platform still verifies
                // the certificate's DNS/IP subject alternative name against the URL.
                String pin=action.equals("pair") ? c.getString("pin") :
                    Base64.encodeToString(MessageDigest.getInstance("SHA-256").digest(
                        Base64.decode(c.getString("certificate"),Base64.DEFAULT)),Base64.NO_WRAP);
                SSLContext tls=SSLContext.getInstance("TLS");
                tls.init(null,new TrustManager[]{new PipCode.InvitationTrust(pin)},null);
                http.setSSLSocketFactory(tls.getSocketFactory());
            }
            http.setInstanceFollowRedirects(false);
            http.setConnectTimeout(6500);
            http.setReadTimeout(action.equals("ask")?195000:25000);
            http.setRequestMethod("POST");
            http.setRequestProperty("Content-Type","application/json");
            http.setRequestProperty("Authorization","Bearer "+token);
            byte[] raw=body.toString().getBytes(UTF_8);
            if(raw.length>LIMIT) throw new IOException("Workspace exceeds the 8 MiB sync limit.");
            http.setDoOutput(true);
            http.setFixedLengthStreamingMode(raw.length);
            try(OutputStream out=http.getOutputStream()){ out.write(raw); }
            switch(http.getResponseCode()) {
                case 200: try(InputStream in=http.getInputStream()){ return new JSONObject(readStream(in,LIMIT)); }
                case 401: case 403: throw new IOException(action.equals("pair")?
                    "This QR code expired or was already used. Generate a new one.":
                    "Access denied. Check your pairing or token.");
                case 409: throw new IOException(action.equals("ask")?"Pip stopped.":"stale");
                case 412: throw new IOException("Server history changed. Sync stopped to protect your data.");
                case 429: throw new IOException("Pip is busy. Try again shortly.");
                default: throw new IOException("Server returned HTTP "+http.getResponseCode()+
                    ((c.has("certificate")||c.has("pin"))?". Check the Pip server and Codex login.":". Check the sync server."));
            }
        } catch(SocketTimeoutException | ConnectException | UnknownHostException | SSLException e) {
            if(c.has("certificate")||c.has("pin")){
                if(e instanceof SSLException)throw new IOException("Pip could not verify the secure connection. Check the server or scan a new code.");
                throw new IOException(PipCode.relay(c.getString("url")) ?
                    "Cannot reach Pip. Check your internet connection and server." :
                    "Cannot reach the private server. Check Tailscale or switch to a relay QR.");
            }
            throw new IOException("Cannot reach the server. Check your connection and the HTTPS address.");
        } finally { http.disconnect(); }
    }

    private static JSONObject info(JSONObject cfg) throws Exception {
        return new JSONObject(cfg,new String[]{"url","server"});
    }

    Object call(String method,JSONObject args) throws Exception {
        File pip=app.file("pip.enc");
        if(method.equals("pip_server")) {
            JSONObject saved=load(pip);
            if(saved==null) return null;
            return new JSONObject(saved,new String[]{"url","host","device"});
        }
        if(method.equals("pip_disconnect")){
            synchronized(this){ if(pip.exists() && !pip.delete()) throw new IOException("Cannot unpair."); }
            return null;
        }
        if(method.equals("pip_connect")){
            boolean relay=PipCode.relay(args.getString("url"));
            if(relay && !"daybloom-pip-v1".equals(args.optString("pairing")))
                throw new IOException("Scan a single-use QR from your Pip server.");
            JSONObject host=new JSONObject(args,new String[]{"url","token","certificate"});
            if("daybloom-pip-v1".equals(args.optString("pairing"))) {
                JSONObject paired=post(args,"pair",new JSONObject());
                String certificate=paired.getString("certificate");
                new PipCode.InvitationTrust(args.getString("pin")).verify(Base64.decode(certificate,Base64.DEFAULT));
                host.put("certificate",certificate);
                host.put("token",paired.getString("token"));
            }
            host.getString("certificate");
            JSONObject result=post(host,"profile",new JSONObject());
            result.getJSONObject("profile");
            String name=result.optString("host","").trim();
            if(name.length()<=64)host.put("host",name);
            String device=result.optString("device","");
            if(relay){
                if(!device.matches("[0-9a-f]{16}"))throw new IOException("Update the Pip server and try again.");
                host.put("device",device);
            }
            // Retain the previous working host until the replacement has authenticated.
            save(pip,host);
            return new JSONObject(host,new String[]{"url","host","device"});
        }
        if(method.equals("sync_disconnect")) {
            synchronized(this){ if(config.exists() && !config.delete()) throw new IOException("Cannot disconnect."); }
            return null;
        }
        if(method.equals("sync_connect")) {
            JSONObject cfg=new JSONObject().put("url",args.getString("url").trim().replaceAll("/+$",""))
                    .put("token",args.getString("token").trim());

            String server=UUID.fromString(post(cfg,"read",new JSONObject()).getString("server")).toString();
            if(args.has("server") && !server.equals(args.getString("server"))) throw new IOException("Unexpected server identity.");
            save(config,cfg.put("server",server));
            return info(cfg);
        }
        JSONObject cfg=load(method.startsWith("sync_")?config:pip);
        if(method.equals("sync_settings")) return cfg==null?null:info(cfg);
        if(method.equals("sync_request")){
            String action=args.getString("action");
            JSONObject body=args.getJSONObject("body");
            if(cfg==null || !(action.equals("read")||action.equals("write")||action.equals("village")) || !cfg.getString("server").equals(body.getString("server")))
                throw new IOException("The sync connection has changed.");
            return post(cfg,action,body);
        }
        if(cfg==null || !cfg.has("certificate")) throw new IOException("Connect Pip under Settings → Pip to chat.");
        return switch(method) {
            case "pip_profile" -> post(cfg,"profile",new JSONObject());
            case "save_pip_profile" -> post(cfg,"preferences",args);
            case "ask_agent" -> post(cfg,"ask",args).getString("reply");
            case "cancel_agent" -> post(cfg,"cancel",new JSONObject());
            default -> throw new IOException("Unknown action.");
        };
    }
}
