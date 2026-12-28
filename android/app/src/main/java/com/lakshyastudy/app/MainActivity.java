package com.lakshyastudy.app;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.Display;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.auth.api.signin.GoogleSignInStatusCodes;
import com.google.android.gms.common.ConnectionResult;
import com.google.android.gms.common.GoogleApiAvailability;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.tasks.Task;
import java.security.MessageDigest;
import java.util.regex.Pattern;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final String TAG = "LakshyaNative";
    private static final int LIGHT_BAR_COLOR = Color.parseColor("#EEF3FB");
    private static final int DARK_BAR_COLOR = Color.parseColor("#060B16");
    private static final Pattern GOOGLE_CLIENT_ID_PATTERN =
        Pattern.compile("^[0-9]+-[a-zA-Z0-9-]+\\.apps\\.googleusercontent\\.com$");

    private ActivityResultLauncher<Intent> googleSignInLauncher;
    private GoogleSignInClient googleSignInClient;
    private boolean bridgeRegistered = false;
    private boolean currentBarDark = true;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        googleSignInLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            result -> {
                if (result.getData() == null) {
                    if (result.getResultCode() == Activity.RESULT_CANCELED) {
                        sendAuthResult(false, null, "cancelled", "Sign-in cancelled", null, null);
                    } else {
                        sendAuthResult(
                            false,
                            null,
                            "error",
                            "Google account picker closed without data (result " + result.getResultCode() + ")",
                            null,
                            getInstalledApkSha1()
                        );
                    }
                    return;
                }

                Task<GoogleSignInAccount> task =
                    GoogleSignIn.getSignedInAccountFromIntent(result.getData());
                try {
                    GoogleSignInAccount account = task.getResult(ApiException.class);
                    String idToken = account != null ? account.getIdToken() : null;
                    if (idToken != null && !idToken.isEmpty()) {
                        sendAuthResult(true, idToken, null, null, null, null);
                    } else {
                        sendAuthResult(
                            false,
                            null,
                            "no_token",
                            "Google did not return an ID token for this Web OAuth Client ID.",
                            null,
                            getInstalledApkSha1()
                        );
                    }
                } catch (ApiException e) {
                    int statusCode = e.getStatusCode();
                    String sha1 = getInstalledApkSha1();
                    Log.e(TAG, "Google Sign-In failed with code=" + statusCode + " msg=" + e.getMessage());

                    if (statusCode == GoogleSignInStatusCodes.SIGN_IN_CANCELLED) {
                        sendAuthResult(false, null, "cancelled", "Sign-in cancelled", statusCode, null);
                    } else if (statusCode == CommonStatusCodes.NETWORK_ERROR) {
                        sendAuthResult(
                            false,
                            null,
                            "network",
                            "Google Play Services reported a network error (code 7).",
                            statusCode,
                            null
                        );
                    } else if (statusCode == GoogleSignInStatusCodes.SIGN_IN_CURRENTLY_IN_PROGRESS) {
                        sendAuthResult(
                            false,
                            null,
                            "in_progress",
                            "Sign-in is already in progress. Please wait a moment.",
                            statusCode,
                            null
                        );
                    } else if (
                        statusCode == CommonStatusCodes.DEVELOPER_ERROR ||
                        statusCode == GoogleSignInStatusCodes.SIGN_IN_FAILED
                    ) {
                        sendAuthResult(
                            false,
                            null,
                            "sha1_missing",
                            "Android app signing key (SHA-1) is not linked to this Firebase project (code " +
                                statusCode +
                                ").",
                            statusCode,
                            sha1
                        );
                    } else {
                        String statusText = CommonStatusCodes.getStatusCodeString(statusCode);
                        sendAuthResult(
                            false,
                            null,
                            "error",
                            "Google Sign-In failed (code " + statusCode + ": " + statusText + ").",
                            statusCode,
                            sha1
                        );
                    }
                } catch (Exception e) {
                    Log.e(TAG, "Unexpected Google Sign-In exception", e);
                    sendAuthResult(
                        false,
                        null,
                        "error",
                        "Unexpected Google Sign-In error: " +
                            (e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName()),
                        null,
                        getInstalledApkSha1()
                    );
                }
            }
        );

        super.onCreate(savedInstanceState);

        int nightModeFlags = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        currentBarDark = (nightModeFlags == Configuration.UI_MODE_NIGHT_YES);

        configureSystemBars();
        enableHighRefreshRate();
        optimizeWebViewPerformance();
    }

    @Override
    public void onResume() {
        super.onResume();
        applySystemBarAppearance(currentBarDark);
        enableHighRefreshRate();
    }

    /**
     * Ensures the WebView stays strictly below the Android status/notification bar
     * and camera cutout, and above the navigation bar and keyboard (even on Android 15+).
     */
    private void configureSystemBars() {
        Window window = getWindow();
        if (window == null) return;

        WindowCompat.setDecorFitsSystemWindows(window, true);
        applySystemBarAppearance(currentBarDark);

        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (view, windowInsets) -> {
                Insets systemBars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
                int bottomPadding = Math.max(systemBars.bottom, ime.bottom);
                view.setPadding(systemBars.left, systemBars.top, systemBars.right, bottomPadding);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(contentView);
        }
    }

    private void applySystemBarAppearance(final boolean isDark) {
        currentBarDark = isDark;
        Window window = getWindow();
        if (window == null) return;

        int barColor = isDark ? DARK_BAR_COLOR : LIGHT_BAR_COLOR;
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        window.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS);
        window.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION);
        window.setStatusBarColor(barColor);
        window.setNavigationBarColor(barColor);

        View decorView = window.getDecorView();
        if (decorView != null) {
            WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(window, decorView);
            if (controller != null) {
                controller.setAppearanceLightStatusBars(!isDark);
                controller.setAppearanceLightNavigationBars(!isDark);
            }
        }

        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            contentView.setBackgroundColor(barColor);
        }
    }

    /**
     * Requests the device's highest supported display refresh rate (90Hz / 120Hz / 144Hz adaptive)
     * matching the current physical screen resolution so animations and scrolling stay silky smooth.
     */
    private void enableHighRefreshRate() {
        Window window = getWindow();
        if (window == null) return;

        window.addFlags(WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            Display display = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                display = getDisplay();
            } else {
                display = window.getWindowManager().getDefaultDisplay();
            }

            if (display != null) {
                Display.Mode currentMode = display.getMode();
                Display.Mode[] supportedModes = display.getSupportedModes();
                Display.Mode bestMode = currentMode;

                for (Display.Mode mode : supportedModes) {
                    boolean sameResolution =
                        mode.getPhysicalWidth() == currentMode.getPhysicalWidth() &&
                        mode.getPhysicalHeight() == currentMode.getPhysicalHeight();
                    if (sameResolution && mode.getRefreshRate() > bestMode.getRefreshRate()) {
                        bestMode = mode;
                    }
                }

                WindowManager.LayoutParams params = window.getAttributes();
                params.preferredDisplayModeId = bestMode.getModeId();
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    params.preferredRefreshRate = bestMode.getRefreshRate();
                }
                window.setAttributes(params);
            }
        }
    }

    private void optimizeWebViewPerformance() {
        if (this.bridge == null || this.bridge.getWebView() == null) return;
        WebView webView = this.bridge.getWebView();
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);

        if (!bridgeRegistered) {
            webView.addJavascriptInterface(new LakshyaNativeBridge(), "LakshyaNative");
            bridgeRegistered = true;
        }

        WebSettings settings = webView.getSettings();
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setSupportMultipleWindows(false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            settings.setOffscreenPreRaster(true);
        }
    }

    private String getInstalledApkSha1() {
        try {
            PackageManager pm = getPackageManager();
            String pkg = getPackageName();
            Signature[] signatures;

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                PackageInfo info = pm.getPackageInfo(pkg, PackageManager.GET_SIGNING_CERTIFICATES);
                if (info.signingInfo == null) return null;
                signatures = info.signingInfo.hasMultipleSigners()
                    ? info.signingInfo.getApkContentsSigners()
                    : info.signingInfo.getSigningCertificateHistory();
            } else {
                @SuppressWarnings("deprecation")
                PackageInfo info = pm.getPackageInfo(pkg, PackageManager.GET_SIGNATURES);
                signatures = info.signatures;
            }

            if (signatures == null || signatures.length == 0) return null;
            MessageDigest md = MessageDigest.getInstance("SHA-1");
            byte[] digest = md.digest(signatures[0].toByteArray());
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < digest.length; i++) {
                if (i > 0) sb.append(':');
                sb.append(String.format("%02X", digest[i]));
            }
            return sb.toString();
        } catch (Exception e) {
            Log.w(TAG, "Unable to read APK SHA-1 fingerprint", e);
            return null;
        }
    }

    private void sendAuthResult(
        boolean ok,
        String idToken,
        String code,
        String message,
        Integer statusCode,
        String sha1
    ) {
        if (this.bridge == null || this.bridge.getWebView() == null) return;
        try {
            JSONObject payload = new JSONObject();
            payload.put("ok", ok);
            if (idToken != null) payload.put("idToken", idToken);
            if (code != null) payload.put("code", code);
            if (message != null) payload.put("message", message);
            if (statusCode != null) payload.put("statusCode", statusCode.intValue());
            if (sha1 != null) payload.put("sha1", sha1);

            final String script =
                "window.__lakshyaNativeAuthCallback && window.__lakshyaNativeAuthCallback(" +
                payload.toString() +
                ");";
            runOnUiThread(() -> {
                if (this.bridge != null && this.bridge.getWebView() != null) {
                    this.bridge.getWebView().evaluateJavascript(script, null);
                }
            });
        } catch (Exception ignored) {
            // ignore serialization failure
        }
    }

    private class LakshyaNativeBridge {
        @JavascriptInterface
        public boolean isNativeAndroid() {
            return true;
        }

        @JavascriptInterface
        public String getAppSha1() {
            String sha1 = getInstalledApkSha1();
            return sha1 != null ? sha1 : "";
        }

        @JavascriptInterface
        public void setSystemBarAppearance(final boolean isDark) {
            runOnUiThread(() -> applySystemBarAppearance(isDark));
        }

        @JavascriptInterface
        public void startGoogleSignIn(final String rawServerClientId) {
            final String clientId = rawServerClientId != null ? rawServerClientId.trim() : "";
            if (!GOOGLE_CLIENT_ID_PATTERN.matcher(clientId).matches()) {
                sendAuthResult(
                    false,
                    null,
                    "error",
                    "Invalid OAuth client ID configuration.",
                    null,
                    getInstalledApkSha1()
                );
                return;
            }

            runOnUiThread(() -> {
                try {
                    int playStatus =
                        GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(MainActivity.this);
                    if (playStatus != ConnectionResult.SUCCESS) {
                        sendAuthResult(
                            false,
                            null,
                            "play_services_unavailable",
                            "Google Play Services is unavailable or needs an update (code " +
                                playStatus +
                                ").",
                            playStatus,
                            null
                        );
                        return;
                    }

                    GoogleSignInOptions gso = new GoogleSignInOptions.Builder(
                        GoogleSignInOptions.DEFAULT_SIGN_IN
                    )
                        .requestIdToken(clientId)
                        .requestEmail()
                        .build();
                    googleSignInClient = GoogleSignIn.getClient(MainActivity.this, gso);
                    Intent signInIntent = googleSignInClient.getSignInIntent();
                    googleSignInLauncher.launch(signInIntent);
                } catch (Exception e) {
                    Log.e(TAG, "Failed to launch Google Sign-In intent", e);
                    sendAuthResult(
                        false,
                        null,
                        "error",
                        "Could not open Google account picker: " +
                            (e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName()),
                        null,
                        getInstalledApkSha1()
                    );
                }
            });
        }

        @JavascriptInterface
        public void signOutGoogle() {
            runOnUiThread(() -> {
                try {
                    if (googleSignInClient != null) {
                        googleSignInClient.signOut();
                    }
                } catch (Exception ignored) {
                    // ignore native sign-out errors
                }
            });
        }
    }
}
