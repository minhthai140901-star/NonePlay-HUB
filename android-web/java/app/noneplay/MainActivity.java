package app.noneplay;

import android.annotation.TargetApi;
import android.app.Activity;
import android.app.PictureInPictureParams;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.util.Rational;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.ConsoleMessage;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import org.json.JSONObject;

/** Shows the NonePlay web app from files inside the APK. */
public class MainActivity extends Activity {
    private static final int INK = 0xFF090B10;

    private FrameLayout root;
    private WebView web;
    private View fullscreenView;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private WindowInsets lastInsets;

    private static MainActivity live;
    private int lastReport;
    private boolean playing;
    private boolean stopped;
    private boolean inPip;
    private final GoogleAccount google = new GoogleAccount(this);

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        root = new FrameLayout(this);
        root.setBackgroundColor(INK);
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                lastInsets = insets;
                applyInsets();
                return insets.consumeSystemWindowInsets();
            }
        });
        setContentView(root);
        live = this;
        // Only a fresh launch carries a link to open; rebuilt screens must not replay an old one.
        boolean fresh = state == null && (getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0;
        String link = fresh ? linkIn(getIntent()) : null;
        openWeb(link == null ? "/" : "/?open=" + Uri.encode(link));
    }

    private static String linkIn(Intent i) {
        String text = Intent.ACTION_VIEW.equals(i.getAction()) ? i.getDataString()
                : Intent.ACTION_SEND.equals(i.getAction()) ? i.getStringExtra(Intent.EXTRA_TEXT) : null;
        return text == null || text.length() > 2048 ? null : text;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String link = linkIn(intent);
        if (link != null) run("window.__npOpen&&__npOpen(" + JSONObject.quote(link) + ")");
    }

    private void run(String js) {
        if (web != null) web.evaluateJavascript(js, null);
    }

    /** Play or pause from the notification, lock screen, headset or floating window. */
    static void control(String action) {
        if (live != null) live.run("window.dispatchEvent(new CustomEvent('noneplay:control',{detail:'" + action + "'}))");
    }

    /** Called by the page (any thread) whenever the main player starts, pauses or closes. */
    void playerChanged(final int number, final String state, final String title) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (number < lastReport || isDestroyed()) return;
                lastReport = number;
                playing = "playing".equals(state);
                if ("none".equals(state)) {
                    PlayerService.stop(MainActivity.this);
                } else {
                    PlayerService.update(MainActivity.this, playing, title == null ? "" : title);
                }
                if (Build.VERSION.SDK_INT >= 26 && canPip()) pip(false);
                if (playing) askForNotifications();
            }
        });
    }

    /** Once: without this permission playback still works, only the controls stay hidden. */
    private void askForNotifications() {
        String permission = "android.permission.POST_NOTIFICATIONS";
        if (Build.VERSION.SDK_INT < 33 || stopped
                || checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED) return;
        SharedPreferences p = getPreferences(Context.MODE_PRIVATE);
        if (p.getBoolean("asked", false)) return;
        p.edit().putBoolean("asked", true).apply();
        requestPermissions(new String[] {permission}, 1);
    }

    /** Called by the page (any thread). The answer goes back through __npGoogleDone. */
    void googleToken(final int id, final boolean mayAsk, final String email) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                google.request(id, mayAsk, email);
            }
        });
    }

    void googleDone(int id, String token, String error) {
        run("window.__npGoogleDone&&__npGoogleDone(" + id + "," + (token == null ? "null" : JSONObject.quote(token))
                + "," + (error == null ? "null" : JSONObject.quote(error)) + ")");
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == GoogleAccount.REQUEST) google.answered(data);
    }

    private boolean canPip() {
        return getPackageManager().hasSystemFeature("android.software.picture_in_picture");
    }

    // Floating windows exist since API 26, automatic entry since 31.
    @TargetApi(26)
    private void pip(boolean enterNow) {
        PictureInPictureParams.Builder b = new PictureInPictureParams.Builder().setAspectRatio(new Rational(16, 9));
        if (Build.VERSION.SDK_INT >= 31) b.setAutoEnterEnabled(playing);
        try {
            if (enterNow) enterPictureInPictureMode(b.build());
            else setPictureInPictureParams(b.build());
        } catch (IllegalStateException e) {
            Log.w("NonePlay", "Floating window unavailable: " + e.getMessage());
        }
    }

    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (playing && Build.VERSION.SDK_INT >= 26 && Build.VERSION.SDK_INT < 31 && canPip()) pip(true);
    }

    @Override
    public void onPictureInPictureModeChanged(boolean on, Configuration config) {
        super.onPictureInPictureModeChanged(on, config);
        inPip = on;
        run("window.__npPip&&__npPip(" + on + ")");
        applyInsets();
        if (!on && stopped) control("pause"); // the floating window was closed, not expanded
    }

    /** Hides "window gone" from the page while something plays, so YouTube keeps the sound running. */
    private final class PlayerWebView extends WebView {
        PlayerWebView(Context c) {
            super(c);
        }

        @Override
        protected void onWindowVisibilityChanged(int visibility) {
            if (visibility == View.VISIBLE || !playing) super.onWindowVisibilityChanged(visibility);
        }
    }

    /** Keeps the page clear of the status bar, navigation bar and keyboard, as in an installed web app. */
    private void applyInsets() {
        if (lastInsets == null || fullscreenView != null || inPip) {
            root.setPadding(0, 0, 0, 0);
        } else {
            root.setPadding(lastInsets.getSystemWindowInsetLeft(), lastInsets.getSystemWindowInsetTop(),
                    lastInsets.getSystemWindowInsetRight(), lastInsets.getSystemWindowInsetBottom());
        }
    }

    private void openWeb(String path) {
        lastReport = 0;
        web = new PlayerWebView(this);
        web.setBackgroundColor(INK);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new PageClient());
        web.setWebChromeClient(new ChromeClient());
        root.addView(web, 0, fill());
        web.loadUrl(LocalSite.ORIGIN + path);
    }

    private static FrameLayout.LayoutParams fill() {
        return new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
    }

    private void leaveFullscreen() {
        if (fullscreenView == null) return;
        root.removeView(fullscreenView);
        fullscreenView = null;
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
        applyInsets();
        WebChromeClient.CustomViewCallback cb = fullscreenCallback;
        fullscreenCallback = null;
        if (cb != null) cb.onCustomViewHidden();
    }

    @Override
    public void onBackPressed() {
        if (fullscreenView != null) {
            leaveFullscreen();
        } else if (web != null && web.canGoBack()) {
            web.goBack(); // the web app listens for this and closes its top sheet, player or tab
        } else {
            moveTaskToBack(true);
        }
    }

    @Override
    protected void onStart() {
        super.onStart();
        stopped = false;
        if (web != null) web.onResume();
    }

    @Override
    protected void onStop() {
        stopped = true;
        if (web != null && !playing) web.onPause();
        super.onStop();
    }

    @Override
    protected void onDestroy() {
        if (live == this) live = null;
        PlayerService.stop(this);
        if (web != null) {
            root.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    private final class PageClient extends WebViewClient {
        private final LocalSite site = new LocalSite(MainActivity.this);

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            return site.respond(request);
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (!request.isForMainFrame()) return false;
            Uri uri = request.getUrl();
            if (LocalSite.isLocal(uri)) return false;
            if (request.hasGesture() && "https".equals(uri.getScheme())) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (RuntimeException e) {
                    Log.w("NonePlay", "No app can open this link");
                }
            }
            return true;
        }

        // Without this, Android closes the whole app when the page process dies.
        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            Log.w("NonePlay", "Page process ended; reopening");
            if (view == web) {
                leaveFullscreen();
                root.removeView(web);
                web.destroy();
                playing = false;
                PlayerService.stop(MainActivity.this);
                openWeb("/");
            }
            return true;
        }
    }

    private final class ChromeClient extends WebChromeClient {
        @Override
        public void onShowCustomView(View view, CustomViewCallback callback) {
            if (fullscreenView != null) {
                callback.onCustomViewHidden();
                return;
            }
            fullscreenView = view;
            fullscreenCallback = callback;
            view.setBackgroundColor(0xFF000000);
            root.addView(view, fill());
            applyInsets();
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }

        @Override
        public void onHideCustomView() {
            leaveFullscreen();
        }

        @Override
        public boolean onConsoleMessage(ConsoleMessage m) {
            if (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR) {
                Log.w("NonePlay", "page: " + m.message() + " @" + m.lineNumber());
            }
            return true;
        }
    }
}
