package com.example.grandpiano;

import android.net.Uri;
import android.webkit.WebResourceResponse;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Collections;
import java.util.Map;

/**
 * Keeps the Salamander piano samples on the device after the first download, so the app
 * works offline from the second launch on. Called from WebView's network threads.
 */
final class SampleCache {

    private static final String HOST = "tonejs.github.io";
    private static final String PATH_PREFIX = "/audio/salamander/";
    // The page fetches the samples cross-origin, so the cached answer must allow that too
    private static final Map<String, String> CORS = Collections.singletonMap("Access-Control-Allow-Origin", "*");

    private final File dir;

    SampleCache(File baseDir) {
        this.dir = new File(baseDir, "salamander");
    }

    static boolean handles(Uri url) {
        String path = url.getPath();
        return "https".equals(url.getScheme()) && HOST.equals(url.getHost())
                && path != null && path.startsWith(PATH_PREFIX) && path.endsWith(".mp3");
    }

    /** Returns the cached sample, downloading it first if needed; null lets WebView try the network itself. */
    WebResourceResponse serve(Uri url) {
        String name = url.getLastPathSegment();
        if (name == null || !name.matches("[A-Za-z0-9]+\\.mp3")) return null;
        File file = new File(dir, name);
        try {
            if (!file.isFile()) download(url.toString(), file);
            return new WebResourceResponse("audio/mpeg", null, 200, "OK", CORS, new FileInputStream(file));
        } catch (IOException e) {
            return null;
        }
    }

    private void download(String url, File target) throws IOException {
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Cannot create " + dir);
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setConnectTimeout(15_000);
        conn.setReadTimeout(30_000);
        // Write to a temp file and rename, so an interrupted download never leaves a broken sample behind
        File tmp = File.createTempFile(target.getName(), ".part", dir);
        try {
            if (conn.getResponseCode() != HttpURLConnection.HTTP_OK) throw new IOException("HTTP " + conn.getResponseCode());
            try (InputStream in = conn.getInputStream(); OutputStream out = new FileOutputStream(tmp)) {
                byte[] buf = new byte[16 * 1024];
                for (int n; (n = in.read(buf)) != -1; ) out.write(buf, 0, n);
            }
            if (tmp.length() == 0) throw new IOException("Empty sample");
            if (!tmp.renameTo(target) && !target.isFile()) throw new IOException("Cannot store " + target);
        } finally {
            conn.disconnect();
            if (tmp.exists()) tmp.delete();
        }
    }
}
