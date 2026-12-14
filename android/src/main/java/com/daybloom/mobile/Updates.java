package com.daybloom.mobile;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import androidx.core.content.FileProvider;
import java.io.*;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

/** The feed can name a release, never an arbitrary download location. */
final class Updates {
    private static final String RELEASES = "https://github.com/guilherme-kenzo/daybloom/releases/";
    private static final int MAX_APK = 80 * 1024 * 1024;

    private static InputStream open(String url) throws IOException {
        URL target = new URL(url);
        for (int i = 0; i < 5; i++) {
            String host = target.getHost();
            if (!"https".equals(target.getProtocol()) || target.getUserInfo() != null ||
                (target.getPort() != -1 && target.getPort() != 443) ||
                !(host.equals("github.com") || host.equals("release-assets.githubusercontent.com")
                    || host.equals("objects.githubusercontent.com"))) {
                throw new IOException("Unexpected download location. Update blocked.");
            }
            HttpsURLConnection http = (HttpsURLConnection) target.openConnection();
            http.setConnectTimeout(12000);
            http.setReadTimeout(25000);
            http.setInstanceFollowRedirects(false);
            http.setUseCaches(false);
            http.setRequestProperty("User-Agent", "Daybloom-Android");
            int code = http.getResponseCode();
            if (code == 200) return http.getInputStream();
            String next = http.getHeaderField("Location");
            http.disconnect();
            if (code < 300 || code >= 400 || next == null) break;
            target = new URL(target, next);
        }
        throw new IOException("Could not reach GitHub Releases. Try again later.");
    }

    static JSONObject check() throws Exception {
        try (InputStream stream = open(RELEASES + "latest/download/latest.json")) {
            JSONObject feed = new JSONObject(Connection.readStream(stream, 65536));
            JSONObject android = feed.getJSONObject("android");
            String version = feed.getString("version");
            if (!version.matches("[0-9]{1,5}\\.[0-9]{1,5}\\.[0-9]{1,5}")
                || !android.getString("sha256").matches("[a-f0-9]{64}"))
                throw new IOException("Invalid Daybloom release.");
            if (android.getLong("versionCode") <= BuildConfig.VERSION_CODE) return null;
            return android.put("version",version).put("notes",feed.optString("notes",""));
        }
    }

    static synchronized Intent installer(Context context, String version) throws Exception {
        JSONObject release = check();
        if (release == null || !version.equals(release.getString("version")))
            throw new IOException("The release changed. Check for updates again.");
        File dir = new File(context.getCacheDir(),"updates");
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Check available storage.");
        File apk = new File(dir, "Daybloom-" + version + ".apk");
        File temp = File.createTempFile("download-", ".apk", dir);
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            try (InputStream in = open(RELEASES + "download/v" + version + "/Daybloom-" + version + "-android.apk");
                 FileOutputStream out = new FileOutputStream(temp)) {
                byte[] buffer = new byte[32768];
                int count, total = 0;
                while ((count = in.read(buffer)) != -1) {
                    total += count;
                    if (total > MAX_APK) throw new IOException("Unexpected app size.");
                    digest.update(buffer, 0, count);
                    out.write(buffer, 0, count);
                }
                out.getFD().sync();
            }
            StringBuilder hex = new StringBuilder();
            for (byte b : digest.digest()) hex.append(String.format("%02x",b & 255));
            if (!hex.toString().equals(release.getString("sha256")))
                throw new IOException("Download verification failed. Try again.");
            PackageManager pm = context.getPackageManager();
            PackageInfo current = pm.getPackageInfo(context.getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
            PackageInfo next = pm.getPackageArchiveInfo(temp.getAbsolutePath(), PackageManager.GET_SIGNING_CERTIFICATES);
            if (next == null || !context.getPackageName().equals(next.packageName)
                || next.getLongVersionCode() != release.getLong("versionCode")
                || next.getLongVersionCode() <= current.getLongVersionCode() || !version.equals(next.versionName)
                || next.signingInfo == null || current.signingInfo == null
                || !Arrays.equals(next.signingInfo.getApkContentsSigners(),current.signingInfo.getApkContentsSigners())) {
                throw new IOException("This update does not match your signed Daybloom app.");
            }
            if (!temp.renameTo(apk)) throw new IOException("Could not prepare update.");
            Uri uri = FileProvider.getUriForFile(context, context.getPackageName() + ".updates", apk);
            return new Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } finally {
            temp.delete();
        }
    }
}
