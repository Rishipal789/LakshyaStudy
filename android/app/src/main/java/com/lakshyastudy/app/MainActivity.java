package com.lakshyastudy.app;

import android.app.Activity;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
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
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.tasks.Task;
import java.util.regex.Pattern;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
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
                        sendAuthResult(false, null, "cancelled", "Sign-in cancelled");
                    } else {
                        sendAuthResult(false, null, "error", "No sign-in result returned");
                    }
                    return;
                }

                Task<GoogleSignInAccount> task =
                    GoogleSignIn.getSignedInAccountFromIntent(result.getData());
                try {
                    GoogleSignInAccount account = task.getResult(ApiException.class);
                    String idToken = account != null ? account.getIdToken() : null;
                    if (idToken != null && !idToken.isEmpty()) {
                        sendAuthResult(true, idToken, null, null);
                    } else {
                        sendAuthResult(false, null, "no_token", "Google did not return an ID token");
                    }
                } catch (ApiException e) {
                    int statusCode = e.getStatusCode();
                    if (statusCode == GoogleSignInStatusCodes.SIGN_IN_CANCELLED) {
                        sendAuthResult(false, null, "cancelled", "Sign-in cancelled");
                    } else if (statusCode == GoogleSignInStatusCodes.DEVELOPER_ERROR) {
                        sendAuthResult(
                            false,
                            null,
                            "sha1_missing",
                            "SHA-1 fingerprint for com.lakshyastudy.app is not registered in Firebase Console yet (status 10)."
                        );
                    } else {
                        sendAuthResult(
                            false,
                            null,
                            "error",
                            "Google Sign-In failed (code " + statusCode + ")"
                        );
                    }
                } catch (Exception e) {
                    sendAuthResult(false, null, "error", "Unexpected Google Sign-In error");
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

    private void sendAuthResult(
        boolean ok,
        String idToken,
        String code,
        String message
    ) {
        if (this.bridge == null || this.bridge.getWebView() == null) return;
        try {
            JSONObject payload = new JSONObject();
            payload.put("ok", ok);
            if (idToken != null) payload.put("idToken", idToken);
            if (code != null) payload.put("code", code);
            if (message != null) payload.put("message", message);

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
        public void setSystemBarAppearance(final boolean isDark) {
            runOnUiThread(() -> applySystemBarAppearance(isDark));
        }

        @JavascriptInterface
        public void startGoogleSignIn(final String rawServerClientId) {
            final String clientId = rawServerClientId != null ? rawServerClientId.trim() : "";
            if (!GOOGLE_CLIENT_ID_PATTERN.matcher(clientId).matches()) {
                sendAuthResult(false, null, "error", "Invalid OAuth client ID configuration");
                return;
            }

            runOnUiThread(() -> {
                try {
                    GoogleSignInOptions gso = new GoogleSignInOptions.Builder(
                        GoogleSignInOptions.DEFAULT_SIGN_IN
                    )
                        .requestIdToken(clientId)
                        .requestEmail()
                        .build();
                    googleSignInClient = GoogleSignIn.getClient(MainActivity.this, gso);
                    // Clear cached selection so the user can always pick their Google account cleanly
                    googleSignInClient.signOut().addOnCompleteListener(task -> {
                        try {
                            Intent signInIntent = googleSignInClient.getSignInIntent();
                            googleSignInLauncher.launch(signInIntent);
                        } catch (Exception e) {
                            sendAuthResult(false, null, "error", "Could not open Google account picker");
                        }
                    });
                } catch (Exception e) {
                    sendAuthResult(false, null, "error", "Could not initialize Google Sign-In");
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
