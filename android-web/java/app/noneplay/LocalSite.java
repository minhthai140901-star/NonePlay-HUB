package app.noneplay;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** Answers the page's own-origin requests: bundled files, YouTube data, channel pictures, clipboard, sharing. */
final class LocalSite {
    /** Google's reserved address for content bundled inside an app. */
    static final String HOST = "appassets.androidplatform.net";
    static final String ORIGIN = "https://" + HOST;

    private static final int MAX_PAGE = 12 * 1024 * 1024;
    private static final int MAX_IMAGE = 2 * 1024 * 1024;
    private static final Set<String> DATA_HOSTS = set("www.youtube.com", "suggestqueries.google.com");
    // Same lists as avatar-proxy in server.ts.
    private static final Set<String> IMAGE_HOSTS =
            set("yt3.googleusercontent.com", "yt3.ggpht.com", "i.ytimg.com", "i9.ytimg.com");
    private static final Set<String> IMAGE_TYPES =
            set("image/jpeg", "image/jpg", "image/png", "image/webp", "image/avif", "image/gif");

    private final MainActivity activity;

    LocalSite(MainActivity activity) {
        this.activity = activity;
    }

    private static Set<String> set(String... v) {
        return Collections.unmodifiableSet(new HashSet<String>(Arrays.asList(v)));
    }

    static boolean isLocal(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getHost());
    }

    /** Returns null for every other site, which lets the WebView load it normally. */
    WebResourceResponse respond(WebResourceRequest request) {
        Uri uri = request.getUrl();
        if (!isLocal(uri)) return null;
        String path = uri.getPath() == null ? "/" : uri.getPath();
        try {
            if (path.startsWith("/__np/")) {
                // Embedded sites cannot add this header, so only NonePlay itself reaches these.
                if (!"GET".equals(request.getMethod()) || !"1".equals(header(request, "X-NonePlay"))) {
                    return text(403, "Forbidden");
                }
                if (path.equals("/__np/upstream")) return upstream(uri);
                if (path.equals("/__np/clipboard")) return clipboard();
                if (path.equals("/__np/share")) return share(uri);
                if (path.equals("/__np/google")) {
                    activity.googleToken(Integer.parseInt(uri.getQueryParameter("id")),
                            "1".equals(uri.getQueryParameter("ask")), uri.getQueryParameter("email"));
                    return text(200, "");
                }
                if (path.equals("/__np/player")) {
                    activity.playerChanged(Integer.parseInt(uri.getQueryParameter("n")),
                            uri.getQueryParameter("state"), uri.getQueryParameter("title"));
                    return text(200, "");
                }
                return text(404, "Not found");
            }
            if (path.equals("/api/youtube/avatar-proxy")) return picture(uri.getQueryParameter("url"));
            return asset(path);
        } catch (IOException e) {
            return text(502, "Network error");
        } catch (RuntimeException e) {
            return text(400, "Bad request");
        }
    }

    private static String header(WebResourceRequest r, String name) {
        for (Map.Entry<String, String> h : r.getRequestHeaders().entrySet()) {
            if (name.equalsIgnoreCase(h.getKey())) return h.getValue();
        }
        return null;
    }

    private WebResourceResponse asset(String path) {
        String file = path.equals("/") ? "index.html" : path.substring(1);
        if (file.contains("..")) return text(404, "Not found");
        try {
            InputStream in = activity.getAssets().open("www/" + file);
            return new WebResourceResponse(mime(file), charset(file), 200, "OK",
                    Collections.singletonMap("Cache-Control", "no-cache"), in);
        } catch (IOException e) {
            return text(404, "Not found");
        }
    }

    private static String mime(String f) {
        String e = f.substring(f.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        if (e.equals("html")) return "text/html";
        if (e.equals("js")) return "text/javascript";
        if (e.equals("css")) return "text/css";
        if (e.equals("svg")) return "image/svg+xml";
        if (e.equals("png")) return "image/png";
        if (e.equals("woff2")) return "font/woff2";
        if (e.equals("json")) return "application/json";
        return "application/octet-stream";
    }

    private static String charset(String f) {
        return f.endsWith(".png") || f.endsWith(".woff2") ? null : "utf-8";
    }

    private WebResourceResponse upstream(Uri uri) throws IOException {
        URL url = new URL(uri.getQueryParameter("url"));
        HttpURLConnection c = open(url, DATA_HOSTS, 9000);
        if (c == null) return text(400, "Host not allowed");
        String ua = uri.getQueryParameter("ua");
        String lang = uri.getQueryParameter("lang");
        if (ua != null && !ua.isEmpty()) c.setRequestProperty("User-Agent", ua);
        if (lang != null && !lang.isEmpty()) c.setRequestProperty("Accept-Language", lang);
        try {
            int code = c.getResponseCode();
            if (!DATA_HOSTS.contains(c.getURL().getHost())) return text(502, "Redirected away");
            if (code != 200) return text(code >= 400 ? code : 502, "Upstream " + code);
            String type = c.getContentType();
            String[] parts = (type == null ? "text/plain" : type).split(";");
            String charset = "utf-8";
            for (String p : parts) {
                p = p.trim();
                if (p.toLowerCase(Locale.ROOT).startsWith("charset=")) charset = p.substring(8).replace("\"", "");
            }
            // The page always decodes as UTF-8, so convert the few answers that are not.
            byte[] body = read(c.getInputStream(), MAX_PAGE);
            if (!charset.equalsIgnoreCase("utf-8")) body = new String(body, charset).getBytes("UTF-8");
            return bytes(200, parts[0].trim(), "utf-8", body);
        } finally {
            c.disconnect();
        }
    }

    private WebResourceResponse picture(String raw) throws IOException {
        if (raw == null || raw.length() > 600) return text(400, "Invalid image URL");
        HttpURLConnection c = open(new URL(raw), IMAGE_HOSTS, 6000);
        if (c == null) return text(400, "Invalid image host");
        c.setInstanceFollowRedirects(false);
        try {
            if (c.getResponseCode() != 200) return text(404, "Avatar unavailable");
            String type = String.valueOf(c.getContentType()).split(";")[0].trim().toLowerCase(Locale.ROOT);
            if (!IMAGE_TYPES.contains(type)) return text(415, "Unsupported image format");
            WebResourceResponse r = bytes(200, type, null, read(c.getInputStream(), MAX_IMAGE));
            r.setResponseHeaders(Collections.singletonMap("Cache-Control", "public, max-age=86400"));
            return r;
        } finally {
            c.disconnect();
        }
    }

    private static HttpURLConnection open(URL url, Set<String> hosts, int timeout) throws IOException {
        if (!"https".equals(url.getProtocol()) || url.getUserInfo() != null || !hosts.contains(url.getHost())
                || (url.getPort() != -1 && url.getPort() != 443)) {
            return null;
        }
        HttpURLConnection c = (HttpURLConnection) url.openConnection();
        c.setConnectTimeout(timeout);
        c.setReadTimeout(timeout);
        return c;
    }

    private static byte[] read(InputStream in, int max) throws IOException {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream(64 * 1024);
            byte[] buf = new byte[32 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                if (out.size() > max) throw new IOException("too large");
            }
            return out.toByteArray();
        } finally {
            in.close();
        }
    }

    private WebResourceResponse clipboard() {
        ClipboardManager cm = (ClipboardManager) activity.getSystemService(Context.CLIPBOARD_SERVICE);
        ClipData d = cm.getPrimaryClip();
        CharSequence t = d == null || d.getItemCount() == 0 ? null : d.getItemAt(0).coerceToText(activity);
        return text(200, t == null ? "" : t.toString());
    }

    private WebResourceResponse share(Uri uri) {
        final Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain")
                .putExtra(Intent.EXTRA_SUBJECT, uri.getQueryParameter("title"))
                .putExtra(Intent.EXTRA_TEXT, uri.getQueryParameter("text"));
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                activity.startActivity(Intent.createChooser(send, null));
            }
        });
        return text(200, "");
    }

    private static WebResourceResponse text(int code, String body) {
        try {
            return bytes(code, "text/plain", "utf-8", body.getBytes("UTF-8"));
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    private static WebResourceResponse bytes(int code, String mime, String charset, byte[] body) {
        return new WebResourceResponse(mime, charset, code, code == 200 ? "OK" : "Error",
                Collections.singletonMap("Cache-Control", "no-store"), new ByteArrayInputStream(body));
    }
}
