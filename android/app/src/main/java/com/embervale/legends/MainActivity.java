package com.embervale.legends;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Hosts the browser game full-screen in a WebView. The game files ship inside the
 * APK's assets (copied from the repository root at build time) and run offline;
 * saves live in the WebView's local storage, which Android keeps until the app is
 * uninstalled or its data is cleared.
 */
public class MainActivity extends Activity {
    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }

        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(14, 12, 20));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setTextZoom(100); // the interface is laid out for a fixed text size
        s.setUserAgentString(s.getUserAgentString() + " EmbervaleApp/" + BuildConfigInfo.VERSION);

        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if ("file".equals(url.getScheme())) return false;
                // anything else (none today) opens in the phone's browser
                try { startActivity(new Intent(Intent.ACTION_VIEW, url)); } catch (ActivityNotFoundException e) { /* ignore */ }
                return true;
            }
        });
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setHapticFeedbackEnabled(false); // long-presses stay silent; the game asks for its own (Haptics)
        web.setLongClickable(false);
        web.setOnLongClickListener(v -> true); // no text-selection popups mid-fight
        web.addJavascriptInterface(new Haptics(web), "EmbervaleNative");

        setContentView(web);
        hideSystemBars();
        if (state != null) web.restoreState(state);
        else { web.loadUrl("file:///android_asset/index.html"); checkForUpdate(); }
    }

    private static final String RELEASE_API = "https://api.github.com/repos/CreedASui/Embervale-RPG-/releases/tags/android-latest";
    private static final String APK_URL = "https://github.com/CreedASui/Embervale-RPG-/releases/download/android-latest/Embervale-Legends.apk";

    /** This install's build number: the workflow sets versionCode to the build number plus one. */
    private int ownBuild() {
        try {
            android.content.pm.PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
            long code = Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
            return (int) code - 1;
        } catch (Exception e) { return -1; }
    }

    /**
     * Asks the Releases page, once per launch and off the main thread, whether a newer build is out,
     * and offers it. Offline, slow or mid-publish: nothing happens and the game opens as usual.
     */
    private void checkForUpdate() {
        final int own = ownBuild();
        if (own <= 0) return; // a local build with no number: nothing to compare
        new Thread(() -> {
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(RELEASE_API).openConnection();
                c.setConnectTimeout(5000);
                c.setReadTimeout(5000);
                c.setRequestProperty("Accept", "application/vnd.github+json");
                c.setRequestProperty("User-Agent", "EmbervaleApp");
                if (c.getResponseCode() != 200) return;
                ByteArrayOutputStream buf = new ByteArrayOutputStream();
                try (InputStream in = c.getInputStream()) {
                    byte[] b = new byte[8192];
                    for (int n; (n = in.read(b)) > 0 && buf.size() < 1 << 20;) buf.write(b, 0, n);
                }
                Matcher m = Pattern.compile("\\(build (\\d+)\\)").matcher(buf.toString("UTF-8"));
                if (!m.find()) return;
                final int latest = Integer.parseInt(m.group(1));
                if (latest <= own) return;
                runOnUiThread(() -> offerUpdate(own, latest));
            } catch (Exception e) { /* no network: play on */ } finally { if (c != null) c.disconnect(); }
        }, "update-check").start();
    }

    private void offerUpdate(int own, int latest) {
        if (isFinishing() || isDestroyed()) return;
        new AlertDialog.Builder(this)
            .setTitle("Update available")
            .setMessage("Build " + latest + " of Embervale Legends is out (you have build " + own + ").\n\nUpdate downloads it in your browser: open the downloaded file to install. Your characters are kept.")
            .setPositiveButton("Update", (d, w) -> {
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(APK_URL))); } catch (ActivityNotFoundException e) { /* no browser */ }
            })
            .setNegativeButton("Later", null)
            .setOnDismissListener(d -> hideSystemBars())
            .show();
    }

    private void hideSystemBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.systemBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
        // the notification shade, a call or the app switcher took over: the game opens its menu and waits
        else if (web != null) web.evaluateJavascript("try{UI.autoPause()}catch(e){}", null);
    }

    /** Back closes windows / opens the game menu while playing, and leaves from the title screen. */
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript(
            "(function(){try{if(typeof Game!=='undefined'&&Game.mode==='play'){UI.escape();return 'handled';}}catch(e){}return 'exit';})()",
            value -> { if (value != null && value.contains("exit")) finish(); });
    }

    @Override
    protected void onPause() {
        web.evaluateJavascript("try{Game.save()}catch(e){}", null);
        web.onPause();
        web.pauseTimers();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.resumeTimers();
        web.onResume();
        hideSystemBars();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onDestroy() {
        if (web != null) web.destroy();
        super.onDestroy();
    }

    /**
     * The game's haptics (util.js haptic): the view's own feedback constants, which need no vibrate
     * permission and follow the phone's own touch-feedback setting. A press is a key tap, a refused
     * press a reject, a quest handed in or a level a confirm, and a heavy blow a long press.
     */
    public static final class Haptics {
        private final View view;
        Haptics(View view) { this.view = view; }

        @JavascriptInterface
        public void haptic(String kind) {
            view.post(() -> {
                int c = HapticFeedbackConstants.KEYBOARD_TAP;
                if ("confirm".equals(kind)) c = Build.VERSION.SDK_INT >= 30 ? HapticFeedbackConstants.CONFIRM : HapticFeedbackConstants.CONTEXT_CLICK;
                else if ("reject".equals(kind)) c = Build.VERSION.SDK_INT >= 30 ? HapticFeedbackConstants.REJECT : HapticFeedbackConstants.LONG_PRESS;
                else if ("heavy".equals(kind)) c = HapticFeedbackConstants.LONG_PRESS;
                view.performHapticFeedback(c, HapticFeedbackConstants.FLAG_IGNORE_VIEW_SETTING);
            });
        }
    }

    /** Version label added to the user agent so the game can tell it runs in the app. */
    static final class BuildConfigInfo {
        static final String VERSION = "1";
    }
}
