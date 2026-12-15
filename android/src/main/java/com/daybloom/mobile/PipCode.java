package com.daybloom.mobile;

import android.content.ContentResolver;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.RGBLuminanceSource;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;
import java.io.BufferedInputStream;
import java.io.IOException;
import java.net.URI;
import java.security.MessageDigest;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;
import javax.net.ssl.X509TrustManager;
import android.util.Base64;

final class PipCode {
    final String text;
    final boolean qr;
    PipCode(String text,boolean qr){ this.text=text;this.qr=qr; }

    static String origin(String url) throws Exception {
        URI u=new URI(url);
        String host=u.getHost();
        if(host!=null && url.equals("https://"+host) && host.length()<=253){
            String[] labels=host.split("\\.",-1);
            String suffix=labels[labels.length-1];
            if(labels.length<2 || !suffix.matches("[a-z]{2,63}") ||
                suffix.matches("localhost|local|internal|lan|arpa"))throw new IOException();
            for(String part:labels){
                if(!part.matches("[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?"))throw new IOException();
            }
            return host;
        }
        if(host==null || !host.matches("100\\.[0-9]{1,3}\\.[0-9]{1,3}\\.[0-9]{1,3}")
            || !url.equals("https://"+host+":4749")) throw new IOException();
        String[] octets=host.split("\\.");
        int second=Integer.parseInt(octets[1]);
        if(second<64 || second>127)throw new IOException();
        for(String part:octets){
            int n=Integer.parseInt(part);
            if(n>255 || !Integer.toString(n).equals(part))throw new IOException();
        }
        return host+":4749";
    }

    static boolean relay(String url) throws Exception {
        return !origin(url).endsWith(":4749");
    }

    // The one-time QR pins the SHA-256 digest of the exact leaf certificate.
    // HttpsURLConnection also verifies the origin with its normal hostname verifier.
    static final class InvitationTrust implements X509TrustManager {
        private final byte[] expected;
        InvitationTrust(String pin) throws CertificateException {
            expected=Base64.decode(pin,Base64.NO_WRAP);
            if(expected.length!=32)throw new CertificateException();
        }
        void verify(byte[] der) throws CertificateException {
            try {
                if(!MessageDigest.isEqual(expected,MessageDigest.getInstance("SHA-256").digest(der)))
                    throw new CertificateException("Pip certificate mismatch.");
            } catch(java.security.NoSuchAlgorithmException e){ throw new CertificateException(e); }
        }
        @Override public void checkServerTrusted(X509Certificate[] chain,String authType) throws CertificateException {
            if(chain==null || chain.length==0)throw new CertificateException();
            chain[0].checkValidity();
            verify(chain[0].getEncoded());
        }
        @Override public void checkClientTrusted(X509Certificate[] chain,String authType) throws CertificateException {
            throw new CertificateException();
        }
        @Override public X509Certificate[] getAcceptedIssuers(){return new X509Certificate[0];}
    }

    // Decode QR images locally, without handing the pairing secret to a web page.
    static PipCode read(ContentResolver resolver, Uri uri) throws Exception {
        try(BufferedInputStream input=new BufferedInputStream(resolver.openInputStream(uri))){
            input.mark(12);
            int start=input.read();
            input.reset();
            if(start!=137 && start!=255)return new PipCode(Connection.readStream(input,16384),false);
            BitmapFactory.Options opt=new BitmapFactory.Options();
            opt.inJustDecodeBounds=true;
            input.mark(65536);
            BitmapFactory.decodeStream(input,null,opt);
            if(opt.outWidth<=0 || opt.outHeight<=0 || opt.outWidth>8192 || opt.outHeight>8192)throw new IOException();
            input.reset();
            opt.inSampleSize=1;
            while(Math.max(opt.outWidth,opt.outHeight)/opt.inSampleSize>1800) opt.inSampleSize*=2;
            opt.inJustDecodeBounds=false;
            Bitmap bmp=BitmapFactory.decodeStream(input,null,opt);
            if(bmp==null)throw new IOException();
            int w=bmp.getWidth(),h=bmp.getHeight();
            int[] rgb=new int[w*h];
            bmp.getPixels(rgb,0,w,0,0,w,h);
            bmp.recycle();
            var source=new RGBLuminanceSource(w,h,rgb);
            var image=new BinaryBitmap(new HybridBinarizer(source));
            try {
                return new PipCode(new QRCodeReader().decode(image).getText(),true);
            } catch(com.google.zxing.ReaderException e){
                return new PipCode(new QRCodeReader().decode(image,java.util.Collections.singletonMap(
                    com.google.zxing.DecodeHintType.PURE_BARCODE,Boolean.TRUE)).getText(),true);
            }
        }
    }
}
