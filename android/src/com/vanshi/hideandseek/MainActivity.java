package com.vanshi.hideandseek;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.PendingIntent;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.View;
import android.view.WindowManager;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.URL;
import java.util.ArrayList;
import java.util.Enumeration;
import java.util.List;

public class MainActivity extends Activity {
    private static final int REQ_PERMS = 101;
    private static final int REQ_FILE_CHOOSER = 102;
    private static final int REQ_INSTALL_PERM = 103;
    private static final String ACTION_INSTALL_STATUS = "com.vanshi.hideandseek.INSTALL_STATUS";

    private WebView webView;
    private LocalGameServer server;
    private ValueCallback<Uri[]> filePathCallback;
    private long lastBackPress = 0L;
    private volatile String pendingUpdateUrl = null;
    private volatile boolean updateBusy = false;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            getWindow().setStatusBarColor(Color.parseColor("#000000"));
            getWindow().setNavigationBarColor(Color.parseColor("#000000"));
        }

        requestNeededPermissions();

        server = new LocalGameServer(getAssets());
        int port = server.start();

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#000000"));
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setGeolocationEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        }

        webView.addJavascriptInterface(new NativeBridge(), "VanshiNative");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String host = uri.getHost();
                if (host != null && (host.equals("127.0.0.1") || host.equals("localhost"))) {
                    return false;
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {
                }
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                callback.invoke(origin, true, false);
            }

            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    try {
                        request.grant(request.getResources());
                    } catch (Exception ignored) {
                    }
                });
            }

            @Override
            public boolean onShowFileChooser(
                    WebView view,
                    ValueCallback<Uri[]> callback,
                    FileChooserParams params
            ) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    Intent intent = params.createIntent();
                    startActivityForResult(intent, REQ_FILE_CHOOSER);
                    return true;
                } catch (Exception e) {
                    filePathCallback = null;
                    return false;
                }
            }
        });

        webView.loadUrl("http://127.0.0.1:" + port + "/");
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent != null && ACTION_INSTALL_STATUS.equals(intent.getAction())) {
            int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            String msg = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
            if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                Intent confirm = intent.getParcelableExtra(Intent.EXTRA_INTENT);
                if (confirm != null) {
                    emitUpdateEvent("prompt", 100, "Tap Update to install the new version!");
                    try {
                        startActivity(confirm);
                    } catch (Exception e) {
                        updateBusy = false;
                        emitUpdateEvent("error", 0, "Could not open Android installer: " + e.getMessage());
                    }
                } else {
                    updateBusy = false;
                    emitUpdateEvent("error", 0, "Installer confirmation unavailable");
                }
            } else if (status == PackageInstaller.STATUS_SUCCESS) {
                updateBusy = false;
                emitUpdateEvent("done", 100, "Updated successfully!");
                Toast.makeText(this, "Hide & Seek by Vanshi updated!", Toast.LENGTH_LONG).show();
            } else if (status == PackageInstaller.STATUS_FAILURE_ABORTED) {
                updateBusy = false;
                emitUpdateEvent("cancelled", 0, "Update cancelled");
            } else {
                updateBusy = false;
                emitUpdateEvent("error", 0, msg != null && !msg.isEmpty() ? msg : "Install failed (code " + status + ")");
            }
        }
    }

    private void emitUpdateEvent(final String state, final int pct, final String detail) {
        runOnUiThread(() -> {
            if (webView == null) return;
            try {
                String js = "window.__vanshiUpdateEvent && window.__vanshiUpdateEvent("
                        + JSONObject.quote(state) + "," + pct + "," + JSONObject.quote(detail == null ? "" : detail) + ");";
                webView.evaluateJavascript(js, null);
            } catch (Exception ignored) {
            }
        });
    }

    private void startApkDownloadAndInstall(final String apkUrl) {
        if (updateBusy) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !getPackageManager().canRequestPackageInstalls()) {
            pendingUpdateUrl = apkUrl;
            emitUpdateEvent("permission", 0, "Allow app installs from this source once, then return to auto-install!");
            runOnUiThread(() -> {
                try {
                    Toast.makeText(this, "Enable 'Allow from this source' to auto-install updates", Toast.LENGTH_LONG).show();
                    Intent perm = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()));
                    startActivityForResult(perm, REQ_INSTALL_PERM);
                } catch (Exception e) {
                    emitUpdateEvent("error", 0, "Could not open install permission settings");
                }
            });
            return;
        }

        updateBusy = true;
        emitUpdateEvent("downloading", 2, "Connecting to update server…");
        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(apkUrl);
                conn = (HttpURLConnection) url.openConnection();
                conn.setConnectTimeout(60_000);
                conn.setReadTimeout(60_000);
                conn.setInstanceFollowRedirects(true);
                conn.setRequestProperty("User-Agent", "HideAndSeekByVanshi-Updater");
                int code = conn.getResponseCode();
                if (code != HttpURLConnection.HTTP_OK) {
                    throw new Exception("Server returned HTTP " + code);
                }

                int total = conn.getContentLength();
                ByteArrayOutputStream bos = new ByteArrayOutputStream(total > 0 ? total : 256 * 1024);
                byte[] buf = new byte[16 * 1024];
                int read;
                int done = 0;
                int lastPct = 2;
                try (InputStream is = conn.getInputStream()) {
                    while ((read = is.read(buf)) > 0) {
                        bos.write(buf, 0, read);
                        done += read;
                        if (total > 0) {
                            int pct = Math.min(96, Math.max(4, (int) ((done * 95L) / total)));
                            if (pct - lastPct >= 3) {
                                lastPct = pct;
                                emitUpdateEvent("downloading", pct, "Downloading update (" + (done / 1024) + " KB)…");
                            }
                        }
                    }
                }
                byte[] apkBytes = bos.toByteArray();
                if (apkBytes.length < 4096 || apkBytes[0] != 'P' || apkBytes[1] != 'K') {
                    throw new Exception("Downloaded file was not a valid APK package");
                }

                emitUpdateEvent("installing", 98, "Opening Android installer…");
                PackageInstaller pi = getPackageManager().getPackageInstaller();
                PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(
                        PackageInstaller.SessionParams.MODE_FULL_INSTALL
                );
                params.setSize(apkBytes.length);
                int sessionId = pi.createSession(params);
                try (PackageInstaller.Session session = pi.openSession(sessionId)) {
                    try (OutputStream out = session.openWrite("vanshi_update.apk", 0, apkBytes.length)) {
                        out.write(apkBytes);
                        session.fsync(out);
                    }
                    Intent cbIntent = new Intent(MainActivity.this, MainActivity.class);
                    cbIntent.setAction(ACTION_INSTALL_STATUS);
                    cbIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
                    // FLAG_MUTABLE (0x02000000) required on Android 12+ (API 31+) for PackageInstaller callbacks
                    int piFlags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? 0x02000000 : 0);
                    PendingIntent sender = PendingIntent.getActivity(MainActivity.this, sessionId, cbIntent, piFlags);
                    session.commit(sender.getIntentSender());
                }
            } catch (Exception e) {
                updateBusy = false;
                emitUpdateEvent("error", 0, e.getMessage() != null ? e.getMessage() : "Update download failed");
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    private void requestNeededPermissions() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return;
        String[] wanted = new String[]{
                Manifest.permission.CAMERA,
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
        };
        List<String> missing = new ArrayList<>();
        for (String perm : wanted) {
            if (checkSelfPermission(perm) != PackageManager.PERMISSION_GRANTED) {
                missing.add(perm);
            }
        }
        if (!missing.isEmpty()) {
            requestPermissions(missing.toArray(new String[0]), REQ_PERMS);
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_FILE_CHOOSER && filePathCallback != null) {
            Uri[] result = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
            filePathCallback.onReceiveValue(result);
            filePathCallback = null;
            return;
        }
        if (requestCode == REQ_INSTALL_PERM) {
            String url = pendingUpdateUrl;
            pendingUpdateUrl = null;
            if (url != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && getPackageManager().canRequestPackageInstalls()) {
                startApkDownloadAndInstall(url);
            } else {
                emitUpdateEvent("cancelled", 0, "Install permission not granted yet");
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }
        long now = System.currentTimeMillis();
        if (now - lastBackPress < 1800) {
            super.onBackPressed();
        } else {
            lastBackPress = now;
            Toast.makeText(this, "Press back again to exit Hide & Seek by Vanshi", Toast.LENGTH_SHORT).show();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
        }
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (server != null) {
            server.stop();
        }
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }

    private String findLanIp() {
        try {
            Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
            while (ifaces != null && ifaces.hasMoreElements()) {
                NetworkInterface nif = ifaces.nextElement();
                if (!nif.isUp() || nif.isLoopback()) continue;
                Enumeration<InetAddress> addrs = nif.getInetAddresses();
                while (addrs.hasMoreElements()) {
                    InetAddress addr = addrs.nextElement();
                    if (addr instanceof Inet4Address && !addr.isLoopbackAddress()) {
                        String ip = addr.getHostAddress();
                        if (ip != null && (ip.startsWith("192.168.") || ip.startsWith("10.") || ip.startsWith("172."))) {
                            return ip;
                        }
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return "127.0.0.1";
    }

    public class NativeBridge {
        @JavascriptInterface
        public String getAppVersion() {
            try {
                PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
                long code = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? pi.getLongVersionCode() : pi.versionCode;
                JSONObject o = new JSONObject();
                o.put("versionCode", code);
                o.put("versionName", pi.versionName != null ? pi.versionName : "5.0.0");
                o.put("isNative", true);
                return o.toString();
            } catch (Exception e) {
                return "{\"versionCode\":9,\"versionName\":\"5.0.0\",\"isNative\":true}";
            }
        }

        @JavascriptInterface
        public void downloadAndInstallUpdate(String apkUrl) {
            if (apkUrl == null || apkUrl.trim().isEmpty()) return;
            startApkDownloadAndInstall(apkUrl.trim());
        }

        @JavascriptInterface
        public void openExternalUrl(String url) {
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                } catch (Exception ignored) {
                }
            });
        }

        @JavascriptInterface
        public void setTheme(String mode) {
            final boolean isLight = "light".equalsIgnoreCase(mode);
            runOnUiThread(() -> {
                try {
                    int bg = Color.parseColor(isLight ? "#F5F5F7" : "#000000");
                    if (webView != null) webView.setBackgroundColor(bg);
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                        getWindow().setStatusBarColor(bg);
                        getWindow().setNavigationBarColor(bg);
                    }
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        View decor = getWindow().getDecorView();
                        int flags = decor.getSystemUiVisibility();
                        if (isLight) {
                            flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                                flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                            }
                        } else {
                            flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                                flags &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                            }
                        }
                        decor.setSystemUiVisibility(flags);
                    }
                } catch (Exception ignored) {
                }
            });
        }

        @JavascriptInterface
        public String getLanUrl() {
            int port = server != null ? server.getPort() : 47891;
            return "http://" + findLanIp() + ":" + port;
        }

        @JavascriptInterface
        public void shareText(String title, String text) {
            runOnUiThread(() -> {
                try {
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType("text/plain");
                    send.putExtra(Intent.EXTRA_SUBJECT, title);
                    send.putExtra(Intent.EXTRA_TEXT, text);
                    startActivity(Intent.createChooser(send, title));
                } catch (Exception ignored) {
                }
            });
        }

        @JavascriptInterface
        public boolean savePng(String dataUrl, String filename) {
            try {
                int comma = dataUrl.indexOf(',');
                String b64 = comma >= 0 ? dataUrl.substring(comma + 1) : dataUrl;
                byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
                String safeName = (filename == null || filename.isEmpty() ? "vanshi-mugshot.png" : filename)
                        .replaceAll("[^a-zA-Z0-9._-]", "_");

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                    cv.put(MediaStore.Downloads.MIME_TYPE, "image/png");
                    cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/HideAndSeekByVanshi");
                    Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    if (uri != null) {
                        try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                            if (out != null) out.write(bytes);
                        }
                    }
                } else {
                    File dir = new File(getExternalFilesDir(Environment.DIRECTORY_PICTURES), "HideAndSeekByVanshi");
                    if (!dir.exists()) dir.mkdirs();
                    try (FileOutputStream fos = new FileOutputStream(new File(dir, safeName))) {
                        fos.write(bytes);
                    }
                }

                runOnUiThread(() -> Toast.makeText(MainActivity.this, "Saved " + safeName + " to Downloads!", Toast.LENGTH_SHORT).show());
                return true;
            } catch (Exception e) {
                runOnUiThread(() -> Toast.makeText(MainActivity.this, "Could not save PNG", Toast.LENGTH_SHORT).show());
                return false;
            }
        }
    }
}
