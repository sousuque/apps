package com.example.grandpiano;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.MimeTypeMap;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/**
 * Serves the bundled page from an https origin (so fetch/CORS/localStorage behave as on the web),
 * answers piano-sample requests from {@link SampleCache}, and opens other links in the browser.
 */
final class PianoWebViewClient extends WebViewClient {

    // Reserved by Android for exactly this purpose; never resolved over the network
    private static final String APP_HOST = "appassets.androidplatform.net";
    static final String START_URL = "https://" + APP_HOST + "/index.html";

    // Android-only tweaks are kept out of index.html so it can stay identical to the web version
    private static final String HEAD_INJECTION = "<link rel=\"stylesheet\" href=\"android.css\">\n";
    private static final String BODY_INJECTION = "<script src=\"android.js\"></script>\n";

    private final Context context;
    private final AssetManager assets;
    private final SampleCache samples;

    PianoWebViewClient(Context context) {
        this.context = context;
        this.assets = context.getAssets();
        this.samples = new SampleCache(context.getNoBackupFilesDir());
    }

    @Override
    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        Uri url = request.getUrl();
        if (APP_HOST.equals(url.getHost())) return serveAsset(url.getPath());
        if ("GET".equals(request.getMethod()) && SampleCache.handles(url)) return samples.serve(url);
        return null;
    }

    @Override
    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        Uri url = request.getUrl();
        if (APP_HOST.equals(url.getHost())) return false;
        try {
            context.startActivity(new Intent(Intent.ACTION_VIEW, url).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (ActivityNotFoundException ignored) {
            // No browser installed: stay on the piano
        }
        return true;
    }

    private WebResourceResponse serveAsset(String path) {
        String name = (path == null || path.equals("/")) ? "index.html" : path.substring(1);
        try {
            InputStream in = assets.open(name);
            if (name.equals("index.html")) in = withAndroidTweaks(in);
            return new WebResourceResponse(mimeType(name), "utf-8", in);
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null,
                    new ByteArrayInputStream(new byte[0]));
        }
    }

    private static InputStream withAndroidTweaks(InputStream in) throws IOException {
        String html = new String(readAll(in), StandardCharsets.UTF_8);
        html = insertBefore(html, "</head>", HEAD_INJECTION);
        html = insertBefore(html, "</body>", BODY_INJECTION);
        return new ByteArrayInputStream(html.getBytes(StandardCharsets.UTF_8));
    }

    private static String insertBefore(String html, String tag, String insertion) {
        int i = html.lastIndexOf(tag);
        return i < 0 ? html : html.substring(0, i) + insertion + html.substring(i);
    }

    private static byte[] readAll(InputStream in) throws IOException {
        try (InputStream src = in) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16 * 1024];
            for (int n; (n = src.read(buf)) != -1; ) out.write(buf, 0, n);
            return out.toByteArray();
        }
    }

    private static String mimeType(String name) {
        String ext = name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        switch (ext) {
            case "html": return "text/html";
            case "css":  return "text/css";
            case "js":   return "text/javascript";
            default:
                String type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
                return type != null ? type : "application/octet-stream";
        }
    }
}
